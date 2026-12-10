<?php

namespace App\Http\Controllers\Api;

use App\Http\Requests\Auth\LoginRequest;
use App\Services\AuthService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class AuthController extends BaseApiController
{
    public function __construct(
        protected AuthService $authService
    ) {}

    /**
     * Authenticate user with email and password.
     * POST /api/v1/auth/login
     */
    public function login(LoginRequest $request): JsonResponse
    {
        // 1. Enforce rate limiting against brute force
        $request->ensureIsNotRateLimited();

        try {
            // 2. Perform authentication via domain service
            $authData = $this->authService->authenticate(
                email: $request->input('email'),
                password: $request->input('password'),
                request: $request,
                deviceName: $request->input('device_name')
            );

            // 3. Clear rate limiter on success
            $request->clearRateLimit();

            return $this->sendResponse(
                data: $authData,
                message: 'Authentication successful. Welcome to MY CONNECT.',
                statusCode: Response::HTTP_OK
            );
        } catch (\Illuminate\Validation\ValidationException $e) {
            $request->hitRateLimit();
            return $this->sendError(
                error: $e->getMessage(),
                errorMessages: $e->errors(),
                statusCode: Response::HTTP_UNPROCESSABLE_ENTITY,
                errorCode: 'AUTH_FAILED'
            );
        } catch (\Throwable $e) {
            $request->hitRateLimit();
            return $this->sendError(
                error: 'An unexpected system error occurred during authentication.',
                errorMessages: config('app.debug') ? [$e->getMessage()] : [],
                statusCode: Response::HTTP_INTERNAL_SERVER_ERROR,
                errorCode: 'AUTH_SYSTEM_ERROR'
            );
        }
    }

    /**
     * Terminate the current session token.
     * POST /api/v1/auth/logout
     */
    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user) {
            $this->authService->logout($user, $request);
        }

        return $this->sendResponse(
            data: null,
            message: 'You have been successfully logged out of MY CONNECT.',
            statusCode: Response::HTTP_OK
        );
    }

    /**
     * Terminate all active sessions across all devices.
     * POST /api/v1/auth/logout-all
     */
    public function logoutAll(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user) {
            $this->authService->logoutAllDevices($user, $request);
        }

        return $this->sendResponse(
            data: null,
            message: 'All active sessions on all devices have been terminated.',
            statusCode: Response::HTTP_OK
        );
    }

    /**
     * Return authenticated user profile, permissions, and active branch context.
     * GET /api/v1/auth/me
     */
    public function me(Request $request): JsonResponse
    {
        $user = $request->user()->load(['branch', 'organization']);

        return $this->sendResponse(
            data: [
                'user' => [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'phone' => $user->phone,
                    'employee_code' => $user->employee_code,
                    'designation' => $user->designation,
                    'joining_date' => $user->joining_date?->format('Y-m-d'),
                    'must_change_password' => (bool) $user->must_change_password,
                    'role' => $user->role->value,
                    'role_label' => $user->role->label(),
                    'status' => $user->status->value,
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
                    'last_login_at' => $user->last_login_at?->toIso8601String(),
                ],
                'abilities' => $user->currentAccessToken()?->abilities ?? [],
            ],
            message: 'User profile retrieved successfully.'
        );
    }
}
