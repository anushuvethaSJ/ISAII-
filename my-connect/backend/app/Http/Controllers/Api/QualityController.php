<?php

namespace App\Http\Controllers\Api;

use App\Http\Requests\Analytics\AnalyticsFilterRequest;
use App\Models\Call;
use App\Models\CallEvaluation;
use App\Models\EvaluationDispute;
use App\Models\QualityScorecard;
use App\Models\QualityScorecardCriterion;
use App\Models\User;
use App\Services\AuditService;
use App\Services\NotificationService;
use App\Services\QualityService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

class QualityController extends BaseApiController
{
    public function __construct(
        protected QualityService $qualityService,
        protected AuditService $auditService,
        protected NotificationService $notificationService
    ) {}

    public function overview(AnalyticsFilterRequest $request): JsonResponse
    {
        $data = $this->qualityService->getQualityOverview($request->user(), $request->validated());
        return $this->sendResponse($data, 'Quality analytics retrieved successfully.');
    }

    /**
     * List completed calls eligible for QA review (Reviewers/Managers only).
     * GET /api/v1/quality/reviews
     */
    public function reviews(Request $request): JsonResponse
    {
        $actor = $request->user();
        if ($actor->isEmployee()) {
            return $this->sendError('Employees cannot access the call review workspace.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
        }

        $query = Call::query()
            ->where('status', 'completed')
            ->whereNotNull('employee_id')
            ->with([
                'employee:id,name,email,employee_code,team_leader_id',
                'customer:id,customer_code,name,phone',
                'lead:id,lead_code,title,status',
            ])
            ->withCount('evaluations');

        if ($actor->isSuperAdmin()) {
            if ($orgId = $request->query('organization_id')) {
                $query->where('organization_id', (int) $orgId);
            }
            if ($branchId = $request->query('branch_id')) {
                $query->where('branch_id', (int) $branchId);
            }
        } elseif ($actor->isBranchAdmin()) {
            $query->where('organization_id', $actor->organization_id)
                ->where('branch_id', $actor->branch_id);
        } elseif ($actor->isTeamLeader()) {
            $query->where('organization_id', $actor->organization_id)
                ->where('branch_id', $actor->branch_id)
                ->whereIn('employee_id', $this->qualityService->getTeamIds($actor));
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('call_code', 'like', "%{$search}%")
                    ->orWhereHas('employee', fn ($eq) => $eq->where('name', 'like', "%{$search}%")->orWhere('employee_code', 'like', "%{$search}%"));
            });
        }

        if ($evalStatus = $request->query('evaluation_status')) {
            if ($evalStatus === 'evaluated') {
                $query->has('evaluations');
            } elseif ($evalStatus === 'pending_review') {
                $query->doesntHave('evaluations');
            }
        }

        if ($startDate = $request->query('start_date')) {
            $query->whereDate('created_at', '>=', $startDate);
        }
        if ($endDate = $request->query('end_date')) {
            $query->whereDate('created_at', '<=', $endDate);
        }

        $perPage = min(100, max(1, (int) $request->query('per_page', 15)));
        return $this->sendResponse($query->orderByDesc('id')->paginate($perPage), 'Calls eligible for review retrieved.');
    }

    /**
     * List evaluations scoped by RBAC.
     * GET /api/v1/quality/evaluations
     */
    public function indexEvaluations(Request $request): JsonResponse
    {
        $actor = $request->user();
        $query = $this->qualityService->scopeEvaluations(CallEvaluation::query(), $actor, $request->all())
            ->with([
                'call:id,call_code,direction,duration_seconds,recording_status',
                'employee:id,name,employee_code',
                'reviewer:id,name',
                'scores',
            ]);

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        $perPage = min(100, max(1, (int) $request->query('per_page', 15)));
        return $this->sendResponse($query->orderByDesc('id')->paginate($perPage), 'Evaluations retrieved successfully.');
    }

    /**
     * Create a new evaluation or explicit re-evaluation.
     * POST /api/v1/quality/evaluations
     */
    public function storeEvaluation(Request $request): JsonResponse
    {
        $actor = $request->user();
        if ($actor->isEmployee()) {
            return $this->sendError('Employees cannot submit quality evaluations.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
        }

        $validated = $request->validate([
            'call_id' => ['required', 'integer', 'exists:calls,id'],
            'scorecard_id' => ['required', 'integer', 'exists:quality_scorecards,id'],
            'is_re_evaluation' => ['nullable', 'boolean'],
            'general_feedback' => ['nullable', 'string', 'max:2000'],
            'improvement_suggestions' => ['nullable', 'string', 'max:2000'],
            'scores' => ['required', 'array', 'min:1'],
            'scores.*.criterion_id' => ['required', 'integer'],
            'scores.*.assigned_score' => ['required', 'numeric', 'min:0'],
            'scores.*.remarks' => ['nullable', 'string', 'max:500'],
        ]);

        $call = Call::findOrFail($validated['call_id']);
        if (!$this->canReviewCall($actor, $call)) {
            return $this->sendError('Access Denied: You cannot evaluate calls outside your authorized branch or team.', [], Response::HTTP_FORBIDDEN, 'SCOPE_ISOLATION');
        }

        $evaluation = $this->qualityService->createEvaluation($actor, $validated);

        $this->auditService->log($actor, $evaluation->is_re_evaluation ? 'call_re_evaluated' : 'call_evaluated', $request, [
            'evaluation_id' => $evaluation->id,
            'call_id' => $call->id,
            'percentage' => $evaluation->percentage,
        ]);

        return $this->sendResponse($evaluation, 'Call quality evaluation submitted successfully.', Response::HTTP_CREATED);
    }

    /**
     * View single evaluation details (strict RBAC).
     * GET /api/v1/quality/evaluations/{id}
     */
    public function showEvaluation(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        $evaluation = CallEvaluation::with([
            'call:id,call_code,direction,duration_seconds,recording_status,started_at',
            'employee:id,name,email,employee_code',
            'reviewer:id,name,email',
            'scores',
            'disputes.reviewer:id,name',
            'parentEvaluation:id,evaluation_code,percentage,status,evaluated_at',
        ])->find($id);

        if (!$evaluation) {
            return $this->sendError('Evaluation not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$this->canAccessEvaluation($actor, $evaluation)) {
            return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'ACCESS_DENIED');
        }

        return $this->sendResponse($evaluation, 'Evaluation retrieved successfully.');
    }

    /**
     * Employee's own evaluations.
     * GET /api/v1/quality/my-evaluations
     */
    public function myEvaluations(Request $request): JsonResponse
    {
        $evaluations = CallEvaluation::where('employee_id', $request->user()->id)
            ->with([
                'call:id,call_code,direction,duration_seconds',
                'reviewer:id,name',
                'scores',
                'disputes',
            ])
            ->orderByDesc('id')
            ->paginate(15);

        return $this->sendResponse($evaluations, 'Your evaluations retrieved successfully.');
    }

    /**
     * List scorecard templates.
     * GET /api/v1/quality/scorecards
     */
    public function indexScorecards(Request $request): JsonResponse
    {
        $actor = $request->user();
        $query = QualityScorecard::with('criteria');

        if (!$actor->isSuperAdmin()) {
            $query->where(function ($q) use ($actor) {
                $q->whereNull('organization_id')
                    ->orWhere('organization_id', $actor->organization_id);
            });
        }

        if ($request->boolean('active_only')) {
            $query->where('is_active', true);
        }

        return $this->sendResponse($query->orderByDesc('is_default')->orderByDesc('id')->get(), 'Scorecards retrieved successfully.');
    }

    /**
     * Create a new scorecard template (Super Admin / Branch Admin).
     * POST /api/v1/quality/scorecards
     */
    public function storeScorecard(Request $request): JsonResponse
    {
        $actor = $request->user();
        if (!$actor->isSuperAdmin() && !$actor->isBranchAdmin()) {
            return $this->sendError('Only Super Admin or Branch Admin can manage scorecards.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'description' => ['nullable', 'string', 'max:1000'],
            'passing_percentage' => ['required', 'numeric', 'min:1', 'max:100'],
            'is_default' => ['nullable', 'boolean'],
            'criteria' => ['required', 'array', 'min:1'],
            'criteria.*.name' => ['required', 'string', 'max:150'],
            'criteria.*.description' => ['nullable', 'string', 'max:500'],
            'criteria.*.max_score' => ['required', 'numeric', 'min:1', 'max:100'],
            'criteria.*.weight' => ['nullable', 'numeric', 'min:0.1', 'max:10'],
        ]);

        $scorecard = DB::transaction(function () use ($validated, $actor) {
            $card = QualityScorecard::create([
                'organization_id' => $actor->isSuperAdmin() ? null : $actor->organization_id,
                'name' => trim($validated['name']),
                'description' => $validated['description'] ?? null,
                'version' => 1,
                'passing_percentage' => $validated['passing_percentage'],
                'is_default' => (bool) ($validated['is_default'] ?? false),
                'is_active' => true,
                'created_by' => $actor->id,
            ]);

            foreach (array_values($validated['criteria']) as $idx => $c) {
                QualityScorecardCriterion::create([
                    'scorecard_id' => $card->id,
                    'sort_order' => $idx + 1,
                    'name' => trim($c['name']),
                    'description' => $c['description'] ?? null,
                    'max_score' => $c['max_score'],
                    'weight' => $c['weight'] ?? 1.0,
                ]);
            }

            return $card->load('criteria');
        });

        $this->auditService->log($actor, 'scorecard_created', $request, ['scorecard_id' => $scorecard->id]);

        return $this->sendResponse($scorecard, 'Scorecard template created.', Response::HTTP_CREATED);
    }

    /**
     * Update scorecard template (creates new version if already used in evaluations).
     * PATCH /api/v1/quality/scorecards/{id}
     */
    public function updateScorecard(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        if (!$actor->isSuperAdmin() && !$actor->isBranchAdmin()) {
            return $this->sendError('Only Super Admin or Branch Admin can manage scorecards.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
        }

        $scorecard = QualityScorecard::with('criteria')->find($id);
        if (!$scorecard) {
            return $this->sendError('Scorecard not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$actor->isSuperAdmin() && $scorecard->organization_id !== null && (int) $scorecard->organization_id !== (int) $actor->organization_id) {
            return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'ORGANIZATION_ISOLATION');
        }

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:150'],
            'description' => ['nullable', 'string', 'max:1000'],
            'passing_percentage' => ['sometimes', 'required', 'numeric', 'min:1', 'max:100'],
            'is_default' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
            'criteria' => ['sometimes', 'array', 'min:1'],
            'criteria.*.name' => ['required_with:criteria', 'string', 'max:150'],
            'criteria.*.max_score' => ['required_with:criteria', 'numeric', 'min:1', 'max:100'],
            'criteria.*.weight' => ['nullable', 'numeric', 'min:0.1', 'max:10'],
        ]);

        $updated = $this->qualityService->updateScorecard($scorecard, $validated, $actor);

        $this->auditService->log($actor, 'scorecard_updated', $request, [
            'scorecard_id' => $updated->id,
            'version' => $updated->version,
        ]);

        return $this->sendResponse($updated, 'Scorecard updated successfully.');
    }

    /**
     * Employee submits a dispute on their own evaluation.
     * POST /api/v1/quality/evaluations/{id}/disputes
     */
    public function storeDispute(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        $evaluation = CallEvaluation::find($id);

        if (!$evaluation) {
            return $this->sendError('Evaluation not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if ((int) $evaluation->employee_id !== $actor->id) {
            return $this->sendError('You can only dispute your own call evaluations.', [], Response::HTTP_FORBIDDEN, 'ACCESS_DENIED');
        }

        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:5', 'max:2000'],
        ]);

        $dispute = EvaluationDispute::create([
            'organization_id' => $evaluation->organization_id,
            'branch_id' => $evaluation->branch_id,
            'evaluation_id' => $evaluation->id,
            'employee_id' => $actor->id,
            'reason' => trim($validated['reason']),
            'status' => 'pending',
        ]);

        if ($evaluation->reviewer) {
            $this->notificationService->notifyUser(
                $evaluation->reviewer,
                'evaluation_dispute_submitted',
                "Evaluation Dispute: {$evaluation->evaluation_code}",
                "{$actor->name} disputed evaluation {$evaluation->evaluation_code}.",
                ['dispute_id' => $dispute->id, 'evaluation_id' => $evaluation->id]
            );
        }

        $this->auditService->log($actor, 'evaluation_dispute_submitted', $request, ['dispute_id' => $dispute->id]);

        return $this->sendResponse($dispute, 'Dispute submitted successfully.', Response::HTTP_CREATED);
    }

    /**
     * List disputes scoped by RBAC.
     * GET /api/v1/quality/disputes
     */
    public function indexDisputes(Request $request): JsonResponse
    {
        $query = $this->qualityService->scopeDisputes(EvaluationDispute::query(), $request->user(), $request->all())
            ->with([
                'evaluation:id,evaluation_code,percentage,status,call_id',
                'employee:id,name,employee_code',
                'reviewer:id,name',
            ]);

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        return $this->sendResponse($query->orderByDesc('id')->paginate(15), 'Disputes retrieved successfully.');
    }

    /**
     * Resolve or update a dispute (Managers/Reviewers only).
     * PATCH /api/v1/quality/disputes/{id}
     */
    public function resolveDispute(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        if ($actor->isEmployee()) {
            return $this->sendError('Employees cannot resolve disputes.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
        }

        $dispute = EvaluationDispute::with(['evaluation', 'employee'])->find($id);
        if (!$dispute) {
            return $this->sendError('Dispute not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$this->canAccessEvaluation($actor, $dispute->evaluation)) {
            return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'SCOPE_ISOLATION');
        }

        $validated = $request->validate([
            'status' => ['required', Rule::in(['pending', 'accepted', 'rejected', 'resolved'])],
            'resolution_comments' => ['required', 'string', 'min:3', 'max:2000'],
        ]);

        $dispute->update([
            'status' => $validated['status'],
            'reviewed_by' => $actor->id,
            'resolution_comments' => trim($validated['resolution_comments']),
            'resolved_at' => in_array($validated['status'], ['accepted', 'rejected', 'resolved'], true) ? now() : null,
        ]);

        if ($dispute->employee) {
            $this->notificationService->notifyUser(
                $dispute->employee,
                'evaluation_dispute_updated',
                "Dispute {$validated['status']}: {$dispute->evaluation->evaluation_code}",
                "Reviewer comment: {$validated['resolution_comments']}",
                ['dispute_id' => $dispute->id]
            );
        }

        $this->auditService->log($actor, 'evaluation_dispute_resolved', $request, [
            'dispute_id' => $dispute->id,
            'status' => $validated['status'],
        ]);

        return $this->sendResponse($dispute->fresh(['evaluation', 'employee', 'reviewer']), 'Dispute updated successfully.');
    }

    protected function canReviewCall(User $actor, Call $call): bool
    {
        if ($actor->isSuperAdmin()) {
            return true;
        }
        if ((int) $actor->organization_id !== (int) $call->organization_id || (int) $actor->branch_id !== (int) $call->branch_id) {
            return false;
        }
        if ($actor->isTeamLeader()) {
            return in_array((int) $call->employee_id, $this->qualityService->getTeamIds($actor), true);
        }
        return $actor->isBranchAdmin();
    }

    protected function canAccessEvaluation(User $actor, CallEvaluation $eval): bool
    {
        if ($actor->isSuperAdmin()) {
            return true;
        }
        if ((int) $actor->organization_id !== (int) $eval->organization_id || (int) $actor->branch_id !== (int) $eval->branch_id) {
            return false;
        }
        if ($actor->isTeamLeader()) {
            return in_array((int) $eval->employee_id, $this->qualityService->getTeamIds($actor), true);
        }
        if ($actor->isEmployee()) {
            return (int) $eval->employee_id === $actor->id;
        }
        return true;
    }
}
