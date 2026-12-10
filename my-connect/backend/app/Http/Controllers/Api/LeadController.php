<?php

namespace App\Http\Controllers\Api;

use App\Enums\LeadStatus;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\Lead;
use App\Models\LeadAssignment;
use App\Models\User;
use App\Services\AuditService;
use App\Services\LeadActivityService;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

class LeadController extends BaseApiController
{
    public function __construct(
        protected LeadActivityService $activityService,
        protected AuditService $auditService,
        protected NotificationService $notificationService
    ) {}

    /**
     * CRM Dashboard summary stats + pipeline counts scoped to user's RBAC.
     * GET /api/v1/crm/overview
     */
    public function overview(Request $request): JsonResponse
    {
        $actor = $request->user();
        $leadQuery = $this->scopedLeadQuery($actor);
        $custQuery = Customer::query();

        if (!$actor->isSuperAdmin()) {
            $custQuery->where('organization_id', $actor->organization_id)
                ->where('branch_id', $actor->branch_id);
        }

        $totalLeads = (clone $leadQuery)->count();
        $statusCounts = (clone $leadQuery)
            ->selectRaw('status, count(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status');

        $followUpsDue = (clone $leadQuery)
            ->whereNotNull('next_follow_up_at')
            ->where('status', 'follow_up')
            ->count();

        return $this->sendResponse([
            'total_customers' => $custQuery->count(),
            'active_customers' => (clone $custQuery)->where('status', 'active')->count(),
            'total_leads' => $totalLeads,
            'follow_ups_due' => $followUpsDue,
            'status_breakdown' => $statusCounts,
        ], 'CRM overview retrieved successfully.');
    }

    /**
     * List leads with search, filters, and pagination.
     * GET /api/v1/leads
     */
    public function index(Request $request): JsonResponse
    {
        $actor = $request->user();
        $query = $this->scopedLeadQuery($actor)->with([
            'customer:id,customer_code,name,phone,email,city',
            'organization:id,organization_name,organization_code',
            'branch:id,name,code',
            'assignee:id,name,email,employee_code,role',
            'creator:id,name,email',
        ]);

        if ($actor->isSuperAdmin()) {
            if ($orgId = $request->query('organization_id')) {
                $query->where('organization_id', (int) $orgId);
            }
            if ($branchId = $request->query('branch_id')) {
                $query->where('branch_id', (int) $branchId);
            }
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('title', 'like', "%{$search}%")
                    ->orWhere('lead_code', 'like', "%{$search}%")
                    ->orWhere('product_interest', 'like', "%{$search}%")
                    ->orWhereHas('customer', function ($cq) use ($search) {
                        $cq->where('name', 'like', "%{$search}%")
                            ->orWhere('phone', 'like', "%{$search}%")
                            ->orWhere('email', 'like', "%{$search}%");
                    });
            });
        }

        foreach (['status', 'source', 'priority'] as $field) {
            if ($val = $request->query($field)) {
                $query->where($field, $val);
            }
        }

        if (($assignedTo = $request->query('assigned_to')) && !$actor->isEmployee()) {
            if ($assignedTo === 'unassigned') {
                $query->whereNull('assigned_to');
            } else {
                $query->where('assigned_to', (int) $assignedTo);
            }
        }

        $perPage = min(100, max(1, (int) $request->query('per_page', 15)));
        return $this->sendResponse($query->orderByDesc('id')->paginate($perPage), 'Leads retrieved successfully.');
    }

    /**
     * Create a new lead.
     * POST /api/v1/leads
     */
    public function store(Request $request): JsonResponse
    {
        $actor = $request->user();

        $validated = $request->validate([
            'customer_id' => ['required', 'integer', 'exists:customers,id'],
            'title' => ['required', 'string', 'max:200'],
            'source' => ['required', Rule::in(['website', 'social_media', 'advertisement', 'referral', 'walk_in', 'manual_entry', 'other'])],
            'product_interest' => ['nullable', 'string', 'max:150'],
            'description' => ['nullable', 'string', 'max:2000'],
            'priority' => ['nullable', Rule::in(['low', 'medium', 'high', 'urgent'])],
            'assigned_to' => ['nullable', 'integer', 'exists:users,id'],
            'next_follow_up_at' => ['nullable', 'date'],
        ]);

        $customer = Customer::findOrFail($validated['customer_id']);

        if (!$actor->isSuperAdmin()) {
            if ((int) $customer->organization_id !== (int) $actor->organization_id || (int) $customer->branch_id !== (int) $actor->branch_id) {
                return $this->sendError('Cannot create a lead for a customer outside your branch.', [], Response::HTTP_FORBIDDEN, 'BRANCH_ISOLATION');
            }
        }

        if ($customer->status !== 'active') {
            return $this->sendError('Cannot create a lead for an inactive customer.', [], Response::HTTP_UNPROCESSABLE_ENTITY, 'CUSTOMER_INACTIVE');
        }

        // Determine assignee
        $assignee = null;
        if (!empty($validated['assigned_to'])) {
            if ($actor->isEmployee() && (int) $validated['assigned_to'] !== $actor->id) {
                return $this->sendError('Employees cannot assign leads to other users.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
            }
            $assignee = User::find($validated['assigned_to']);
            $err = $this->validateAssignee($assignee, $customer->organization_id, $customer->branch_id);
            if ($err) {
                return $err;
            }
        } elseif ($actor->isEmployee()) {
            // Employee-created leads auto-assign to themselves
            $assignee = $actor;
        }

        $lead = DB::transaction(function () use ($validated, $customer, $actor, $assignee) {
            $status = $assignee ? LeadStatus::ASSIGNED->value : LeadStatus::NEW->value;

            $lead = Lead::create([
                'lead_code' => 'LEAD-' . strtoupper(Str::random(6)),
                'organization_id' => $customer->organization_id,
                'branch_id' => $customer->branch_id,
                'customer_id' => $customer->id,
                'assigned_to' => $assignee?->id,
                'created_by' => $actor->id,
                'title' => trim($validated['title']),
                'source' => $validated['source'],
                'product_interest' => $validated['product_interest'] ?? null,
                'description' => $validated['description'] ?? null,
                'priority' => $validated['priority'] ?? 'medium',
                'status' => $status,
                'next_follow_up_at' => $validated['next_follow_up_at'] ?? null,
                'assigned_at' => $assignee ? now() : null,
            ]);

            $this->activityService->record(
                $lead,
                $actor,
                'lead_created',
                "Lead {$lead->lead_code} created for customer {$customer->name}."
            );

            if ($assignee) {
                LeadAssignment::create([
                    'lead_id' => $lead->id,
                    'assigned_to' => $assignee->id,
                    'previous_assigned_to' => null,
                    'assigned_by' => $actor->id,
                    'type' => 'assignment',
                    'reason' => 'Initial assignment at creation',
                    'created_at' => now(),
                ]);

                $this->activityService->record(
                    $lead,
                    $actor,
                    'lead_assigned',
                    "Lead assigned to {$assignee->name} ({$assignee->employee_code})."
                );

                $this->notificationService->notifyUser(
                    $assignee,
                    'lead_assigned',
                    "New Lead Assigned: {$lead->title}",
                    "Lead {$lead->lead_code} has been assigned to you by {$actor->name}.",
                    ['lead_id' => $lead->id]
                );
            }

            return $lead;
        });

        $lead->load(['customer', 'organization:id,organization_name,organization_code', 'branch:id,name,code', 'assignee:id,name,email,employee_code']);

        return $this->sendResponse($lead, 'Lead created successfully.', Response::HTTP_CREATED);
    }

    /**
     * View lead details with full activity & assignment/transfer history.
     * GET /api/v1/leads/{id}
     */
    public function show(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        $lead = Lead::with([
            'customer',
            'organization:id,organization_name,organization_code',
            'branch:id,name,code,city',
            'assignee:id,name,email,employee_code,role',
            'creator:id,name,email',
            'assignments' => fn ($q) => $q->with([
                'assignee:id,name,email,employee_code',
                'previousAssignee:id,name,email,employee_code',
                'assignedBy:id,name,email',
            ]),
            'activities' => fn ($q) => $q->with('performer:id,name,email,role'),
        ])->find($id);

        if (!$lead) {
            return $this->sendError('Lead not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$this->canAccessLead($actor, $lead)) {
            return $this->sendError('Access Denied: Unauthorized lead access.', [], Response::HTTP_FORBIDDEN, 'ACCESS_DENIED');
        }

        return $this->sendResponse($lead, 'Lead details retrieved successfully.');
    }

    /**
     * Update lead details and/or status (enforces state transitions, never silently changes assignee).
     * PUT /api/v1/leads/{id}
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        $lead = Lead::find($id);

        if (!$lead) {
            return $this->sendError('Lead not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$this->canAccessLead($actor, $lead)) {
            return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'ACCESS_DENIED');
        }

        $validated = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:200'],
            'source' => ['sometimes', 'required', Rule::in(['website', 'social_media', 'advertisement', 'referral', 'walk_in', 'manual_entry', 'other'])],
            'product_interest' => ['nullable', 'string', 'max:150'],
            'description' => ['nullable', 'string', 'max:2000'],
            'priority' => ['sometimes', 'required', Rule::in(['low', 'medium', 'high', 'urgent'])],
            'status' => ['sometimes', 'required', Rule::in(array_column(LeadStatus::cases(), 'value'))],
            'next_follow_up_at' => ['nullable', 'date'],
        ]);

        // Enforce status transition state machine
        $oldStatus = $lead->status;
        if (isset($validated['status'])) {
            $nextStatus = LeadStatus::from($validated['status']);
            $isAdmin = $actor->isSuperAdmin() || $actor->isBranchAdmin();

            if (!$oldStatus->canTransitionTo($nextStatus, $isAdmin)) {
                return $this->sendError(
                    "Invalid status transition from '{$oldStatus->label()}' to '{$nextStatus->label()}'.",
                    ['status' => ["Transition from {$oldStatus->value} to {$nextStatus->value} is not allowed."]],
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'INVALID_STATUS_TRANSITION'
                );
            }
        }

        DB::transaction(function () use ($lead, $validated, $actor, $oldStatus) {
            $lead->update($validated);

            if (isset($validated['status']) && $validated['status'] !== $oldStatus->value) {
                $this->activityService->record(
                    $lead,
                    $actor,
                    'status_changed',
                    "Status changed from {$oldStatus->label()} to {$lead->status->label()}."
                );
            } else {
                $this->activityService->record(
                    $lead,
                    $actor,
                    'lead_updated',
                    'Lead details updated.'
                );
            }

            if (!empty($validated['next_follow_up_at'])) {
                $this->activityService->record(
                    $lead,
                    $actor,
                    'follow_up_scheduled',
                    "Follow-up scheduled for {$validated['next_follow_up_at']}."
                );
            }
        });

        $lead->load(['customer', 'assignee:id,name,email,employee_code', 'activities.performer:id,name,email']);

        return $this->sendResponse($lead, 'Lead updated successfully.');
    }

    /**
     * Soft-delete a lead (Super Admin / Branch Admin only).
     * DELETE /api/v1/leads/{id}
     */
    public function destroy(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        if (!$actor->isSuperAdmin() && !$actor->isBranchAdmin()) {
            return $this->sendError('Only Super Admin or Branch Admin can delete leads.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
        }

        $lead = Lead::find($id);
        if (!$lead) {
            return $this->sendError('Lead not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$this->canAccessLead($actor, $lead)) {
            return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'ACCESS_DENIED');
        }

        if ($lead->status === LeadStatus::CONVERTED) {
            return $this->sendError('Converted leads cannot be deleted.', [], Response::HTTP_UNPROCESSABLE_ENTITY, 'CANNOT_DELETE_CONVERTED');
        }

        $lead->delete();
        $this->auditService->log($actor, 'lead_deleted', $request, ['lead_id' => $lead->id, 'lead_code' => $lead->lead_code]);

        return $this->sendResponse(null, 'Lead deleted safely.');
    }

    /**
     * Assign a lead to an active employee in the same org & branch.
     * POST /api/v1/leads/{id}/assign
     */
    public function assign(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        if ($actor->isEmployee()) {
            return $this->sendError('Employees cannot assign leads.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
        }

        $lead = Lead::find($id);
        if (!$lead) {
            return $this->sendError('Lead not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$this->canAccessLead($actor, $lead)) {
            return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'ACCESS_DENIED');
        }

        $validated = $request->validate([
            'assigned_to' => ['required', 'integer', 'exists:users,id'],
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        $assignee = User::find($validated['assigned_to']);
        $err = $this->validateAssignee($assignee, $lead->organization_id, $lead->branch_id);
        if ($err) {
            return $err;
        }

        DB::transaction(function () use ($lead, $assignee, $actor, $validated) {
            $prevId = $lead->assigned_to;
            $lead->update([
                'assigned_to' => $assignee->id,
                'assigned_at' => now(),
                'status' => $lead->status === LeadStatus::NEW ? LeadStatus::ASSIGNED->value : $lead->status->value,
            ]);

            LeadAssignment::create([
                'lead_id' => $lead->id,
                'assigned_to' => $assignee->id,
                'previous_assigned_to' => $prevId,
                'assigned_by' => $actor->id,
                'type' => 'assignment',
                'reason' => $validated['reason'] ?? 'Lead assigned',
                'created_at' => now(),
            ]);

            $this->activityService->record(
                $lead,
                $actor,
                'lead_assigned',
                "Lead assigned to {$assignee->name} ({$assignee->employee_code})."
            );

            $this->notificationService->notifyUser(
                $assignee,
                'lead_assigned',
                "New Lead Assigned: {$lead->title}",
                "Lead {$lead->lead_code} has been assigned to you by {$actor->name}.",
                ['lead_id' => $lead->id]
            );
        });

        $lead->load(['assignee:id,name,email,employee_code', 'assignments.assignee:id,name,email']);

        return $this->sendResponse($lead, 'Lead assigned successfully.');
    }

    /**
     * Bulk assign multiple leads to an active employee in the same branch.
     * POST /api/v1/leads/bulk-assign
     */
    public function bulkAssign(Request $request): JsonResponse
    {
        $actor = $request->user();
        if ($actor->isEmployee()) {
            return $this->sendError('Employees cannot bulk-assign leads.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
        }

        $validated = $request->validate([
            'lead_ids' => ['required', 'array', 'min:1'],
            'lead_ids.*' => ['integer', 'exists:leads,id'],
            'assigned_to' => ['required', 'integer', 'exists:users,id'],
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        $assignee = User::find($validated['assigned_to']);
        $leads = Lead::whereIn('id', $validated['lead_ids'])->get();

        foreach ($leads as $lead) {
            if (!$this->canAccessLead($actor, $lead)) {
                return $this->sendError("Access Denied for lead {$lead->lead_code}.", [], Response::HTTP_FORBIDDEN, 'ACCESS_DENIED');
            }
            $err = $this->validateAssignee($assignee, $lead->organization_id, $lead->branch_id);
            if ($err) {
                return $err;
            }
        }

        DB::transaction(function () use ($leads, $assignee, $actor, $validated) {
            foreach ($leads as $lead) {
                $prevId = $lead->assigned_to;
                $lead->update([
                    'assigned_to' => $assignee->id,
                    'assigned_at' => now(),
                    'status' => $lead->status === LeadStatus::NEW ? LeadStatus::ASSIGNED->value : $lead->status->value,
                ]);

                LeadAssignment::create([
                    'lead_id' => $lead->id,
                    'assigned_to' => $assignee->id,
                    'previous_assigned_to' => $prevId,
                    'assigned_by' => $actor->id,
                    'type' => 'assignment',
                    'reason' => $validated['reason'] ?? 'Bulk assignment',
                    'created_at' => now(),
                ]);

                $this->activityService->record(
                    $lead,
                    $actor,
                    'lead_assigned',
                    "Lead bulk-assigned to {$assignee->name} ({$assignee->employee_code})."
                );
            }
        });

        return $this->sendResponse(['assigned_count' => $leads->count()], "{$leads->count()} lead(s) assigned successfully.");
    }

    /**
     * Transfer a lead from one employee to another with mandatory reason & history.
     * POST /api/v1/leads/{id}/transfer
     */
    public function transfer(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        if ($actor->isEmployee()) {
            return $this->sendError('Employees cannot transfer leads.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
        }

        $lead = Lead::with('assignee:id,name')->find($id);
        if (!$lead) {
            return $this->sendError('Lead not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$this->canAccessLead($actor, $lead)) {
            return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'ACCESS_DENIED');
        }

        $validated = $request->validate([
            'assigned_to' => ['required', 'integer', 'exists:users,id'],
            'reason' => ['required', 'string', 'min:3', 'max:500'],
        ]);

        if ((int) $lead->assigned_to === (int) $validated['assigned_to']) {
            return $this->sendError('Lead is already assigned to this employee.', [], Response::HTTP_UNPROCESSABLE_ENTITY, 'SAME_ASSIGNEE');
        }

        $newAssignee = User::find($validated['assigned_to']);
        $err = $this->validateAssignee($newAssignee, $lead->organization_id, $lead->branch_id);
        if ($err) {
            return $err;
        }

        DB::transaction(function () use ($lead, $newAssignee, $actor, $validated) {
            $prevId = $lead->assigned_to;
            $prevName = $lead->assignee?->name ?? 'Unassigned';

            $lead->update([
                'assigned_to' => $newAssignee->id,
                'assigned_at' => now(),
            ]);

            LeadAssignment::create([
                'lead_id' => $lead->id,
                'assigned_to' => $newAssignee->id,
                'previous_assigned_to' => $prevId,
                'assigned_by' => $actor->id,
                'type' => 'transfer',
                'reason' => trim($validated['reason']),
                'created_at' => now(),
            ]);

            $this->activityService->record(
                $lead,
                $actor,
                'lead_transferred',
                "Lead transferred from {$prevName} to {$newAssignee->name}. Reason: {$validated['reason']}"
            );

            $this->notificationService->notifyUser(
                $newAssignee,
                'lead_transferred',
                "Lead Transferred to You: {$lead->title}",
                "Lead {$lead->lead_code} transferred from {$prevName}. Reason: {$validated['reason']}",
                ['lead_id' => $lead->id]
            );
        });

        $lead->load(['assignee:id,name,email,employee_code', 'assignments.assignee:id,name,email', 'assignments.previousAssignee:id,name,email']);

        return $this->sendResponse($lead, 'Lead transferred successfully.');
    }

    /**
     * Record a customer interaction or follow-up note on a lead.
     * POST /api/v1/leads/{id}/activities
     */
    public function addActivity(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        $lead = Lead::find($id);

        if (!$lead) {
            return $this->sendError('Lead not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$this->canAccessLead($actor, $lead)) {
            return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'ACCESS_DENIED');
        }

        $validated = $request->validate([
            'activity_type' => ['nullable', Rule::in(['interaction_recorded', 'follow_up_scheduled'])],
            'description' => ['required', 'string', 'min:2', 'max:2000'],
            'next_follow_up_at' => ['nullable', 'date'],
        ]);

        $type = $validated['activity_type'] ?? 'interaction_recorded';

        if (!empty($validated['next_follow_up_at'])) {
            $lead->update(['next_follow_up_at' => $validated['next_follow_up_at']]);
        }

        $activity = $this->activityService->record(
            $lead,
            $actor,
            $type,
            trim($validated['description']),
            !empty($validated['next_follow_up_at']) ? ['next_follow_up_at' => $validated['next_follow_up_at']] : []
        );

        $activity->load('performer:id,name,email,role');

        return $this->sendResponse($activity, 'Interaction recorded successfully.', Response::HTTP_CREATED);
    }

    protected function scopedLeadQuery(User $actor)
    {
        $query = Lead::query();

        if ($actor->isSuperAdmin()) {
            return $query;
        }

        $query->where('organization_id', $actor->organization_id)
            ->where('branch_id', $actor->branch_id);

        if ($actor->isEmployee()) {
            $query->where('assigned_to', $actor->id);
        }

        return $query;
    }

    protected function canAccessLead(User $actor, Lead $lead): bool
    {
        if ($actor->isSuperAdmin()) {
            return true;
        }
        if ((int) $actor->organization_id !== (int) $lead->organization_id || (int) $actor->branch_id !== (int) $lead->branch_id) {
            return false;
        }
        if ($actor->isEmployee()) {
            return (int) $lead->assigned_to === $actor->id;
        }
        return true;
    }

    protected function validateAssignee(?User $assignee, int $orgId, int $branchId): ?JsonResponse
    {
        if (!$assignee || !$assignee->isActive()) {
            return $this->sendError('Target employee must be an active user.', [], Response::HTTP_UNPROCESSABLE_ENTITY, 'INACTIVE_ASSIGNEE');
        }
        if ($assignee->isSuperAdmin()) {
            return $this->sendError('Leads cannot be assigned to Super Admin.', [], Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_ASSIGNEE_ROLE');
        }
        if ((int) $assignee->organization_id !== $orgId || (int) $assignee->branch_id !== $branchId) {
            return $this->sendError(
                'Unauthorized Cross-Branch Assignment: Employee must belong to the same organization and branch as the lead.',
                ['assigned_to' => ['Employee must belong to the lead\'s organization and branch.']],
                Response::HTTP_FORBIDDEN,
                'CROSS_BRANCH_ASSIGNMENT_BLOCKED'
            );
        }
        return null;
    }
}
