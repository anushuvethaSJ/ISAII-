<?php

namespace App\Http\Controllers\Api;

use App\Models\Branch;
use App\Models\Customer;
use App\Models\Organization;
use App\Models\User;
use App\Services\AuditService;
use App\Services\CrmDuplicateService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

class CustomerController extends BaseApiController
{
    public function __construct(
        protected CrmDuplicateService $duplicateService,
        protected AuditService $auditService
    ) {}

    /**
     * List customers scoped by organization and branch RBAC.
     * GET /api/v1/customers
     */
    public function index(Request $request): JsonResponse
    {
        $actor = $request->user();

        $query = Customer::query()
            ->with(['organization:id,organization_name,organization_code', 'branch:id,name,code,city'])
            ->withCount('leads');

        if ($actor->isSuperAdmin()) {
            if ($orgId = $request->query('organization_id')) {
                $query->where('organization_id', (int) $orgId);
            }
            if ($branchId = $request->query('branch_id')) {
                $query->where('branch_id', (int) $branchId);
            }
        } else {
            if (!$actor->branch_id || !$actor->organization_id) {
                return $this->sendError('Organization or branch not assigned.', [], Response::HTTP_FORBIDDEN, 'SCOPE_REQUIRED');
            }
            $query->where('organization_id', $actor->organization_id)
                ->where('branch_id', $actor->branch_id);

            // Employees only see customers of leads assigned to them or created by them
            if ($actor->isEmployee()) {
                $query->where(function ($q) use ($actor) {
                    $q->where('created_by', $actor->id)
                        ->orWhereHas('leads', fn ($lq) => $lq->where('assigned_to', $actor->id));
                });
            }
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('customer_code', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%")
                    ->orWhere('alternate_phone', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('city', 'like', "%{$search}%");
            });
        }

        if ($status = $request->query('status')) {
            if (in_array($status, ['active', 'inactive'], true)) {
                $query->where('status', $status);
            }
        }

        $perPage = min(100, max(1, (int) $request->query('per_page', 15)));
        return $this->sendResponse($query->orderByDesc('id')->paginate($perPage), 'Customers retrieved successfully.');
    }

    /**
     * Check potential duplicate customers within organization.
     * POST /api/v1/customers/check-duplicates
     */
    public function checkDuplicates(Request $request): JsonResponse
    {
        $actor = $request->user();
        $validated = $request->validate([
            'organization_id' => $actor->isSuperAdmin() ? ['required', 'integer', 'exists:organizations,id'] : ['nullable', 'integer'],
            'phone' => ['nullable', 'string', 'max:25'],
            'alternate_phone' => ['nullable', 'string', 'max:25'],
            'email' => ['nullable', 'email:rfc', 'max:191'],
            'ignore_customer_id' => ['nullable', 'integer'],
        ]);

        $orgId = $actor->isSuperAdmin() ? (int) $validated['organization_id'] : (int) $actor->organization_id;

        $duplicates = $this->duplicateService->findDuplicateCustomers(
            $orgId,
            $validated['phone'] ?? null,
            $validated['alternate_phone'] ?? null,
            $validated['email'] ?? null,
            $validated['ignore_customer_id'] ?? null
        );

        return $this->sendResponse([
            'has_duplicates' => $duplicates->isNotEmpty(),
            'duplicates' => $duplicates,
        ], 'Duplicate check completed.');
    }

    /**
     * Create a new customer with duplicate detection.
     * POST /api/v1/customers
     */
    public function store(Request $request): JsonResponse
    {
        $actor = $request->user();

        $validated = $request->validate([
            'organization_id' => $actor->isSuperAdmin() ? ['required', 'integer', 'exists:organizations,id'] : ['nullable', 'integer'],
            'branch_id' => $actor->isSuperAdmin() ? ['required', 'integer', 'exists:branches,id'] : ['nullable', 'integer'],
            'name' => ['required', 'string', 'max:150'],
            'phone' => ['required', 'string', 'min:7', 'max:25'],
            'alternate_phone' => ['nullable', 'string', 'min:7', 'max:25'],
            'email' => ['nullable', 'email:rfc', 'max:191'],
            'address' => ['nullable', 'string', 'max:1000'],
            'city' => ['nullable', 'string', 'max:100'],
            'state' => ['nullable', 'string', 'max:100'],
            'pincode' => ['nullable', 'string', 'max:20'],
            'force_create' => ['nullable', 'boolean'],
        ]);

        $orgId = $actor->isSuperAdmin() ? (int) $validated['organization_id'] : (int) $actor->organization_id;
        $branchId = $actor->isSuperAdmin() ? (int) $validated['branch_id'] : (int) $actor->branch_id;

        $org = Organization::find($orgId);
        $branch = Branch::find($branchId);

        if (!$org || !$org->isActive()) {
            return $this->sendError('Organization is inactive or not found.', [], Response::HTTP_UNPROCESSABLE_ENTITY, 'ORGANIZATION_INACTIVE');
        }
        if (!$branch || (int) $branch->organization_id !== $orgId || !$branch->isActive()) {
            return $this->sendError('Branch is invalid, inactive, or does not belong to the organization.', [], Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_BRANCH');
        }

        // Organization-level duplicate detection
        $duplicates = $this->duplicateService->findDuplicateCustomers(
            $orgId,
            $validated['phone'],
            $validated['alternate_phone'] ?? null,
            $validated['email'] ?? null
        );

        if ($duplicates->isNotEmpty() && empty($validated['force_create'])) {
            return response()->json([
                'success' => false,
                'message' => 'Potential duplicate customer(s) found in this organization. Please review before proceeding.',
                'code' => 'DUPLICATE_CUSTOMER',
                'data' => [
                    'duplicates' => $duplicates,
                ],
            ], Response::HTTP_CONFLICT);
        }

        $customer = Customer::create([
            'customer_code' => 'CUST-' . strtoupper(Str::random(6)),
            'organization_id' => $orgId,
            'branch_id' => $branchId,
            'created_by' => $actor->id,
            'name' => trim($validated['name']),
            'phone' => trim($validated['phone']),
            'alternate_phone' => !empty($validated['alternate_phone']) ? trim($validated['alternate_phone']) : null,
            'email' => !empty($validated['email']) ? strtolower(trim($validated['email'])) : null,
            'address' => $validated['address'] ?? null,
            'city' => $validated['city'] ?? null,
            'state' => $validated['state'] ?? null,
            'pincode' => $validated['pincode'] ?? null,
            'status' => 'active',
        ]);

        $customer->load(['organization:id,organization_name,organization_code', 'branch:id,name,code,city']);
        $customer->loadCount('leads');

        $this->auditService->log($actor, 'customer_created', $request, [
            'customer_id' => $customer->id,
            'customer_code' => $customer->customer_code,
        ]);

        return $this->sendResponse($customer, 'Customer created successfully.', Response::HTTP_CREATED);
    }

    /**
     * View customer profile with associated leads and interaction history.
     * GET /api/v1/customers/{id}
     */
    public function show(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        $customer = Customer::with([
            'organization:id,organization_name,organization_code',
            'branch:id,name,code,city',
            'creator:id,name,email',
            'leads' => fn ($q) => $q->with('assignee:id,name,email,employee_code')->orderByDesc('id'),
            'activities' => fn ($q) => $q->with('performer:id,name,email,role')->limit(30),
        ])->withCount('leads')->find($id);

        if (!$customer) {
            return $this->sendError('Customer not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$this->canAccessCustomer($actor, $customer)) {
            return $this->sendError('Access Denied: Cross-organization or unauthorized customer access.', [], Response::HTTP_FORBIDDEN, 'ACCESS_DENIED');
        }

        return $this->sendResponse($customer, 'Customer profile retrieved successfully.');
    }

    /**
     * Edit customer details.
     * PUT /api/v1/customers/{id}
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        $customer = Customer::find($id);

        if (!$customer) {
            return $this->sendError('Customer not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$this->canAccessCustomer($actor, $customer)) {
            return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'ACCESS_DENIED');
        }

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:150'],
            'phone' => ['sometimes', 'required', 'string', 'min:7', 'max:25'],
            'alternate_phone' => ['nullable', 'string', 'min:7', 'max:25'],
            'email' => ['nullable', 'email:rfc', 'max:191'],
            'address' => ['nullable', 'string', 'max:1000'],
            'city' => ['nullable', 'string', 'max:100'],
            'state' => ['nullable', 'string', 'max:100'],
            'pincode' => ['nullable', 'string', 'max:20'],
        ]);

        if (isset($validated['email'])) {
            $validated['email'] = strtolower(trim($validated['email']));
        }

        $customer->update($validated);
        $customer->load(['organization:id,organization_name,organization_code', 'branch:id,name,code,city']);
        $customer->loadCount('leads');

        $this->auditService->log($actor, 'customer_updated', $request, [
            'customer_id' => $customer->id,
        ]);

        return $this->sendResponse($customer, 'Customer updated successfully.');
    }

    /**
     * Activate or deactivate a customer record.
     * PATCH /api/v1/customers/{id}/status
     */
    public function updateStatus(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        if ($actor->isEmployee()) {
            return $this->sendError('Employees cannot deactivate customer records.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
        }

        $customer = Customer::find($id);
        if (!$customer) {
            return $this->sendError('Customer not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$this->canAccessCustomer($actor, $customer)) {
            return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'ACCESS_DENIED');
        }

        $validated = $request->validate([
            'status' => ['required', Rule::in(['active', 'inactive'])],
        ]);

        $customer->update(['status' => $validated['status']]);

        $this->auditService->log($actor, 'customer_status_changed', $request, [
            'customer_id' => $customer->id,
            'status' => $validated['status'],
        ]);

        return $this->sendResponse($customer, "Customer status updated to {$validated['status']}.");
    }

    protected function canAccessCustomer(User $actor, Customer $customer): bool
    {
        if ($actor->isSuperAdmin()) {
            return true;
        }
        if ((int) $actor->organization_id !== (int) $customer->organization_id || (int) $actor->branch_id !== (int) $customer->branch_id) {
            return false;
        }
        if ($actor->isEmployee()) {
            return (int) $customer->created_by === $actor->id
                || $customer->leads()->where('assigned_to', $actor->id)->exists();
        }
        return true;
    }
}
