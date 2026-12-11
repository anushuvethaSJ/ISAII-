<?php

namespace Tests\Feature;

use App\Enums\LeadStatus;
use App\Models\Branch;
use App\Models\Call;
use App\Models\Customer;
use App\Models\Lead;
use App\Models\Organization;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class Part7AnalyticsExportTest extends TestCase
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

    public function test_empty_datasets_and_all_analytics_endpoints_work_for_super_admin(): void
    {
        $token = $this->loginAs('superadmin@myconnect.com');

        $this->withHeader('Authorization', "Bearer {$token}")
            ->getJson('/api/v1/analytics/overview')
            ->assertStatus(200)
            ->assertJsonPath('data.kpis.total_leads', 0)
            ->assertJsonPath('data.kpis.lead_conversion_percentage', 0);

        foreach (['employees', 'teams', 'branches', 'leads', 'calls', 'follow-ups'] as $ep) {
            $this->withHeader('Authorization', "Bearer {$token}")
                ->getJson("/api/v1/analytics/{$ep}")
                ->assertStatus(200)
                ->assertJsonPath('success', true);
        }
    }

    public function test_kpi_calculations_date_filters_targets_and_no_recording_leaks(): void
    {
        $mumbaiBranch = Branch::where('code', 'BR-MUM-01')->firstOrFail();
        $delhiBranch = Branch::where('code', 'BR-DEL-02')->firstOrFail();
        $empMum = User::where('email', 'telecaller1.mum@myconnect.com')->firstOrFail();
        $empDel = User::where('email', 'telecaller.del@myconnect.com')->firstOrFail();

        $custMum = Customer::create([
            'customer_code' => 'CUST-AN1',
            'organization_id' => $mumbaiBranch->organization_id,
            'branch_id' => $mumbaiBranch->id,
            'name' => 'Mumbai Client',
            'phone' => '+919820010101',
            'status' => 'active',
        ]);

        // 2 Mumbai leads: 1 converted, 1 lost -> 50% conversion
        $l1 = Lead::create([
            'lead_code' => 'LEAD-AN1',
            'organization_id' => $mumbaiBranch->organization_id,
            'branch_id' => $mumbaiBranch->id,
            'customer_id' => $custMum->id,
            'assigned_to' => $empMum->id,
            'title' => 'Converted Deal',
            'source' => 'website',
            'priority' => 'high',
            'status' => LeadStatus::CONVERTED,
        ]);
        Lead::create([
            'lead_code' => 'LEAD-AN2',
            'organization_id' => $mumbaiBranch->organization_id,
            'branch_id' => $mumbaiBranch->id,
            'customer_id' => $custMum->id,
            'assigned_to' => $empMum->id,
            'title' => 'Lost Deal',
            'source' => 'referral',
            'priority' => 'low',
            'status' => LeadStatus::LOST,
        ]);

        // 1 Delhi lead
        $custDel = Customer::create([
            'customer_code' => 'CUST-AN2',
            'organization_id' => $delhiBranch->organization_id,
            'branch_id' => $delhiBranch->id,
            'name' => 'Delhi Client',
            'phone' => '+919810010101',
            'status' => 'active',
        ]);
        Lead::create([
            'lead_code' => 'LEAD-AN3',
            'organization_id' => $delhiBranch->organization_id,
            'branch_id' => $delhiBranch->id,
            'customer_id' => $custDel->id,
            'assigned_to' => $empDel->id,
            'title' => 'Delhi Lead',
            'source' => 'website',
            'priority' => 'medium',
            'status' => LeadStatus::ASSIGNED,
        ]);

        // Calls with private recording fields that must NEVER appear in analytics
        Call::create([
            'call_code' => 'CALL-AN1',
            'provider' => 'exotel',
            'direction' => 'outbound',
            'organization_id' => $mumbaiBranch->organization_id,
            'branch_id' => $mumbaiBranch->id,
            'employee_id' => $empMum->id,
            'customer_id' => $custMum->id,
            'lead_id' => $l1->id,
            'customer_phone' => '+919820010101',
            'status' => 'completed',
            'duration_seconds' => 60,
            'disposition' => 'converted',
            'recording_url' => 'https://secret-vendor.example.com/audio.mp3',
            'recording_storage_path' => 'call-recordings/secret.mp3',
        ]);
        Call::create([
            'call_code' => 'CALL-AN2',
            'provider' => 'exotel',
            'direction' => 'inbound',
            'organization_id' => $mumbaiBranch->organization_id,
            'branch_id' => $mumbaiBranch->id,
            'employee_id' => $empMum->id,
            'customer_id' => $custMum->id,
            'lead_id' => $l1->id,
            'customer_phone' => '+919820010101',
            'status' => 'missed',
            'duration_seconds' => 0,
        ]);

        // Tasks: 1 completed, 1 overdue
        Task::create([
            'task_code' => 'TASK-AN1',
            'organization_id' => $mumbaiBranch->organization_id,
            'branch_id' => $mumbaiBranch->id,
            'lead_id' => $l1->id,
            'assigned_to' => $empMum->id,
            'title' => 'Done Task',
            'type' => 'follow_up',
            'status' => 'completed',
            'due_at' => now()->subHour(),
            'completed_at' => now(),
        ]);
        Task::create([
            'task_code' => 'TASK-AN2',
            'organization_id' => $mumbaiBranch->organization_id,
            'branch_id' => $mumbaiBranch->id,
            'lead_id' => $l1->id,
            'assigned_to' => $empMum->id,
            'title' => 'Overdue Task',
            'type' => 'callback',
            'status' => 'pending',
            'due_at' => now()->subDays(2),
        ]);

        // Branch Admin Mumbai sees ONLY Mumbai KPIs (2 leads, 50% conv, 2 calls)
        $baToken = $this->loginAs('branchadmin.mum@myconnect.com');
        $ov = $this->withHeader('Authorization', "Bearer {$baToken}")
            ->getJson('/api/v1/analytics/overview?preset=today');

        $ov->assertStatus(200)
            ->assertJsonPath('data.kpis.total_leads', 2)
            ->assertJsonPath('data.kpis.converted_leads', 1)
            ->assertJsonPath('data.kpis.lost_leads', 1)
            ->assertJsonPath('data.kpis.lead_conversion_percentage', 50)
            ->assertJsonPath('data.kpis.total_calls', 2)
            ->assertJsonPath('data.kpis.connected_calls', 1)
            ->assertJsonPath('data.kpis.missed_calls', 1)
            ->assertJsonPath('data.kpis.completed_tasks', 1);

        // Yesterday filter excludes today's records
        $this->withHeader('Authorization', "Bearer {$baToken}")
            ->getJson('/api/v1/analytics/overview?preset=yesterday')
            ->assertStatus(200)
            ->assertJsonPath('data.kpis.total_leads', 0);

        // Call analytics never leaks secret recording URLs or paths
        $callAnalytics = $this->withHeader('Authorization', "Bearer {$baToken}")
            ->getJson('/api/v1/analytics/calls');
        $callAnalytics->assertStatus(200)
            ->assertJsonPath('data.summary.outbound_calls', 1)
            ->assertJsonPath('data.summary.inbound_calls', 1);
        $this->assertStringNotContainsString('secret-vendor.example.com', $callAnalytics->getContent());
        $this->assertStringNotContainsString('call-recordings/secret.mp3', $callAnalytics->getContent());

        // Set real Employee Target & check Team Analytics
        $this->withHeader('Authorization', "Bearer {$baToken}")
            ->postJson('/api/v1/analytics/targets', [
                'employee_id' => $empMum->id,
                'period_start' => now()->startOfMonth()->toDateString(),
                'period_end' => now()->endOfMonth()->toDateString(),
                'target_calls' => 10,
                'target_conversions' => 2,
            ])
            ->assertStatus(201);

        $this->withHeader('Authorization', "Bearer {$baToken}")
            ->getJson('/api/v1/analytics/teams')
            ->assertStatus(200)
            ->assertJsonPath('data.targets.0.actual_calls', 2)
            ->assertJsonPath('data.targets.0.actual_conversions', 1);
    }

    public function test_rbac_isolation_and_export_pdf_xlsx_generation(): void
    {
        $delhiBranch = Branch::where('code', 'BR-DEL-02')->firstOrFail();
        $baToken = $this->loginAs('branchadmin.mum@myconnect.com');
        $empToken = $this->loginAs('telecaller1.mum@myconnect.com');
        $saToken = $this->loginAs('superadmin@myconnect.com');

        // 1. Branch Admin cannot query Delhi branch
        $this->withHeader('Authorization', "Bearer {$baToken}")
            ->getJson("/api/v1/analytics/overview?branch_id={$delhiBranch->id}")
            ->assertStatus(403)
            ->assertJsonPath('code', 'BRANCH_ISOLATION');

        // 2. Branch Admin cannot export organization report
        $this->withHeader('Authorization', "Bearer {$baToken}")
            ->getJson('/api/v1/analytics/exports/organization?format=pdf')
            ->assertStatus(403);

        // 3. Employee cannot access teams, branches, or export branch reports
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$empToken}")
            ->getJson('/api/v1/analytics/teams')
            ->assertStatus(403);

        $this->withHeader('Authorization', "Bearer {$empToken}")
            ->getJson('/api/v1/analytics/branches')
            ->assertStatus(403);

        $this->withHeader('Authorization', "Bearer {$empToken}")
            ->getJson('/api/v1/analytics/exports/branch?format=xlsx')
            ->assertStatus(403);

        // Employee only sees self in /analytics/employees
        $empRes = $this->withHeader('Authorization', "Bearer {$empToken}")
            ->getJson('/api/v1/analytics/employees');
        $empRes->assertStatus(200);
        $this->assertCount(1, $empRes->json('data.data'));

        // 4. Super Admin can export valid PDF & XLSX
        $this->app['auth']->forgetGuards();
        $pdfRes = $this->withHeader('Authorization', "Bearer {$saToken}")
            ->get('/api/v1/analytics/exports/employee?format=pdf');
        $pdfRes->assertStatus(200)
            ->assertHeader('Content-Type', 'application/pdf');
        $this->assertStringStartsWith('%PDF-1.4', $pdfRes->getContent());
        $this->assertStringContainsString('%%EOF', $pdfRes->getContent());

        $xlsxRes = $this->withHeader('Authorization', "Bearer {$saToken}")
            ->get('/api/v1/analytics/exports/branch?format=xlsx');
        $xlsxRes->assertStatus(200)
            ->assertHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        $this->assertStringStartsWith("PK\x03\x04", $xlsxRes->getContent());
    }
}
