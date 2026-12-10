<?php

namespace App\Http\Controllers\Api;

use App\Models\Branch;
use App\Models\Organization;
use App\Models\User;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

class BranchController extends BaseApiController
{
    public function __construct(
        protected AuditService $auditService
    ) {}

    /**
     * List branches with search, organization & status filtering, and employee counts.
     * GET /api/v1/branches
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = Branch::query()
            ->with(['organization:id,organization_name,organization_code,status', 'manager:id,name,email,employee_code'])
            ->withCount('employees');

        // Strict RBAC isolation
        if (!$user->isSuperAdmin()) {
            if (!$user->branch_id) {
                return $this->sendError('No branch assigned to your account.', [], Response::HTTP_FORBIDDEN, 'BRANCH_ISOLATION');
            }
            $query->where('id', $user->branch_id);
        } else {
            if ($orgId = $request->query('organization_id')) {
                $query->where('organization_id', (int) $orgId);
            }
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('code', 'like', "%{$search}%")
                    ->orWhere('city', 'like', "%{$search}%");
            });
        }

        if ($status = $request->query('status')) {
            if (in_array($status, ['active', 'inactive'], true)) {
                $query->where('status', $status);
            }
        }

        $perPage = min(100, max(1, (int) $request->query('per_page', 15)));
        $branches = $query->orderByDesc('id')->paginate($perPage);

        return $this->sendResponse($branches, 'Branches retrieved successfully.');
    }

    /**
     * Create a new branch under an organization (Super Admin only).
     * POST /api/v1/branches
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'organization_id' => ['required', 'integer', 'exists:organizations,id'],
            'name' => ['required', 'string', 'max:150'],
            'code' => [
                'required',
                'string',
                'max:50',
                Rule::unique('branches', 'code')->where(fn ($q) => $q->where('organization_id', $request->input('organization_id'))),
            ],
            'city' => ['required', 'string', 'max:100'],
            'state' => ['nullable', 'string', 'max:100'],
            'pincode' => ['nullable', 'string', 'max:20'],
            'address' => ['nullable', 'string', 'max:1000'],
            'contact_phone' => ['nullable', 'string', 'max:25'],
            'contact_email' => ['nullable', 'email:rfc', 'max:150'],
            'branch_manager_id' => ['nullable', 'integer', 'exists:users,id'],
            'status' => ['nullable', Rule::in(['active', 'inactive'])],
        ]);

        $organization = Organization::find($validated['organization_id']);
        if (!$organization || !$organization->isActive()) {
            return $this->sendError(
                'Cannot create a branch under an inactive organization.',
                [],
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'ORGANIZATION_INACTIVE'
            );
        }

        // Validate branch manager belongs to the same organization if provided
        if (!empty($validated['branch_manager_id'])) {
            $manager = User::find($validated['branch_manager_id']);
            if (!$manager || (int) $manager->organization_id !== (int) $validated['organization_id']) {
                return $this->sendError(
                    'Branch manager must belong to the same organization.',
                    ['branch_manager_id' => ['Branch manager must belong to the selected organization.']],
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'INVALID_BRANCH_MANAGER'
                );
            }
        }

        $validated['code'] = strtoupper(trim($validated['code']));
        $validated['status'] = $validated['status'] ?? 'active';

        $branch = Branch::create($validated);
        $branch->load(['organization:id,organization_name,organization_code,status', 'manager:id,name,email,employee_code']);
        $branch->loadCount('employees');

        $this->auditService->log($request->user(), 'branch_created', $request, [
            'branch_id' => $branch->id,
            'organization_id' => $branch->organization_id,
            'code' => $branch->code,
        ]);

        return $this->sendResponse($branch, 'Branch created successfully.', Response::HTTP_CREATED);
    }

    /**
     * Show branch details with strict branch/organization isolation.
     * GET /api/v1/branches/{id}
     */
    public function show(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $branch = Branch::with(['organization:id,organization_name,organization_code,status', 'manager:id,name,email,employee_code'])
            ->withCount('employees')
            ->find($id);

        if (!$branch) {
            return $this->sendError('Branch not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$user->canAccessBranch($branch->id)) {
            return $this->sendError('Access Denied: You cannot view another branch.', [], Response::HTTP_FORBIDDEN, 'BRANCH_ISOLATION');
        }

        return $this->sendResponse($branch, 'Branch details retrieved successfully.');
    }

    /**
     * Update branch details.
     * PUT /api/v1/branches/{id}
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $branch = Branch::find($id);

        if (!$branch) {
            return $this->sendError('Branch not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$user->isSuperAdmin() && !$user->canAccessBranch($branch->id)) {
            return $this->sendError('Access Denied: You cannot modify another branch.', [], Response::HTTP_FORBIDDEN, 'BRANCH_ISOLATION');
        }

        $targetOrgId = $user->isSuperAdmin()
            ? (int) ($request->input('organization_id') ?? $branch->organization_id)
            : (int) $branch->organization_id;

        $rules = [
            'name' => ['sometimes', 'required', 'string', 'max:150'],
            'code' => [
                'sometimes',
                'required',
                'string',
                'max:50',
                Rule::unique('branches', 'code')
                    ->where(fn ($q) => $q->where('organization_id', $targetOrgId))
                    ->ignore($branch->id),
            ],
            'city' => ['sometimes', 'required', 'string', 'max:100'],
            'state' => ['nullable', 'string', 'max:100'],
            'pincode' => ['nullable', 'string', 'max:20'],
            'address' => ['nullable', 'string', 'max:1000'],
            'contact_phone' => ['nullable', 'string', 'max:25'],
            'contact_email' => ['nullable', 'email:rfc', 'max:150'],
            'branch_manager_id' => ['nullable', 'integer', 'exists:users,id'],
        ];

        if ($user->isSuperAdmin()) {
            $rules['organization_id'] = ['sometimes', 'required', 'integer', 'exists:organizations,id'];
        }

        $validated = $request->validate($rules);

        if (isset($validated['code'])) {
            $validated['code'] = strtoupper(trim($validated['code']));
        }

        // Ensure branch manager belongs to the same organization & branch
        if (array_key_exists('branch_manager_id', $validated) && $validated['branch_manager_id'] !== null) {
            $manager = User::find($validated['branch_manager_id']);
            if (
                !$manager ||
                (int) $manager->organization_id !== $targetOrgId ||
                ($manager->branch_id !== null && (int) $manager->branch_id !== $branch->id)
            ) {
                return $this->sendError(
                    'Branch manager must belong to the same organization and branch.',
                    ['branch_manager_id' => ['Branch manager must belong to this organization and branch.']],
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'INVALID_BRANCH_MANAGER'
                );
            }
        }

        $branch->update($validated);
        $branch->load(['organization:id,organization_name,organization_code,status', 'manager:id,name,email,employee_code']);
        $branch->loadCount('employees');

        $this->auditService->log($user, 'branch_updated', $request, [
            'branch_id' => $branch->id,
            'organization_id' => $branch->organization_id,
        ]);

        return $this->sendResponse($branch, 'Branch updated successfully.');
    }

    /**
     * Activate or deactivate a branch (Super Admin only).
     * PATCH /api/v1/branches/{id}/status
     */
    public function updateStatus(Request $request, int $id): JsonResponse
    {
        $branch = Branch::find($id);
        if (!$branch) {
            return $this->sendError('Branch not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        $validated = $request->validate([
            'status' => ['required', Rule::in(['active', 'inactive'])],
        ]);

        $branch->update(['status' => $validated['status']]);
        $branch->load(['organization:id,organization_name,organization_code,status', 'manager:id,name,email,employee_code']);
        $branch->loadCount('employees');

        $this->auditService->log($request->user(), 'branch_status_changed', $request, [
            'branch_id' => $branch->id,
            'status' => $validated['status'],
        ]);

        return $this->sendResponse($branch, "Branch status updated to {$validated['status']}.");
    }
}
