<?php

namespace App\Http\Controllers\Api;

use App\Models\CallEvaluation;
use App\Models\CoachingSession;
use App\Models\Task;
use App\Models\User;
use App\Services\AuditService;
use App\Services\NotificationService;
use App\Services\QualityService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

class CoachingController extends BaseApiController
{
    public function __construct(
        protected QualityService $qualityService,
        protected NotificationService $notificationService,
        protected AuditService $auditService
    ) {}

    /**
     * List coaching sessions scoped by RBAC.
     * GET /api/v1/coaching
     */
    public function index(Request $request): JsonResponse
    {
        $query = $this->qualityService->scopeCoaching(CoachingSession::query(), $request->user(), $request->all())
            ->with([
                'employee:id,name,employee_code',
                'assignedBy:id,name',
                'evaluation:id,evaluation_code,percentage,status',
                'task:id,task_code,status,due_at',
            ]);

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        return $this->sendResponse($query->orderByDesc('id')->paginate(15), 'Coaching sessions retrieved successfully.');
    }

    /**
     * Assign a coaching session (and create a linked Task in existing tasks table).
     * POST /api/v1/coaching
     */
    public function store(Request $request): JsonResponse
    {
        $actor = $request->user();
        if ($actor->isEmployee()) {
            return $this->sendError('Employees cannot assign coaching sessions.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
        }

        $validated = $request->validate([
            'employee_id' => ['required', 'integer', 'exists:users,id'],
            'evaluation_id' => ['nullable', 'integer', 'exists:call_evaluations,id'],
            'title' => ['required', 'string', 'max:200'],
            'improvement_areas' => ['required', 'string', 'max:2000'],
            'coaching_goals' => ['required', 'string', 'max:2000'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'due_at' => ['required', 'date'],
        ]);

        $emp = User::findOrFail($validated['employee_id']);
        if (!$emp->isActive()) {
            return $this->sendError('Target employee must be active.', [], Response::HTTP_UNPROCESSABLE_ENTITY, 'INACTIVE_EMPLOYEE');
        }

        if (!$actor->isSuperAdmin()) {
            if ((int) $emp->organization_id !== (int) $actor->organization_id || (int) $emp->branch_id !== (int) $actor->branch_id) {
                return $this->sendError('Cross-branch coaching assignment is forbidden.', [], Response::HTTP_FORBIDDEN, 'BRANCH_ISOLATION');
            }
            if ($actor->isTeamLeader() && !in_array($emp->id, $this->qualityService->getTeamIds($actor), true)) {
                return $this->sendError('Team Leader can only coach their own team members.', [], Response::HTTP_FORBIDDEN, 'TEAM_ISOLATION');
            }
        }

        if (!empty($validated['evaluation_id'])) {
            $eval = CallEvaluation::findOrFail($validated['evaluation_id']);
            if ((int) $eval->employee_id !== $emp->id) {
                return $this->sendError('Linked evaluation does not belong to the selected employee.', [], Response::HTTP_UNPROCESSABLE_ENTITY, 'EVALUATION_MISMATCH');
            }
        }

        $session = DB::transaction(function () use ($validated, $emp, $actor) {
            // Reuse existing Task system for tracking due dates & reminders
            $task = Task::create([
                'task_code' => 'TASK-' . strtoupper(Str::random(6)),
                'organization_id' => $emp->organization_id,
                'branch_id' => $emp->branch_id,
                'assigned_to' => $emp->id,
                'created_by' => $actor->id,
                'title' => 'Coaching: ' . trim($validated['title']),
                'description' => trim($validated['coaching_goals']),
                'type' => 'other',
                'priority' => 'high',
                'status' => 'pending',
                'due_at' => $validated['due_at'],
            ]);

            return CoachingSession::create([
                'coaching_code' => 'COACH-' . strtoupper(Str::random(6)),
                'organization_id' => $emp->organization_id,
                'branch_id' => $emp->branch_id,
                'employee_id' => $emp->id,
                'assigned_by' => $actor->id,
                'evaluation_id' => $validated['evaluation_id'] ?? null,
                'task_id' => $task->id,
                'title' => trim($validated['title']),
                'improvement_areas' => trim($validated['improvement_areas']),
                'coaching_goals' => trim($validated['coaching_goals']),
                'notes' => $validated['notes'] ?? null,
                'due_at' => $validated['due_at'],
                'status' => 'scheduled',
            ]);
        });

        $this->notificationService->notifyUser(
            $emp,
            'coaching_assigned',
            "Coaching Assigned: {$session->title}",
            "Goals: {$session->coaching_goals}",
            ['coaching_id' => $session->id]
        );

        $this->auditService->log($actor, 'coaching_session_created', $request, [
            'coaching_id' => $session->id,
            'employee_id' => $emp->id,
        ]);

        return $this->sendResponse(
            $session->load(['employee:id,name,employee_code', 'assignedBy:id,name', 'task:id,task_code,status']),
            'Coaching session assigned successfully.',
            Response::HTTP_CREATED
        );
    }

    /**
     * Update coaching session (Managers update status/notes; Employee acknowledges/responds).
     * PATCH /api/v1/coaching/{id}
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        $session = CoachingSession::with('task')->find($id);

        if (!$session) {
            return $this->sendError('Coaching session not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if ($actor->isEmployee()) {
            if ((int) $session->employee_id !== $actor->id) {
                return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'ACCESS_DENIED');
            }
            $validated = $request->validate([
                'employee_response' => ['nullable', 'string', 'max:2000'],
                'acknowledge' => ['nullable', 'boolean'],
            ]);

            $session->update([
                'employee_response' => $validated['employee_response'] ?? $session->employee_response,
                'acknowledged_at' => ($validated['acknowledge'] ?? true) ? ($session->acknowledged_at ?? now()) : $session->acknowledged_at,
            ]);

            return $this->sendResponse($session->fresh(), 'Coaching feedback acknowledged.');
        }

        if (!$actor->isSuperAdmin()) {
            if ((int) $session->organization_id !== (int) $actor->organization_id || (int) $session->branch_id !== (int) $actor->branch_id) {
                return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'BRANCH_ISOLATION');
            }
            if ($actor->isTeamLeader() && !in_array((int) $session->employee_id, $this->qualityService->getTeamIds($actor), true)) {
                return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'TEAM_ISOLATION');
            }
        }

        $validated = $request->validate([
            'status' => ['sometimes', 'required', Rule::in(['scheduled', 'in_progress', 'completed', 'cancelled'])],
            'notes' => ['nullable', 'string', 'max:2000'],
            'coaching_goals' => ['nullable', 'string', 'max:2000'],
            'improvement_areas' => ['nullable', 'string', 'max:2000'],
        ]);

        if (isset($validated['status'])) {
            $validated['completed_at'] = $validated['status'] === 'completed' ? now() : null;
            if ($session->task) {
                $taskStatus = match ($validated['status']) {
                    'completed' => 'completed',
                    'cancelled' => 'cancelled',
                    'in_progress' => 'in_progress',
                    default => 'pending',
                };
                $session->task->update([
                    'status' => $taskStatus,
                    'completed_at' => $taskStatus === 'completed' ? now() : null,
                ]);
            }
        }

        $session->update($validated);
        $this->auditService->log($actor, 'coaching_session_updated', $request, [
            'coaching_id' => $session->id,
            'status' => $session->status,
        ]);

        return $this->sendResponse($session->fresh(['employee:id,name,employee_code', 'task:id,task_code,status']), 'Coaching session updated.');
    }
}
