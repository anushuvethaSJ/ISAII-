<?php

namespace App\Http\Controllers\Api;

use App\Models\Lead;
use App\Models\Task;
use App\Models\User;
use App\Services\AuditService;
use App\Services\LeadActivityService;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

class TaskController extends BaseApiController
{
    public function __construct(
        protected LeadActivityService $activityService,
        protected NotificationService $notificationService,
        protected AuditService $auditService
    ) {}

    /**
     * List tasks & follow-ups scoped by RBAC.
     * GET /api/v1/tasks
     */
    public function index(Request $request): JsonResponse
    {
        $actor = $request->user();
        $query = Task::query()->with([
            'lead:id,lead_code,title,status',
            'customer:id,customer_code,name,phone',
            'assignee:id,name,email,employee_code',
            'creator:id,name,email',
        ]);

        if ($actor->isSuperAdmin()) {
            if ($orgId = $request->query('organization_id')) {
                $query->where('organization_id', (int) $orgId);
            }
            if ($branchId = $request->query('branch_id')) {
                $query->where('branch_id', (int) $branchId);
            }
        } elseif ($actor->isBranchAdmin() || $actor->isTeamLeader()) {
            $query->where('organization_id', $actor->organization_id)
                ->where('branch_id', $actor->branch_id);
        } else {
            $query->where('assigned_to', $actor->id);
        }

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        if ($type = $request->query('type')) {
            $query->where('type', $type);
        }

        if ($priority = $request->query('priority')) {
            $query->where('priority', $priority);
        }

        if ($dueFilter = $request->query('due_filter')) {
            $now = now();
            if ($dueFilter === 'today') {
                $query->whereBetween('due_at', [$now->copy()->startOfDay(), $now->copy()->endOfDay()]);
            } elseif ($dueFilter === 'overdue') {
                $query->where('due_at', '<', $now)->whereIn('status', ['pending', 'in_progress', 'overdue']);
            } elseif ($dueFilter === 'upcoming') {
                $query->where('due_at', '>', $now->copy()->endOfDay())->whereIn('status', ['pending', 'in_progress']);
            }
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('title', 'like', "%{$search}%")
                    ->orWhere('task_code', 'like', "%{$search}%")
                    ->orWhere('description', 'like', "%{$search}%");
            });
        }

        $perPage = min(100, max(1, (int) $request->query('per_page', 15)));
        return $this->sendResponse($query->orderBy('due_at')->paginate($perPage), 'Tasks retrieved successfully.');
    }

    /**
     * Create a new task or follow-up.
     * POST /api/v1/tasks
     */
    public function store(Request $request): JsonResponse
    {
        $actor = $request->user();

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'description' => ['nullable', 'string', 'max:2000'],
            'type' => ['nullable', Rule::in(['follow_up', 'callback', 'meeting', 'document_collection', 'other'])],
            'priority' => ['nullable', Rule::in(['low', 'medium', 'high', 'urgent'])],
            'due_at' => ['required', 'date'],
            'lead_id' => ['nullable', 'integer', 'exists:leads,id'],
            'assigned_to' => ['nullable', 'integer', 'exists:users,id'],
        ]);

        $lead = !empty($validated['lead_id']) ? Lead::findOrFail($validated['lead_id']) : null;
        if ($lead && !$actor->isSuperAdmin()) {
            if ((int) $lead->organization_id !== (int) $actor->organization_id || (int) $lead->branch_id !== (int) $actor->branch_id) {
                return $this->sendError('Access Denied: Lead belongs to another branch.', [], Response::HTTP_FORBIDDEN, 'BRANCH_ISOLATION');
            }
            if ($actor->isEmployee() && (int) $lead->assigned_to !== $actor->id) {
                return $this->sendError('Access Denied: Lead is not assigned to you.', [], Response::HTTP_FORBIDDEN, 'ACCESS_DENIED');
            }
        }

        $assigneeId = $validated['assigned_to'] ?? ($lead?->assigned_to ?? $actor->id);
        if ($actor->isEmployee() && (int) $assigneeId !== $actor->id) {
            return $this->sendError('Employees can only create tasks for themselves.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
        }

        $assignee = User::find($assigneeId);
        if (!$assignee || !$assignee->isActive()) {
            return $this->sendError('Target assignee must be an active user.', [], Response::HTTP_UNPROCESSABLE_ENTITY, 'INACTIVE_ASSIGNEE');
        }

        $orgId = $lead?->organization_id ?? $assignee->organization_id;
        $branchId = $lead?->branch_id ?? $assignee->branch_id;

        if (!$actor->isSuperAdmin() && ((int) $assignee->organization_id !== (int) $actor->organization_id || (int) $assignee->branch_id !== (int) $actor->branch_id)) {
            return $this->sendError('Cross-branch task assignment is not permitted.', [], Response::HTTP_FORBIDDEN, 'BRANCH_ISOLATION');
        }

        $task = Task::create([
            'task_code' => 'TASK-' . strtoupper(Str::random(6)),
            'organization_id' => $orgId,
            'branch_id' => $branchId,
            'lead_id' => $lead?->id,
            'customer_id' => $lead?->customer_id,
            'assigned_to' => $assignee->id,
            'created_by' => $actor->id,
            'title' => trim($validated['title']),
            'description' => $validated['description'] ?? null,
            'type' => $validated['type'] ?? 'follow_up',
            'priority' => $validated['priority'] ?? 'medium',
            'status' => 'pending',
            'due_at' => $validated['due_at'],
        ]);

        if ($lead) {
            $this->activityService->record(
                $lead,
                $actor,
                'task_created',
                "Task {$task->task_code} ({$task->title}) scheduled for {$task->due_at->toDateTimeString()}.",
                ['task_id' => $task->id]
            );
        }

        $this->notificationService->notifyUser(
            $assignee,
            'task_assigned',
            "New Task: {$task->title}",
            "Scheduled due {$task->due_at->format('d M Y, h:i A')}.",
            ['task_id' => $task->id, 'lead_id' => $lead?->id]
        );

        $task->load(['lead:id,lead_code,title', 'assignee:id,name,employee_code']);

        return $this->sendResponse($task, 'Task created successfully.', Response::HTTP_CREATED);
    }

    /**
     * Update task status (complete, in_progress, cancel).
     * PATCH /api/v1/tasks/{id}/status
     */
    public function updateStatus(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        $task = Task::with('lead')->find($id);

        if (!$task) {
            return $this->sendError('Task not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$this->canAccessTask($actor, $task)) {
            return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'ACCESS_DENIED');
        }

        $validated = $request->validate([
            'status' => ['required', Rule::in(['pending', 'in_progress', 'completed', 'overdue', 'cancelled'])],
        ]);

        $task->update([
            'status' => $validated['status'],
            'completed_at' => $validated['status'] === 'completed' ? now() : null,
        ]);

        if ($task->lead && $validated['status'] === 'completed') {
            $this->activityService->record(
                $task->lead,
                $actor,
                'task_completed',
                "Task {$task->task_code} ({$task->title}) marked as completed.",
                ['task_id' => $task->id]
            );
        }

        return $this->sendResponse($task, "Task status updated to {$validated['status']}.");
    }

    /**
     * Process due/overdue task reminders and dispatch notifications.
     * POST /api/v1/tasks/process-reminders
     */
    public function processReminders(Request $request): JsonResponse
    {
        $actor = $request->user();
        $query = Task::with('assignee')
            ->whereIn('status', ['pending', 'in_progress', 'overdue'])
            ->whereNull('reminder_sent_at')
            ->where('due_at', '<=', now()->addMinutes(60));

        if (!$actor->isSuperAdmin()) {
            $query->where('organization_id', $actor->organization_id)
                ->where('branch_id', $actor->branch_id);
        }

        $dueTasks = $query->get();
        $dispatched = 0;

        foreach ($dueTasks as $task) {
            if ($task->assignee && $task->assignee->isActive()) {
                $this->notificationService->notifyUser(
                    $task->assignee,
                    'follow_up_reminder',
                    "Follow-up Reminder: {$task->title}",
                    "Task {$task->task_code} is due at {$task->due_at->format('d M Y, h:i A')}.",
                    ['task_id' => $task->id, 'lead_id' => $task->lead_id]
                );
                $task->update(['reminder_sent_at' => now()]);
                $dispatched++;
            }
        }

        $this->auditService->log($actor, 'task_reminders_processed', $request, ['dispatched' => $dispatched]);

        return $this->sendResponse(['reminders_dispatched' => $dispatched], "{$dispatched} reminder(s) dispatched.");
    }

    protected function canAccessTask(User $actor, Task $task): bool
    {
        if ($actor->isSuperAdmin()) {
            return true;
        }
        if ((int) $actor->organization_id !== (int) $task->organization_id || (int) $actor->branch_id !== (int) $task->branch_id) {
            return false;
        }
        if ($actor->isEmployee()) {
            return (int) $task->assigned_to === $actor->id;
        }
        return true;
    }
}
