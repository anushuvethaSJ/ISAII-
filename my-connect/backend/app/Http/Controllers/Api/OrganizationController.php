<?php

namespace App\Http\Controllers\Api;

use App\Models\Organization;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

class OrganizationController extends BaseApiController
{
    public function __construct(
        protected AuditService $auditService
    ) {}

    /**
     * List all organizations with search, status filter, pagination, and counts.
     * GET /api/v1/organizations
     */
    public function index(Request $request): JsonResponse
    {
        $query = Organization::query()
            ->withCount(['branches', 'employees']);

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('organization_name', 'like', "%{$search}%")
                    ->orWhere('organization_code', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%");
            });
        }

        if ($status = $request->query('status')) {
            if (in_array($status, ['active', 'inactive'], true)) {
                $query->where('status', $status);
            }
        }

        $perPage = min(100, max(1, (int) $request->query('per_page', 15)));
        $organizations = $query->orderByDesc('id')->paginate($perPage);

        return $this->sendResponse($organizations, 'Organizations retrieved successfully.');
    }

    /**
     * Create a new organization.
     * POST /api/v1/organizations
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'organization_name' => ['required', 'string', 'max:150'],
            'organization_code' => ['required', 'string', 'max:50', 'unique:organizations,organization_code'],
            'email' => ['nullable', 'email:rfc', 'max:191'],
            'phone' => ['nullable', 'string', 'max:25'],
            'address' => ['nullable', 'string', 'max:1000'],
            'logo' => ['nullable', 'string', 'max:500'],
            'status' => ['nullable', Rule::in(['active', 'inactive'])],
        ]);

        $validated['organization_code'] = strtoupper(trim($validated['organization_code']));
        $validated['status'] = $validated['status'] ?? 'active';

        $organization = Organization::create($validated);
        $organization->loadCount(['branches', 'employees']);

        $this->auditService->log($request->user(), 'organization_created', $request, [
            'organization_id' => $organization->id,
            'organization_code' => $organization->organization_code,
        ]);

        return $this->sendResponse($organization, 'Organization created successfully.', Response::HTTP_CREATED);
    }

    /**
     * Show organization details with branches and counts.
     * GET /api/v1/organizations/{id}
     */
    public function show(int $id): JsonResponse
    {
        $organization = Organization::withCount(['branches', 'employees'])
            ->with(['branches' => fn ($q) => $q->withCount('employees')->orderBy('name')])
            ->find($id);

        if (!$organization) {
            return $this->sendError('Organization not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        return $this->sendResponse($organization, 'Organization details retrieved successfully.');
    }

    /**
     * Update organization details.
     * PUT /api/v1/organizations/{id}
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $organization = Organization::find($id);
        if (!$organization) {
            return $this->sendError('Organization not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        $validated = $request->validate([
            'organization_name' => ['sometimes', 'required', 'string', 'max:150'],
            'organization_code' => [
                'sometimes',
                'required',
                'string',
                'max:50',
                Rule::unique('organizations', 'organization_code')->ignore($organization->id),
            ],
            'email' => ['nullable', 'email:rfc', 'max:191'],
            'phone' => ['nullable', 'string', 'max:25'],
            'address' => ['nullable', 'string', 'max:1000'],
            'logo' => ['nullable', 'string', 'max:500'],
        ]);

        if (isset($validated['organization_code'])) {
            $validated['organization_code'] = strtoupper(trim($validated['organization_code']));
        }

        $organization->update($validated);
        $organization->loadCount(['branches', 'employees']);

        $this->auditService->log($request->user(), 'organization_updated', $request, [
            'organization_id' => $organization->id,
            'organization_code' => $organization->organization_code,
        ]);

        return $this->sendResponse($organization, 'Organization updated successfully.');
    }

    /**
     * Activate or deactivate an organization without deleting historical records.
     * PATCH /api/v1/organizations/{id}/status
     */
    public function updateStatus(Request $request, int $id): JsonResponse
    {
        $organization = Organization::find($id);
        if (!$organization) {
            return $this->sendError('Organization not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        $validated = $request->validate([
            'status' => ['required', Rule::in(['active', 'inactive'])],
        ]);

        $organization->update(['status' => $validated['status']]);
        $organization->loadCount(['branches', 'employees']);

        $this->auditService->log($request->user(), 'organization_status_changed', $request, [
            'organization_id' => $organization->id,
            'status' => $validated['status'],
        ]);

        return $this->sendResponse(
            $organization,
            "Organization status updated to {$validated['status']}."
        );
    }
}
