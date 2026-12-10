<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Customer;
use App\Models\Lead;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class Part3CrmTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    protected function loginAs(string $email): string
    {
        $res = $this->postJson('/api/v1/auth/login', [
            'email' => $email,
            'password' => 'Password@123',
        ]);
        $res->assertStatus(200);
        return $res->json('data.token');
    }

    public function test_customer_creation_and_duplicate_detection(): void
    {
        $token = $this->loginAs('branchadmin.mum@myconnect.com');

        // Create first customer
        $res1 = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/customers', [
                'name' => 'Anita Desai',
                'phone' => '+91 98201 11223',
                'alternate_phone' => '+91 98201 99887',
                'email' => 'anita@example.com',
                'city' => 'Mumbai',
            ]);
        $res1->assertStatus(201);

        // Duplicate phone returns 409 Conflict
        $dup = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/customers', [
                'name' => 'Anita D.',
                'phone' => '+91 98201 11223',
                'email' => 'other@example.com',
            ]);
        $dup->assertStatus(409)
            ->assertJsonPath('code', 'DUPLICATE_CUSTOMER');

        // Duplicate email returns 409 Conflict
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/customers', [
                'name' => 'Someone Else',
                'phone' => '+91 99999 00001',
                'email' => 'ANITA@example.com',
            ])
            ->assertStatus(409);

        // Explicit force_create proceeds
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/customers', [
                'name' => 'Anita Desai (Second Account)',
                'phone' => '+91 98201 11223',
                'force_create' => true,
            ])
            ->assertStatus(201);
    }

    public function test_lead_lifecycle_assignment_transfer_and_cross_branch_blocking(): void
    {
        $branchAdminToken = $this->loginAs('branchadmin.mum@myconnect.com');
        $mumbaiTelecaller = User::where('email', 'telecaller1.mum@myconnect.com')->firstOrFail();
        $mumbaiTL = User::where('email', 'teamleader.mum@myconnect.com')->firstOrFail();
        $delhiTelecaller = User::where('email', 'telecaller.del@myconnect.com')->firstOrFail();

        // Create customer
        $custRes = $this->withHeader('Authorization', "Bearer {$branchAdminToken}")
            ->postJson('/api/v1/customers', [
                'name' => 'Rohan Kapoor',
                'phone' => '+91 98111 22334',
                'email' => 'rohan@kapoor.in',
            ]);
        $custId = $custRes->json('data.id');

        // Create lead
        $leadRes = $this->withHeader('Authorization', "Bearer {$branchAdminToken}")
            ->postJson('/api/v1/leads', [
                'customer_id' => $custId,
                'title' => 'Home Loan Lead',
                'source' => 'website',
                'priority' => 'high',
            ]);
        $leadRes->assertStatus(201)->assertJsonPath('data.status', 'new');
        $leadId = $leadRes->json('data.id');

        // Cross-branch assignment rejected
        $this->withHeader('Authorization', "Bearer {$branchAdminToken}")
            ->postJson("/api/v1/leads/{$leadId}/assign", [
                'assigned_to' => $delhiTelecaller->id,
            ])
            ->assertStatus(403)
            ->assertJsonPath('code', 'CROSS_BRANCH_ASSIGNMENT_BLOCKED');

        // Valid assignment to Mumbai telecaller
        $this->withHeader('Authorization', "Bearer {$branchAdminToken}")
            ->postJson("/api/v1/leads/{$leadId}/assign", [
                'assigned_to' => $mumbaiTelecaller->id,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'assigned')
            ->assertJsonPath('data.assigned_to', $mumbaiTelecaller->id);

        // Transfer with reason to Team Leader
        $this->withHeader('Authorization', "Bearer {$branchAdminToken}")
            ->postJson("/api/v1/leads/{$leadId}/transfer", [
                'assigned_to' => $mumbaiTL->id,
                'reason' => 'High value escalation',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.assigned_to', $mumbaiTL->id);

        $this->assertDatabaseHas('lead_assignments', [
            'lead_id' => $leadId,
            'type' => 'transfer',
            'previous_assigned_to' => $mumbaiTelecaller->id,
            'assigned_to' => $mumbaiTL->id,
            'reason' => 'High value escalation',
        ]);

        // Invalid status transition (assigned -> new) rejected
        $this->withHeader('Authorization', "Bearer {$branchAdminToken}")
            ->putJson("/api/v1/leads/{$leadId}", ['status' => 'new'])
            ->assertStatus(422)
            ->assertJsonPath('code', 'INVALID_STATUS_TRANSITION');

        // Valid status transition (assigned -> contacted) + interaction
        $this->withHeader('Authorization', "Bearer {$branchAdminToken}")
            ->putJson("/api/v1/leads/{$leadId}", ['status' => 'contacted'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'contacted');

        $this->withHeader('Authorization', "Bearer {$branchAdminToken}")
            ->postJson("/api/v1/leads/{$leadId}/activities", [
                'description' => 'Spoke with customer, interested in callback.',
                'next_follow_up_at' => '2026-12-15 11:00:00',
            ])
            ->assertStatus(201);
    }

    public function test_employee_isolation_and_bulk_assignment(): void
    {
        $branchAdminToken = $this->loginAs('branchadmin.mum@myconnect.com');
        $emp1Token = $this->loginAs('telecaller1.mum@myconnect.com');
        $delhiToken = $this->loginAs('telecaller.del@myconnect.com');
        $mumbaiTelecaller = User::where('email', 'telecaller1.mum@myconnect.com')->firstOrFail();

        $cust = $this->withHeader('Authorization', "Bearer {$branchAdminToken}")
            ->postJson('/api/v1/customers', [
                'name' => 'Bulk Lead Customer',
                'phone' => '+91 98001 44556',
            ])->json('data');

        $l1 = $this->withHeader('Authorization', "Bearer {$branchAdminToken}")
            ->postJson('/api/v1/leads', [
                'customer_id' => $cust['id'],
                'title' => 'Bulk Lead 1',
                'source' => 'referral',
            ])->json('data.id');

        $l2 = $this->withHeader('Authorization', "Bearer {$branchAdminToken}")
            ->postJson('/api/v1/leads', [
                'customer_id' => $cust['id'],
                'title' => 'Bulk Lead 2',
                'source' => 'walk_in',
            ])->json('data.id');

        // Employee cannot bulk assign or see unassigned leads
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$emp1Token}")
            ->getJson("/api/v1/leads/{$l1}")
            ->assertStatus(403);

        $this->withHeader('Authorization', "Bearer {$emp1Token}")
            ->postJson('/api/v1/leads/bulk-assign', [
                'lead_ids' => [$l1, $l2],
                'assigned_to' => $mumbaiTelecaller->id,
            ])
            ->assertStatus(403);

        // Branch Admin bulk assigns
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$branchAdminToken}")
            ->postJson('/api/v1/leads/bulk-assign', [
                'lead_ids' => [$l1, $l2],
                'assigned_to' => $mumbaiTelecaller->id,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.assigned_count', 2);

        // Now Mumbai telecaller can view & update their assigned lead
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$emp1Token}")
            ->getJson("/api/v1/leads/{$l1}")
            ->assertStatus(200);

        // Delhi telecaller still blocked
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$delhiToken}")
            ->getJson("/api/v1/leads/{$l1}")
            ->assertStatus(403);
    }
}
