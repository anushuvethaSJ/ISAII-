<?php

namespace App\Services;

use App\Enums\UserRole;
use App\Enums\UserStatus;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthService
{
    /**
     * Authenticate user credentials, check status, issue Sanctum token and log activity.
     */
    public function authenticate(string $email, string $password, Request $request, ?string $deviceName = null): array
    {
        $user = User::with(['branch', 'organization'])->where('email', $email)->first();

        // 1. Check user existence and password hash
        if (!$user || !Hash::check($password, $user->password)) {
            $this->logActivity(
                userId: $user?->id,
                email: $email,
                event: 'login_failed',
                request: $request,
                metadata: ['reason' => 'invalid_credentials']
            );

            throw ValidationException::withMessages([
                'email' => ['These credentials do not match our records.'],
            ]);
        }

        // 2. Check if account is active
        if (!$user->isActive()) {
            $this->logActivity(
                userId: $user->id,
                email: $email,
                event: 'login_failed',
                request: $request,
                metadata: ['reason' => 'account_' . $user->status->value]
            );

            throw ValidationException::withMessages([
                'email' => ['Your enterprise account is currently ' . $user->status->label() . '. Please contact the Super Admin.'],
            ]);
        }

        // 2b. Check if user's organization is deactivated (for non-super-admin users)
        if (!$user->isSuperAdmin() && $user->organization && !$user->organization->isActive()) {
            $this->logActivity(
                userId: $user->id,
                email: $email,
                event: 'login_failed',
                request: $request,
                metadata: ['reason' => 'organization_inactive', 'organization_id' => $user->organization_id]
            );

            throw ValidationException::withMessages([
                'email' => ['Your organization is currently deactivated. Please contact the Super Administrator.'],
            ]);
        }

        // 3. Determine token abilities based on user role
        $abilities = $this->resolveAbilitiesForRole($user->role);

        // 4. Issue Sanctum Bearer Token
        $tokenName = $deviceName ?: ($request->header('User-Agent') ? substr($request->header('User-Agent'), 0, 50) : 'API-Token');
        $tokenResult = $user->createToken($tokenName, $abilities);

        // 5. Update user login telemetry
        $user->forceFill([
            'last_login_at' => now(),
            'last_login_ip' => $request->ip(),
        ])->saveQuietly();

        // 6. Log successful authentication in audit logs
        $this->logActivity(
            userId: $user->id,
            email: $email,
            event: 'login_success',
            request: $request,
            metadata: [
                'role' => $user->role->value,
                'branch_id' => $user->branch_id,
                'token_id' => $tokenResult->accessToken->id,
            ]
        );

        return [
            'token' => $tokenResult->plainTextToken,
            'token_type' => 'Bearer',
            'expires_at' => $tokenResult->accessToken->expires_at?->toIso8601String(),
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'employee_code' => $user->employee_code,
                'role' => $user->role->value,
                'role_label' => $user->role->label(),
                'status' => $user->status->value,
                'designation' => $user->designation,
                'must_change_password' => (bool) $user->must_change_password,
                'organization' => $user->organization ? [
                    'id' => $user->organization->id,
                    'organization_name' => $user->organization->organization_name,
                    'organization_code' => $user->organization->organization_code,
                    'status' => $user->organization->status,
                ] : null,
                'branch' => $user->branch ? [
                    'id' => $user->branch->id,
                    'name' => $user->branch->name,
                    'code' => $user->branch->code,
                    'city' => $user->branch->city,
                ] : null,
                'dashboard_url' => $user->role->dashboardRoute(),
            ],
            'abilities' => $abilities,
        ];
    }

    /**
     * Terminate current access token (single device logout).
     */
    public function logout(User $user, Request $request): void
    {
        $currentToken = $user->currentAccessToken();
        if ($currentToken) {
            $currentToken->delete();
        }

        $this->logActivity(
            userId: $user->id,
            email: $user->email,
            event: 'logout',
            request: $request
        );
    }

    /**
     * Terminate all access tokens across all devices.
     */
    public function logoutAllDevices(User $user, Request $request): void
    {
        $user->tokens()->delete();

        $this->logActivity(
            userId: $user->id,
            email: $user->email,
            event: 'logout_all_devices',
            request: $request
        );
    }

    /**
     * Map user role to Sanctum fine-grained token abilities.
     */
    protected function resolveAbilitiesForRole(UserRole $role): array
    {
        return match($role) {
            UserRole::SUPER_ADMIN => ['*'],
            UserRole::BRANCH_ADMIN => [
                'branch:read',
                'branch:update',
                'users:read',
                'users:manage-branch',
                'leads:read-branch',
                'leads:assign',
                'calls:monitor',
                'reports:branch',
            ],
            UserRole::TEAM_LEADER => [
                'team:read',
                'team:manage',
                'leads:read-team',
                'leads:distribute',
                'calls:monitor-team',
                'reports:team',
            ],
            UserRole::EMPLOYEE => [
                'leads:read-assigned',
                'calls:initiate',
                'calls:log',
                'followups:manage-assigned',
                'profile:read',
            ],
        };
    }

    /**
     * Store audit trail entry.
     */
    protected function logActivity(?int $userId, string $email, string $event, Request $request, array $metadata = []): void
    {
        try {
            DB::table('auth_activity_logs')->insert([
                'user_id' => $userId,
                'email' => $email,
                'event' => $event,
                'ip_address' => $request->ip(),
                'user_agent' => substr($request->userAgent() ?? '', 0, 500),
                'metadata' => !empty($metadata) ? json_encode($metadata) : null,
                'created_at' => now(),
            ]);
        } catch (\Throwable) {
            // Non-blocking: fail quietly if log table unavailable during bootstrap
        }
    }
}
