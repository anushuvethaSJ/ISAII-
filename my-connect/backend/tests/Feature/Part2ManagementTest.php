<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\Branch;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class Part2ManagementTest extends TestCase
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

    public function test_super_admin_can_create_edit_and_toggle_organization(): void
    {
        $token = $this->loginAs('superadmin@myconnect.com');

        // Create
        $create = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/organizations', [
                'organization_name' => 'Nova TeleServe Pvt Ltd',
                'organization_code' => 'ORG-NOV-03',
                'email' => 'contact@novateleserve.com',
                'phone' => '+91 22 5555 1234',
                'address' => 'Lower Parel, Mumbai',
            ]);

        $create->assertStatus(201)
            ->assertJsonPath('data.organization_code', 'ORG-NOV-03');

        $orgId = $create->json('data.id');

        // Duplicate code rejected
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/organizations', [
                'organization_name' => 'Duplicate Org',
                'organization_code' => 'ORG-NOV-03',
            ])
            ->assertStatus(422);

        // Edit
        $this->withHeader('Authorization', "Bearer {$token}")
            ->putJson("/api/v1/organizations/{$orgId}", [
                'organization_name' => 'Nova TeleServe Global',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.organization_name', 'Nova TeleServe Global');

        // Deactivate
        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson("/api/v1/organizations/{$orgId}/status", [
                'status' => 'inactive',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'inactive');
    }

    public function test_deactivated_organization_blocks_employee_login(): void
    {
        $token = $this->loginAs('superadmin@myconnect.com');
        $org = Organization::where('organization_code', 'ORG-MC-01')->firstOrFail();

        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson("/api/v1/organizations/{$org->id}/status", ['status' => 'inactive'])
            ->assertStatus(200);

        $this->postJson('/api/v1/auth/login', [
            'email' => 'telecaller1.mum@myconnect.com',
            'password' => 'Password@123',
        ])->assertStatus(422);
    }

    public function test_branch_creation_and_per_org_code_uniqueness(): void
    {
        $token = $this->loginAs('superadmin@myconnect.com');
        $org1 = Organization::where('organization_code', 'ORG-MC-01')->firstOrFail();
        $org2 = Organization::where('organization_code', 'ORG-APX-02')->firstOrFail();

        // Duplicate branch code in same organization rejected
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/branches', [
                'organization_id' => $org1->id,
                'name' => 'Duplicate Mumbai',
                'code' => 'BR-MUM-01',
                'city' => 'Mumbai',
            ])
            ->assertStatus(422);

        // Same branch code in a DIFFERENT organization is allowed
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/branches', [
                'organization_id' => $org2->id,
                'name' => 'Apex Mumbai Hub',
                'code' => 'BR-MUM-01',
                'city' => 'Mumbai',
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.organization_id', $org2->id);
    }

    public function test_deactivated_branch_rejects_new_employee_assignments(): void
    {
        $token = $this->loginAs('superadmin@myconnect.com');
        $branch = Branch::where('code', 'BR-BLR-03')->firstOrFail();

        $this->withHeader('Authorization', "Bearer {$token}")
            ->patchJson("/api/v1/branches/{$branch->id}/status", ['status' => 'inactive'])
            ->assertStatus(200);

        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/employees', [
                'employee_code' => 'EMP-TC-500',
                'name' => 'Blocked Assignment',
                'email' => 'blocked@myconnect.com',
                'organization_id' => $branch->organization_id,
                'branch_id' => $branch->id,
                'role' => 'employee',
            ])
            ->assertStatus(422)
            ->assertJsonPath('code', 'BRANCH_INACTIVE');
    }

    public function test_super_admin_can_create_employee_with_temp_password_and_enforce_unique_code(): void
    {
        $token = $this->loginAs('superadmin@myconnect.com');
        $branch = Branch::where('code', 'BR-MUM-01')->firstOrFail();

        $create = $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/employees', [
                'employee_code' => 'EMP-TC-301',
                'name' => 'Karan Mehta',
                'email' => 'karan.mehta@myconnect.com',
                'phone' => '+91 98200 77777',
                'organization_id' => $branch->organization_id,
                'branch_id' => $branch->id,
                'designation' => 'Senior Telecaller',
                'role' => 'employee',
            ]);

        $create->assertStatus(201)
            ->assertJsonPath('data.employee.employee_code', 'EMP-TC-301')
            ->assertJsonPath('data.must_change_password', true);

        $tempPass = $create->json('data.temporary_password');
        $createdUser = User::where('email', 'karan.mehta@myconnect.com')->firstOrFail();
        $this->assertTrue(Hash::check($tempPass, $createdUser->password));
        $this->assertTrue($createdUser->must_change_password);

        // Duplicate employee_code rejected
        $this->withHeader('Authorization', "Bearer {$token}")
            ->postJson('/api/v1/employees', [
                'employee_code' => 'EMP-TC-301',
                'name' => 'Another User',
                'email' => 'another@myconnect.com',
                'organization_id' => $branch->organization_id,
                'branch_id' => $branch->id,
                'role' => 'employee',
            ])
            ->assertStatus(422);
    }

    public function test_branch_isolation_and_privilege_escalation_prevention(): void
    {
        $branchAdminToken = $this->loginAs('branchadmin.mum@myconnect.com');
        $delhiBranch = Branch::where('code', 'BR-DEL-02')->firstOrFail();
        $delhiEmployee = User::where('email', 'telecaller.del@myconnect.com')->firstOrFail();

        // 1. Branch Admin cannot view Organizations
        $this->withHeader('Authorization', "Bearer {$branchAdminToken}")
            ->getJson('/api/v1/organizations')
            ->assertStatus(403);

        // 2. Branch Admin cannot view another branch
        $this->withHeader('Authorization', "Bearer {$branchAdminToken}")
            ->getJson("/api/v1/branches/{$delhiBranch->id}")
            ->assertStatus(403)
            ->assertJsonPath('code', 'BRANCH_ISOLATION');

        // 3. Branch Admin cannot view or modify Delhi employee
        $this->withHeader('Authorization', "Bearer {$branchAdminToken}")
            ->getJson("/api/v1/employees/{$delhiEmployee->id}")
            ->assertStatus(403);

        $this->withHeader('Authorization', "Bearer {$branchAdminToken}")
            ->patchJson("/api/v1/employees/{$delhiEmployee->id}/status", ['status' => 'inactive'])
            ->assertStatus(403);

        // 4. Branch Admin cannot escalate privileges to super_admin or branch_admin
        $this->withHeader('Authorization', "Bearer {$branchAdminToken}")
            ->postJson('/api/v1/employees', [
                'employee_code' => 'EMP-ESC-01',
                'name' => 'Escalated User',
                'email' => 'esc@myconnect.com',
                'role' => 'super_admin',
            ])
            ->assertStatus(403)
            ->assertJsonPath('code', 'PRIVILEGE_ESCALATION_BLOCKED');

        $this->withHeader('Authorization', "Bearer {$branchAdminToken}")
            ->postJson('/api/v1/employees', [
                'employee_code' => 'EMP-ESC-02',
                'name' => 'Escalated BA',
                'email' => 'esc2@myconnect.com',
                'role' => 'branch_admin',
            ])
            ->assertStatus(403)
            ->assertJsonPath('code', 'PRIVILEGE_ESCALATION_BLOCKED');

        // 5. Branch Admin creating an employee with spoofed branch_id is forced into own branch
        $mumbaiBranch = Branch::where('code', 'BR-MUM-01')->firstOrFail();
        $res = $this->withHeader('Authorization', "Bearer {$branchAdminToken}")
            ->postJson('/api/v1/employees', [
                'employee_code' => 'EMP-MUM-NEW1',
                'name' => 'Mumbai New Hire',
                'email' => 'mumbainew@myconnect.com',
                'organization_id' => 9999,
                'branch_id' => $delhiBranch->id,
                'role' => 'employee',
            ]);

        $res->assertStatus(201)
            ->assertJsonPath('data.employee.branch_id', $mumbaiBranch->id);
    }

    public function test_employee_cannot_access_other_employee_or_admin_endpoints(): void
    {
        $empToken = $this->loginAs('telecaller1.mum@myconnect.com');
        $otherEmp = User::where('email', 'telecaller.del@myconnect.com')->firstOrFail();

        $this->withHeader('Authorization', "Bearer {$empToken}")
            ->getJson('/api/v1/employees')
            ->assertStatus(403);

        $this->withHeader('Authorization', "Bearer {$empToken}")
            ->getJson("/api/v1/employees/{$otherEmp->id}")
            ->assertStatus(403);

        $this->withHeader('Authorization', "Bearer {$empToken}")
            ->getJson('/api/v1/organizations')
            ->assertStatus(403);
    }
}
