<?php

namespace App\Http\Controllers\Api;

use App\Enums\UserRole;
use App\Enums\UserStatus;
use App\Models\Branch;
use App\Models\Organization;
use App\Models\User;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

class EmployeeController extends BaseApiController
{
    public function __construct(
        protected AuditService $auditService
    ) {}

    /**
     * List employees with search and filtering, strictly scoped by RBAC.
     * GET /api/v1/employees
     */
    public function index(Request $request): JsonResponse
    {
        $actor = $request->user();

        $query = User::query()
            ->with([
                'organization:id,organization_name,organization_code,status',
                'branch:id,name,code,city,status',
            ]);

        if ($actor->isSuperAdmin()) {
            if ($orgId = $request->query('organization_id')) {
                $query->where('organization_id', (int) $orgId);
            }
            if ($branchId = $request->query('branch_id')) {
                $query->where('branch_id', (int) $branchId);
            }
        } elseif ($actor->isBranchAdmin() || $actor->isTeamLeader()) {
            if (!$actor->branch_id) {
                return $this->sendError('No branch assigned to your account.', [], Response::HTTP_FORBIDDEN, 'BRANCH_ISOLATION');
            }
            // Enforce server-side isolation regardless of query params
            $query->where('branch_id', $actor->branch_id);
            if ($actor->organization_id) {
                $query->where('organization_id', $actor->organization_id);
            }
            $query->where('role', '!=', UserRole::SUPER_ADMIN->value);
        } else {
            return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('employee_code', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%");
            });
        }

        if ($role = $request->query('role')) {
            $query->where('role', $role);
        }

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        $perPage = min(100, max(1, (int) $request->query('per_page', 15)));
        $employees = $query->orderByDesc('id')->paginate($perPage);

        return $this->sendResponse($employees, 'Employees retrieved successfully.');
    }

    /**
     * Create an employee + associated login account in a database transaction.
     * POST /api/v1/employees
     */
    public function store(Request $request): JsonResponse
    {
        $actor = $request->user();

        if (!$actor->isSuperAdmin() && !$actor->isBranchAdmin()) {
            return $this->sendError('Access Denied: Insufficient privileges to create employees.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
        }

        // Prevent Super Admin privilege escalation via employee creation
        $allowedRoles = $actor->isSuperAdmin()
            ? [UserRole::BRANCH_ADMIN->value, UserRole::TEAM_LEADER->value, UserRole::EMPLOYEE->value]
            : [UserRole::TEAM_LEADER->value, UserRole::EMPLOYEE->value];

        $validated = $request->validate([
            'employee_code' => ['required', 'string', 'max:50', 'unique:users,employee_code'],
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'string', 'email:rfc', 'max:191', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:25'],
            'organization_id' => $actor->isSuperAdmin() ? ['required', 'integer', 'exists:organizations,id'] : ['nullable', 'integer'],
            'branch_id' => $actor->isSuperAdmin() ? ['required', 'integer', 'exists:branches,id'] : ['nullable', 'integer'],
            'designation' => ['nullable', 'string', 'max:100'],
            'joining_date' => ['nullable', 'date'],
            'role' => ['required', 'string'],
            'status' => ['nullable', Rule::in(['active', 'inactive'])],
            'temporary_password' => ['nullable', 'string', 'min:8'],
        ]);

        // Explicit privilege escalation check
        if ($validated['role'] === UserRole::SUPER_ADMIN->value || !in_array($validated['role'], $allowedRoles, true)) {
            return $this->sendError(
                'Privilege Escalation Blocked: You are not authorized to assign this role.',
                ['role' => ['Invalid or unauthorized role assignment.']],
                Response::HTTP_FORBIDDEN,
                'PRIVILEGE_ESCALATION_BLOCKED'
            );
        }

        // Server-side enforcement of organization & branch for Branch Admin
        $organizationId = $actor->isSuperAdmin() ? (int) $validated['organization_id'] : (int) $actor->organization_id;
        $branchId = $actor->isSuperAdmin() ? (int) $validated['branch_id'] : (int) $actor->branch_id;

        $organization = Organization::find($organizationId);
        if (!$organization || !$organization->isActive()) {
            return $this->sendError(
                'Cannot assign employee to an inactive or missing organization.',
                [],
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'ORGANIZATION_INACTIVE'
            );
        }

        $branch = Branch::find($branchId);
        if (!$branch || (int) $branch->organization_id !== $organizationId) {
            return $this->sendError(
                'Selected branch does not belong to the selected organization.',
                ['branch_id' => ['Branch must belong to the selected organization.']],
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'BRANCH_ORG_MISMATCH'
            );
        }

        if (!$branch->isActive()) {
            return $this->sendError(
                'Deactivated branches cannot accept new employee assignments.',
                ['branch_id' => ['Cannot assign employees to a deactivated branch.']],
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'BRANCH_INACTIVE'
            );
        }

        $plainTempPassword = $validated['temporary_password'] ?? ('Mc@' . Str::random(8) . '1!');

        $employee = DB::transaction(function () use ($validated, $organizationId, $branchId, $plainTempPassword) {
            return User::create([
                'organization_id' => $organizationId,
                'branch_id' => $branchId,
                'employee_code' => strtoupper(trim($validated['employee_code'])),
                'name' => trim($validated['name']),
                'email' => strtolower(trim($validated['email'])),
                'phone' => $validated['phone'] ?? null,
                'designation' => $validated['designation'] ?? null,
                'joining_date' => $validated['joining_date'] ?? now()->toDateString(),
                'role' => $validated['role'],
                'status' => $validated['status'] ?? UserStatus::ACTIVE->value,
                'password' => Hash::make($plainTempPassword),
                'must_change_password' => true,
                'email_verified_at' => now(),
            ]);
        });

        $employee->load([
            'organization:id,organization_name,organization_code,status',
            'branch:id,name,code,city,status',
        ]);

        $this->auditService->log($actor, 'employee_created', $request, [
            'target_user_id' => $employee->id,
            'employee_code' => $employee->employee_code,
            'organization_id' => $organizationId,
            'branch_id' => $branchId,
            'role' => $employee->role->value,
        ]);

        return $this->sendResponse([
            'employee' => $employee,
            'temporary_password' => $plainTempPassword,
            'must_change_password' => true,
        ], 'Employee account created successfully.', Response::HTTP_CREATED);
    }

    /**
     * Show employee profile with strict isolation.
     * GET /api/v1/employees/{id}
     */
    public function show(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        $employee = User::with([
            'organization:id,organization_name,organization_code,status',
            'branch:id,name,code,city,status',
        ])->find($id);

        if (!$employee) {
            return $this->sendError('Employee not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$this->canViewEmployee($actor, $employee)) {
            return $this->sendError('Access Denied: Cross-branch or unauthorized employee access.', [], Response::HTTP_FORBIDDEN, 'ACCESS_DENIED');
        }

        return $this->sendResponse($employee, 'Employee profile retrieved successfully.');
    }

    /**
     * Update employee details with role & branch isolation.
     * PUT /api/v1/employees/{id}
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        $employee = User::find($id);

        if (!$employee) {
            return $this->sendError('Employee not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$actor->isSuperAdmin() && !$actor->isBranchAdmin()) {
            return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
        }

        if (!$actor->isSuperAdmin()) {
            if ((int) $employee->branch_id !== (int) $actor->branch_id || $employee->isSuperAdmin()) {
                return $this->sendError('Access Denied: You can only manage employees in your branch.', [], Response::HTTP_FORBIDDEN, 'BRANCH_ISOLATION');
            }
        }

        $allowedRoles = $actor->isSuperAdmin()
            ? [UserRole::BRANCH_ADMIN->value, UserRole::TEAM_LEADER->value, UserRole::EMPLOYEE->value]
            : [UserRole::TEAM_LEADER->value, UserRole::EMPLOYEE->value];

        $validated = $request->validate([
            'employee_code' => ['sometimes', 'required', 'string', 'max:50', Rule::unique('users', 'employee_code')->ignore($employee->id)],
            'name' => ['sometimes', 'required', 'string', 'max:150'],
            'email' => ['sometimes', 'required', 'string', 'email:rfc', 'max:191', Rule::unique('users', 'email')->ignore($employee->id)],
            'phone' => ['nullable', 'string', 'max:25'],
            'organization_id' => $actor->isSuperAdmin() ? ['sometimes', 'required', 'integer', 'exists:organizations,id'] : ['nullable', 'integer'],
            'branch_id' => $actor->isSuperAdmin() ? ['sometimes', 'required', 'integer', 'exists:branches,id'] : ['nullable', 'integer'],
            'designation' => ['nullable', 'string', 'max:100'],
            'joining_date' => ['nullable', 'date'],
            'role' => ['sometimes', 'required', 'string'],
        ]);

        if (isset($validated['role'])) {
            if ($employee->isSuperAdmin() && $validated['role'] !== UserRole::SUPER_ADMIN->value) {
                return $this->sendError('Cannot demote a Super Admin here.', [], Response::HTTP_FORBIDDEN, 'PRIVILEGE_ESCALATION_BLOCKED');
            }
            if (!$employee->isSuperAdmin() && !in_array($validated['role'], $allowedRoles, true)) {
                return $this->sendError('Unauthorized role assignment.', [], Response::HTTP_FORBIDDEN, 'PRIVILEGE_ESCALATION_BLOCKED');
            }
        }

        if ($actor->isSuperAdmin()) {
            $targetOrgId = (int) ($validated['organization_id'] ?? $employee->organization_id);
            $targetBranchId = (int) ($validated['branch_id'] ?? $employee->branch_id);

            if ($targetBranchId) {
                $branch = Branch::find($targetBranchId);
                if (!$branch || (int) $branch->organization_id !== $targetOrgId) {
                    return $this->sendError('Branch does not belong to the selected organization.', [], Response::HTTP_UNPROCESSABLE_ENTITY, 'BRANCH_ORG_MISMATCH');
                }
                if ($targetBranchId !== (int) $employee->branch_id && !$branch->isActive()) {
                    return $this->sendError('Cannot transfer employee to a deactivated branch.', [], Response::HTTP_UNPROCESSABLE_ENTITY, 'BRANCH_INACTIVE');
                }
            }
        } else {
            // Prevent Branch Admin from moving employee to another org/branch
            unset($validated['organization_id'], $validated['branch_id']);
        }

        if (isset($validated['employee_code'])) {
            $validated['employee_code'] = strtoupper(trim($validated['employee_code']));
        }

        $employee->update($validated);
        $employee->load([
            'organization:id,organization_name,organization_code,status',
            'branch:id,name,code,city,status',
        ]);

        $this->auditService->log($actor, 'employee_updated', $request, [
            'target_user_id' => $employee->id,
            'employee_code' => $employee->employee_code,
        ]);

        return $this->sendResponse($employee, 'Employee updated successfully.');
    }

    /**
     * Activate or deactivate an employee account (and revoke tokens on deactivation).
     * PATCH /api/v1/employees/{id}/status
     */
    public function updateStatus(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        $employee = User::find($id);

        if (!$employee) {
            return $this->sendError('Employee not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$actor->isSuperAdmin() && !$actor->isBranchAdmin()) {
            return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
        }

        if (!$actor->isSuperAdmin()) {
            if ((int) $employee->branch_id !== (int) $actor->branch_id || $employee->isSuperAdmin()) {
                return $this->sendError('Access Denied: Cross-branch modification blocked.', [], Response::HTTP_FORBIDDEN, 'BRANCH_ISOLATION');
            }
        }

        if ($actor->id === $employee->id) {
            return $this->sendError('You cannot deactivate your own active account.', [], Response::HTTP_UNPROCESSABLE_ENTITY, 'SELF_DEACTIVATION_BLOCKED');
        }

        $validated = $request->validate([
            'status' => ['required', Rule::in(['active', 'inactive', 'suspended'])],
        ]);

        $employee->update(['status' => $validated['status']]);

        if ($validated['status'] !== 'active') {
            $employee->tokens()->delete();
        }

        $employee->load([
            'organization:id,organization_name,organization_code,status',
            'branch:id,name,code,city,status',
        ]);

        $this->auditService->log($actor, 'employee_status_changed', $request, [
            'target_user_id' => $employee->id,
            'status' => $validated['status'],
        ]);

        return $this->sendResponse($employee, "Employee status updated to {$validated['status']}.");
    }

    protected function canViewEmployee(User $actor, User $target): bool
    {
        if ($actor->isSuperAdmin()) {
            return true;
        }
        if ($actor->id === $target->id) {
            return true;
        }
        if ($actor->isBranchAdmin() || $actor->isTeamLeader()) {
            return $actor->branch_id !== null
                && (int) $actor->branch_id === (int) $target->branch_id
                && !$target->isSuperAdmin();
        }
        return false;
    }
}
