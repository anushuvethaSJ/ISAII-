<?php

use App\Http\Controllers\Api\AnalyticsController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BranchController;
use App\Http\Controllers\Api\CallController;
use App\Http\Controllers\Api\CoachingController;
use App\Http\Controllers\Api\CustomerController;
use App\Http\Controllers\Api\EmployeeController;
use App\Http\Controllers\Api\LeadController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\OrganizationController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\QualityController;
use App\Http\Controllers\Api\TaskController;
use App\Http\Controllers\Api\TelephonySettingController;
use App\Http\Controllers\Api\TelephonyWebhookController;
use App\Models\Branch;
use App\Models\Organization;
use App\Models\User;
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

    // Public Telephony Provider Webhooks (validated by provider + optional secret)
    Route::post('/telephony/webhooks/{provider}', [TelephonyWebhookController::class, 'handle'])
        ->name('telephony.webhook');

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
                        'total_organizations' => Organization::count(),
                        'active_organizations' => Organization::where('status', 'active')->count(),
                        'total_branches' => Branch::count(),
                        'active_branches' => Branch::where('status', 'active')->count(),
                        'total_employees' => User::where('role', '!=', 'super_admin')->count(),
                        'active_employees' => User::where('role', '!=', 'super_admin')->where('status', 'active')->count(),
                        'accessible_modules' => ['organizations', 'branches', 'employees', 'audit_logs'],
                    ]
                ]);
            });
        });

        // 2. Branch Admin Scope
        Route::prefix('branch-admin')->middleware('role:branch_admin')->group(function () {
            Route::get('/overview', function (Request $request) {
                $user = $request->user();
                $branch = $user->branch()->with(['organization:id,organization_name,organization_code', 'manager:id,name,email'])->first();
                $branchEmployees = User::where('branch_id', $user->branch_id)->where('role', '!=', 'super_admin');

                return response()->json([
                    'success' => true,
                    'message' => 'Branch Admin Authorized Access Verified',
                    'data' => [
                        'branch' => $branch,
                        'total_employees' => (clone $branchEmployees)->count(),
                        'active_employees' => (clone $branchEmployees)->where('status', 'active')->count(),
                        'team_leaders_count' => (clone $branchEmployees)->where('role', 'team_leader')->count(),
                        'telecallers_count' => (clone $branchEmployees)->where('role', 'employee')->count(),
                        'accessible_modules' => ['branch_overview', 'branch_employees', 'employee_creation'],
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

        // -------------------------------------------------------------
        // PART 2: ORGANIZATION, BRANCH & EMPLOYEE MANAGEMENT APIS
        // -------------------------------------------------------------

        // Organizations (Super Admin only)
        Route::prefix('organizations')->middleware('role:super_admin')->group(function () {
            Route::get('/', [OrganizationController::class, 'index']);
            Route::post('/', [OrganizationController::class, 'store']);
            Route::get('/{id}', [OrganizationController::class, 'show']);
            Route::put('/{id}', [OrganizationController::class, 'update']);
            Route::patch('/{id}/status', [OrganizationController::class, 'updateStatus']);
        });

        // Branches (Read/Update scoped in controller; Create/Status Super Admin only)
        Route::prefix('branches')->group(function () {
            Route::get('/', [BranchController::class, 'index'])->middleware('role:super_admin,branch_admin,team_leader');
            Route::post('/', [BranchController::class, 'store'])->middleware('role:super_admin');
            Route::get('/{id}', [BranchController::class, 'show'])->middleware('role:super_admin,branch_admin,team_leader');
            Route::put('/{id}', [BranchController::class, 'update'])->middleware('role:super_admin,branch_admin');
            Route::patch('/{id}/status', [BranchController::class, 'updateStatus'])->middleware('role:super_admin');
        });

        // Employees (Read/Manage scoped in controller)
        Route::prefix('employees')->group(function () {
            Route::get('/', [EmployeeController::class, 'index'])->middleware('role:super_admin,branch_admin,team_leader');
            Route::post('/', [EmployeeController::class, 'store'])->middleware('role:super_admin,branch_admin');
            Route::get('/{id}', [EmployeeController::class, 'show'])->middleware('role:super_admin,branch_admin,team_leader,employee');
            Route::put('/{id}', [EmployeeController::class, 'update'])->middleware('role:super_admin,branch_admin');
            Route::patch('/{id}/status', [EmployeeController::class, 'updateStatus'])->middleware('role:super_admin,branch_admin');
        });

        // -------------------------------------------------------------
        // PART 3: CRM, CUSTOMER & LEAD MANAGEMENT APIS
        // -------------------------------------------------------------
        Route::get('/crm/overview', [LeadController::class, 'overview']);

        // Customers
        Route::prefix('customers')->group(function () {
            Route::get('/', [CustomerController::class, 'index']);
            Route::post('/check-duplicates', [CustomerController::class, 'checkDuplicates']);
            Route::post('/', [CustomerController::class, 'store']);
            Route::get('/{id}', [CustomerController::class, 'show']);
            Route::put('/{id}', [CustomerController::class, 'update']);
            Route::patch('/{id}/status', [CustomerController::class, 'updateStatus'])->middleware('role:super_admin,branch_admin,team_leader');
        });

        // Leads & Pipeline
        Route::prefix('leads')->group(function () {
            Route::get('/', [LeadController::class, 'index']);
            Route::post('/', [LeadController::class, 'store']);
            Route::post('/bulk-assign', [LeadController::class, 'bulkAssign'])->middleware('role:super_admin,branch_admin,team_leader');
            Route::get('/{id}', [LeadController::class, 'show']);
            Route::put('/{id}', [LeadController::class, 'update']);
            Route::delete('/{id}', [LeadController::class, 'destroy'])->middleware('role:super_admin,branch_admin');
            Route::post('/{id}/assign', [LeadController::class, 'assign'])->middleware('role:super_admin,branch_admin,team_leader');
            Route::post('/{id}/transfer', [LeadController::class, 'transfer'])->middleware('role:super_admin,branch_admin,team_leader');
            Route::post('/{id}/activities', [LeadController::class, 'addActivity']);
        });

        // -------------------------------------------------------------
        // PART 4: CLOUD TELEPHONY & CALL MANAGEMENT APIS
        // -------------------------------------------------------------
        Route::prefix('telephony')->group(function () {
            Route::get('/settings', [TelephonySettingController::class, 'show']);
            Route::put('/settings', [TelephonySettingController::class, 'update'])->middleware('role:super_admin');
        });

        Route::prefix('calls')->group(function () {
            Route::get('/', [CallController::class, 'index']);
            Route::post('/outbound', [CallController::class, 'initiateOutbound']);
            Route::get('/{id}', [CallController::class, 'show']);
            Route::patch('/{id}/notes', [CallController::class, 'updateNotes']);
            Route::post('/{id}/hangup', [CallController::class, 'hangup']);
            Route::post('/{id}/recording/sync', [CallController::class, 'syncRecording']);
            Route::get('/{id}/recording/stream', [CallController::class, 'streamRecording'])->name('calls.recording.stream');
        });

        // -------------------------------------------------------------
        // PART 6: FOLLOW-UP, TASKS & NOTIFICATION AUTOMATION APIS
        // -------------------------------------------------------------
        Route::prefix('tasks')->group(function () {
            Route::get('/', [TaskController::class, 'index']);
            Route::post('/', [TaskController::class, 'store']);
            Route::post('/process-reminders', [TaskController::class, 'processReminders'])->middleware('role:super_admin,branch_admin,team_leader');
            Route::patch('/{id}/status', [TaskController::class, 'updateStatus']);
        });

        Route::prefix('notifications')->group(function () {
            Route::get('/', [NotificationController::class, 'index']);
            Route::post('/read-all', [NotificationController::class, 'markAllAsRead']);
            Route::patch('/{id}/read', [NotificationController::class, 'markAsRead']);
        });

        // -------------------------------------------------------------
        // PART 7: REPORTS, ANALYTICS & PERFORMANCE MANAGEMENT APIS
        // -------------------------------------------------------------
        Route::prefix('analytics')->group(function () {
            Route::get('/overview', [AnalyticsController::class, 'overview']);
            Route::get('/employees', [AnalyticsController::class, 'employees']);
            Route::get('/teams', [AnalyticsController::class, 'teams']);
            Route::get('/branches', [AnalyticsController::class, 'branches']);
            Route::get('/leads', [AnalyticsController::class, 'leads']);
            Route::get('/calls', [AnalyticsController::class, 'calls']);
            Route::get('/follow-ups', [AnalyticsController::class, 'followUps']);
            Route::post('/targets', [AnalyticsController::class, 'storeTarget']);
            Route::get('/exports/{reportType}', [AnalyticsController::class, 'export']);
        });

        // -------------------------------------------------------------
        // PART 8: CALL QUALITY ASSURANCE & AGENT COACHING APIS
        // -------------------------------------------------------------
        Route::prefix('quality')->group(function () {
            Route::get('/overview', [QualityController::class, 'overview']);
            Route::get('/reviews', [QualityController::class, 'reviews']);
            Route::get('/evaluations', [QualityController::class, 'indexEvaluations']);
            Route::post('/evaluations', [QualityController::class, 'storeEvaluation']);
            Route::get('/evaluations/{id}', [QualityController::class, 'showEvaluation']);
            Route::get('/my-evaluations', [QualityController::class, 'myEvaluations']);
            Route::get('/scorecards', [QualityController::class, 'indexScorecards']);
            Route::post('/scorecards', [QualityController::class, 'storeScorecard']);
            Route::patch('/scorecards/{id}', [QualityController::class, 'updateScorecard']);
            Route::post('/evaluations/{id}/disputes', [QualityController::class, 'storeDispute']);
            Route::get('/disputes', [QualityController::class, 'indexDisputes']);
            Route::patch('/disputes/{id}', [QualityController::class, 'resolveDispute']);
        });

        Route::prefix('coaching')->group(function () {
            Route::get('/', [CoachingController::class, 'index']);
            Route::post('/', [CoachingController::class, 'store']);
            Route::patch('/{id}', [CoachingController::class, 'update']);
        });
    });
});
