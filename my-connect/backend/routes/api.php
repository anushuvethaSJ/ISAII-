<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\ProfileController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| MY CONNECT - REST API Routes (Part 1 Foundation & Authentication)
|--------------------------------------------------------------------------
|
| Base URL: /api/v1
| All endpoints return standardized JSON envelopes.
|
*/

Route::prefix('v1')->group(function () {

    // System Health & Telemetry
    Route::get('/health', function () {
        return response()->json([
            'status' => 'operational',
            'system' => 'MY CONNECT Enterprise ERP & CRM',
            'version' => '1.0.0-foundation',
            'timestamp' => now()->toIso8601String(),
        ]);
    });

    // Public Authentication Endpoints
    Route::prefix('auth')->group(function () {
        Route::post('/login', [AuthController::class, 'login'])->name('auth.login');
    });

    // Protected Endpoints: Sanctum Token + Active Account Verification
    Route::middleware(['auth:sanctum', 'account.active'])->group(function () {

        // User & Session Management
        Route::prefix('auth')->group(function () {
            Route::get('/me', [AuthController::class, 'me'])->name('auth.me');
            Route::post('/logout', [AuthController::class, 'logout'])->name('auth.logout');
            Route::post('/logout-all', [AuthController::class, 'logoutAll'])->name('auth.logoutAll');
            Route::put('/password', [ProfileController::class, 'changePassword'])->name('auth.changePassword');
        });

        // -------------------------------------------------------------
        // ROLE-BASED ACCESS CONTROL (RBAC) ROUTE GROUPS
        // -------------------------------------------------------------

        // 1. Super Admin Scope
        Route::prefix('super-admin')->middleware('role:super_admin')->group(function () {
            Route::get('/overview', function () {
                return response()->json([
                    'success' => true,
                    'message' => 'Super Admin Authorized Access Verified',
                    'data' => [
                        'accessible_modules' => ['branches', 'all_users', 'telephony_config', 'audit_logs', 'global_reports'],
                    ]
                ]);
            });
        });

        // 2. Branch Admin Scope
        Route::prefix('branch-admin')->middleware('role:branch_admin')->group(function () {
            Route::get('/overview', function (Request $request) {
                return response()->json([
                    'success' => true,
                    'message' => 'Branch Admin Authorized Access Verified',
                    'data' => [
                        'branch_id' => $request->user()->branch_id,
                        'accessible_modules' => ['branch_team', 'branch_leads', 'call_monitoring', 'branch_reports'],
                    ]
                ]);
            });
        });

        // 3. Team Leader Scope
        Route::prefix('team-leader')->middleware('role:team_leader')->group(function () {
            Route::get('/overview', function (Request $request) {
                return response()->json([
                    'success' => true,
                    'message' => 'Team Leader Authorized Access Verified',
                    'data' => [
                        'accessible_modules' => ['team_queue', 'lead_allocation', 'live_call_barging', 'team_performance'],
                    ]
                ]);
            });
        });

        // 4. Employee / Telecaller Scope
        Route::prefix('employee')->middleware('role:employee')->group(function () {
            Route::get('/overview', function (Request $request) {
                return response()->json([
                    'success' => true,
                    'message' => 'Employee Telecaller Authorized Access Verified',
                    'data' => [
                        'accessible_modules' => ['assigned_leads', 'dialer_interface', 'call_history', 'daily_targets'],
                    ]
                ]);
            });
        });
    });
});
