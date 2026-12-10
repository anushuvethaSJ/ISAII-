<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Enums\UserStatus;
use App\Models\Branch;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AuthFoundationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    public function test_health_endpoint_returns_operational(): void
    {
        $response = $this->getJson('/api/v1/health');

        $response->assertStatus(200)
            ->assertJson([
                'status' => 'operational',
                'system' => 'MY CONNECT Enterprise ERP & CRM',
            ]);
    }

    public function test_seeded_users_have_hashed_passwords_and_branches(): void
    {
        $this->assertDatabaseCount('branches', 3);
        $this->assertDatabaseCount('users', 6);

        $superAdmin = User::where('email', 'superadmin@myconnect.com')->first();
        $this->assertNotNull($superAdmin);
        $this->assertTrue(Hash::check('Password@123', $superAdmin->password));
        $this->assertSame(UserRole::SUPER_ADMIN, $superAdmin->role);
    }

    public function test_super_admin_can_login_and_access_protected_routes(): void
    {
        $response = $this->postJson('/api/v1/auth/login', [
            'email' => 'superadmin@myconnect.com',
            'password' => 'Password@123',
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.user.role', 'super_admin')
            ->assertJsonPath('data.user.dashboard_url', '/dashboard/super-admin');

        $token = $response->json('data.token');
        $this->assertNotEmpty($token);

        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/v1/auth/me')
            ->assertStatus(200)
            ->assertJsonPath('data.user.email', 'superadmin@myconnect.com');

        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/v1/super-admin/overview')
            ->assertStatus(200)
            ->assertJsonPath('success', true);
    }

    public function test_invalid_credentials_are_rejected(): void
    {
        $response = $this->postJson('/api/v1/auth/login', [
            'email' => 'superadmin@myconnect.com',
            'password' => 'WrongPassword!',
        ]);

        $response->assertStatus(422)
            ->assertJsonPath('success', false)
            ->assertJsonPath('code', 'AUTH_FAILED');

        $this->assertDatabaseHas('auth_activity_logs', [
            'email' => 'superadmin@myconnect.com',
            'event' => 'login_failed',
        ]);
    }

    public function test_inactive_user_cannot_login_and_existing_token_is_revoked(): void
    {
        $response = $this->postJson('/api/v1/auth/login', [
            'email' => 'inactive.user@myconnect.com',
            'password' => 'Password@123',
        ]);

        $response->assertStatus(422)
            ->assertJsonPath('success', false);

        // Simulate user deactivated after token issuance
        $employee = User::where('email', 'telecaller1.mum@myconnect.com')->first();
        $token = $employee->createToken('test-device', ['leads:read-assigned'])->plainTextToken;
        $employee->update(['status' => UserStatus::INACTIVE]);

        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/v1/auth/me')
            ->assertStatus(403)
            ->assertJsonPath('code', 'ACCOUNT_INACTIVE');

        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_unauthenticated_access_to_protected_route_returns_401(): void
    {
        $this->getJson('/api/v1/auth/me')
            ->assertStatus(401)
            ->assertJsonPath('code', 'UNAUTHENTICATED');

        $this->getJson('/api/v1/super-admin/overview')
            ->assertStatus(401);
    }

    public function test_role_based_access_control_blocks_unauthorized_roles(): void
    {
        $loginRes = $this->postJson('/api/v1/auth/login', [
            'email' => 'telecaller1.mum@myconnect.com',
            'password' => 'Password@123',
        ]);
        $token = $loginRes->json('data.token');

        // Employee can access employee overview
        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/v1/employee/overview')
            ->assertStatus(200);

        // Employee cannot access super-admin, branch-admin, or team-leader endpoints
        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/v1/super-admin/overview')
            ->assertStatus(403)
            ->assertJsonPath('code', 'FORBIDDEN_ROLE');

        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/v1/branch-admin/overview')
            ->assertStatus(403)
            ->assertJsonPath('code', 'FORBIDDEN_ROLE');

        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/v1/team-leader/overview')
            ->assertStatus(403)
            ->assertJsonPath('code', 'FORBIDDEN_ROLE');
    }

    public function test_logout_invalidates_sanctum_token(): void
    {
        $loginRes = $this->postJson('/api/v1/auth/login', [
            'email' => 'branchadmin.mum@myconnect.com',
            'password' => 'Password@123',
        ]);
        $token = $loginRes->json('data.token');

        $this->assertDatabaseCount('personal_access_tokens', 1);

        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->postJson('/api/v1/auth/logout')
            ->assertStatus(200)
            ->assertJsonPath('success', true);

        $this->assertDatabaseCount('personal_access_tokens', 0);

        // Reset auth guard cache to ensure token is rejected on subsequent request
        $this->app['auth']->forgetGuards();

        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->getJson('/api/v1/auth/me')
            ->assertStatus(401);
    }

    public function test_password_change_validates_complexity_and_updates_hash(): void
    {
        $loginRes = $this->postJson('/api/v1/auth/login', [
            'email' => 'teamleader.mum@myconnect.com',
            'password' => 'Password@123',
        ]);
        $token = $loginRes->json('data.token');

        // Weak password rejected
        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->putJson('/api/v1/auth/password', [
                'current_password' => 'Password@123',
                'new_password' => 'weak',
                'new_password_confirmation' => 'weak',
            ])
            ->assertStatus(422);

        // Strong password accepted
        $this->withHeader('Authorization', 'Bearer ' . $token)
            ->putJson('/api/v1/auth/password', [
                'current_password' => 'Password@123',
                'new_password' => 'NewStrong@2026!',
                'new_password_confirmation' => 'NewStrong@2026!',
            ])
            ->assertStatus(200);

        $user = User::where('email', 'teamleader.mum@myconnect.com')->first();
        $this->assertTrue(Hash::check('NewStrong@2026!', $user->password));
    }
}
