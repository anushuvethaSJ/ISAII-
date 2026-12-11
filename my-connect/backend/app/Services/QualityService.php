<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Call;
use App\Models\CallEvaluation;
use App\Models\CallEvaluationScore;
use App\Models\CoachingSession;
use App\Models\EvaluationDispute;
use App\Models\QualityScorecard;
use App\Models\QualityScorecardCriterion;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class QualityService
{
    public function __construct(
        protected AnalyticsService $analyticsService,
        protected NotificationService $notificationService
    ) {}

    /**
     * Create a new call evaluation or explicit re-evaluation inside a DB transaction.
     */
    public function createEvaluation(User $reviewer, array $payload): CallEvaluation
    {
        $call = Call::with('employee')->findOrFail($payload['call_id']);

        if ($call->status !== 'completed' || !$call->employee_id || !$call->organization_id || !$call->branch_id) {
            throw ValidationException::withMessages([
                'call_id' => ['Only completed calls linked to an employee, organization, and branch are eligible for quality evaluation.'],
            ]);
        }

        $isReEval = (bool) ($payload['is_re_evaluation'] ?? false);
        $existingLatest = CallEvaluation::where('call_id', $call->id)->orderByDesc('id')->first();

        if ($existingLatest && !$isReEval) {
            throw ValidationException::withMessages([
                'call_id' => ['This call has already been evaluated. Submit an explicit re-evaluation to preserve original history.'],
            ]);
        }

        $scorecard = QualityScorecard::with('criteria')->findOrFail($payload['scorecard_id']);
        if (!$scorecard->is_active || $scorecard->criteria->isEmpty()) {
            throw ValidationException::withMessages([
                'scorecard_id' => ['Selected scorecard template is inactive or has no criteria.'],
            ]);
        }

        $criteriaById = $scorecard->criteria->keyBy('id');
        $submittedScores = collect($payload['scores'] ?? []);

        $weightedTotal = 0.0;
        $weightedMax = 0.0;
        $scoreRows = [];

        foreach ($criteriaById as $criterionId => $criterion) {
            $entry = $submittedScores->firstWhere('criterion_id', $criterionId);
            if (!$entry || !array_key_exists('assigned_score', $entry)) {
                throw ValidationException::withMessages([
                    'scores' => ["Missing score for criterion '{$criterion->name}'."],
                ]);
            }

            $assigned = (float) $entry['assigned_score'];
            if ($assigned < 0 || $assigned > $criterion->max_score) {
                throw ValidationException::withMessages([
                    'scores' => ["Score for '{$criterion->name}' must be between 0 and {$criterion->max_score}."],
                ]);
            }

            $weightedTotal += $assigned * $criterion->weight;
            $weightedMax += $criterion->max_score * $criterion->weight;

            $scoreRows[] = [
                'criterion_id' => $criterion->id,
                'criterion_name' => $criterion->name,
                'max_score' => $criterion->max_score,
                'weight' => $criterion->weight,
                'assigned_score' => $assigned,
                'remarks' => $entry['remarks'] ?? null,
            ];
        }

        if ($weightedMax <= 0) {
            throw ValidationException::withMessages(['scorecard_id' => ['Scorecard max weighted score must be positive.']]);
        }

        $percentage = round(($weightedTotal / $weightedMax) * 100, 2);
        $passing = (float) $scorecard->passing_percentage;
        $status = $percentage >= $passing
            ? 'passed'
            : ($percentage >= max(0, $passing - 15) ? 'needs_improvement' : 'failed');

        $evaluation = DB::transaction(function () use (
            $call,
            $reviewer,
            $scorecard,
            $weightedTotal,
            $weightedMax,
            $percentage,
            $passing,
            $status,
            $isReEval,
            $existingLatest,
            $payload,
            $scoreRows
        ) {
            $eval = CallEvaluation::create([
                'evaluation_code' => 'QA-' . strtoupper(Str::random(7)),
                'organization_id' => $call->organization_id,
                'branch_id' => $call->branch_id,
                'call_id' => $call->id,
                'employee_id' => $call->employee_id,
                'reviewer_id' => $reviewer->id,
                'scorecard_id' => $scorecard->id,
                'scorecard_version' => $scorecard->version,
                'scorecard_name' => $scorecard->name,
                'passing_percentage' => $passing,
                'total_score' => round($weightedTotal, 2),
                'max_possible_score' => round($weightedMax, 2),
                'percentage' => $percentage,
                'status' => $status,
                'is_re_evaluation' => $isReEval && $existingLatest !== null,
                'parent_evaluation_id' => ($isReEval && $existingLatest) ? $existingLatest->id : null,
                'audio_available' => $call->recording_status === 'available',
                'general_feedback' => $payload['general_feedback'] ?? null,
                'improvement_suggestions' => $payload['improvement_suggestions'] ?? null,
                'evaluated_at' => now(),
            ]);

            foreach ($scoreRows as $row) {
                CallEvaluationScore::create(array_merge($row, ['evaluation_id' => $eval->id]));
            }

            return $eval;
        });

        if ($call->employee) {
            $this->notificationService->notifyUser(
                $call->employee,
                'quality_evaluation_completed',
                "Call Quality Evaluation: {$evaluation->percentage}% ({$evaluation->status})",
                "Your call {$call->call_code} was evaluated by {$reviewer->name}.",
                ['evaluation_id' => $evaluation->id, 'call_id' => $call->id]
            );
        }

        return $evaluation->load(['scores', 'call:id,call_code,direction,duration_seconds,recording_status', 'employee:id,name,employee_code', 'reviewer:id,name']);
    }

    /**
     * Version-safe scorecard update: creates a new version if already referenced by evaluations.
     */
    public function updateScorecard(QualityScorecard $scorecard, array $payload, User $actor): QualityScorecard
    {
        $hasEvaluations = CallEvaluation::where('scorecard_id', $scorecard->id)->exists();

        return DB::transaction(function () use ($scorecard, $payload, $actor, $hasEvaluations) {
            if ($hasEvaluations && (isset($payload['criteria']) || isset($payload['passing_percentage']) || isset($payload['name']))) {
                // Preserve historical version by deactivating old and creating version + 1
                $scorecard->update(['is_active' => false, 'is_default' => false]);

                $newCard = QualityScorecard::create([
                    'organization_id' => $scorecard->organization_id,
                    'name' => $payload['name'] ?? $scorecard->name,
                    'description' => $payload['description'] ?? $scorecard->description,
                    'version' => $scorecard->version + 1,
                    'passing_percentage' => $payload['passing_percentage'] ?? $scorecard->passing_percentage,
                    'is_default' => $payload['is_default'] ?? true,
                    'is_active' => $payload['is_active'] ?? true,
                    'created_by' => $actor->id,
                ]);

                $criteriaSource = $payload['criteria'] ?? $scorecard->criteria->map(fn ($c) => [
                    'name' => $c->name,
                    'description' => $c->description,
                    'max_score' => $c->max_score,
                    'weight' => $c->weight,
                ])->all();

                foreach (array_values($criteriaSource) as $idx => $c) {
                    QualityScorecardCriterion::create([
                        'scorecard_id' => $newCard->id,
                        'sort_order' => $idx + 1,
                        'name' => $c['name'],
                        'description' => $c['description'] ?? null,
                        'max_score' => $c['max_score'],
                        'weight' => $c['weight'] ?? 1.0,
                    ]);
                }

                return $newCard->load('criteria');
            }

            $scorecard->update(array_filter([
                'name' => $payload['name'] ?? null,
                'description' => $payload['description'] ?? null,
                'passing_percentage' => $payload['passing_percentage'] ?? null,
                'is_default' => $payload['is_default'] ?? null,
                'is_active' => $payload['is_active'] ?? null,
            ], fn ($v) => $v !== null));

            if (isset($payload['criteria'])) {
                $scorecard->criteria()->delete();
                foreach (array_values($payload['criteria']) as $idx => $c) {
                    QualityScorecardCriterion::create([
                        'scorecard_id' => $scorecard->id,
                        'sort_order' => $idx + 1,
                        'name' => $c['name'],
                        'description' => $c['description'] ?? null,
                        'max_score' => $c['max_score'],
                        'weight' => $c['weight'] ?? 1.0,
                    ]);
                }
            }

            return $scorecard->fresh('criteria');
        });
    }

    /**
     * Phase 6: Quality Analytics (completely separate from call conversion rates).
     */
    public function getQualityOverview(User $actor, array $filters = []): array
    {
        $dates = $this->analyticsService->resolveDateRange($filters);

        $evalQuery = $this->scopeEvaluations(CallEvaluation::query(), $actor, $filters);
        if ($dates['start']) {
            $evalQuery->where('evaluated_at', '>=', $dates['start']);
        }
        if ($dates['end']) {
            $evalQuery->where('evaluated_at', '<=', $dates['end']);
        }

        $summary = (clone $evalQuery)->selectRaw('
            COUNT(*) as total_evaluated,
            AVG(percentage) as avg_quality_score,
            SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as passed_count,
            SUM(CASE WHEN percentage < passing_percentage THEN 1 ELSE 0 END) as below_target_count
        ', ['passed'])->first();

        $totalEvaluated = (int) ($summary->total_evaluated ?? 0);
        $passedCount = (int) ($summary->passed_count ?? 0);

        $evalIds = (clone $evalQuery)->pluck('id')->all();

        // Criterion-wise performance & common improvement areas
        $criterionPerformance = empty($evalIds) ? [] : CallEvaluationScore::whereIn('evaluation_id', $evalIds)
            ->groupBy('criterion_name')
            ->selectRaw('criterion_name, AVG((assigned_score / max_score) * 100) as avg_pct, COUNT(*) as samples')
            ->orderBy('avg_pct')
            ->get()
            ->map(fn ($r) => [
                'criterion_name' => $r->criterion_name,
                'average_percentage' => round((float) $r->avg_pct, 1),
                'samples' => (int) $r->samples,
            ])
            ->values()
            ->all();

        // Employee-wise quality scores
        $employeeQuality = empty($evalIds) ? [] : (clone $evalQuery)
            ->join('users', 'call_evaluations.employee_id', '=', 'users.id')
            ->groupBy('call_evaluations.employee_id', 'users.name', 'users.employee_code')
            ->selectRaw('
                call_evaluations.employee_id,
                users.name as employee_name,
                users.employee_code,
                COUNT(*) as evaluations_count,
                AVG(call_evaluations.percentage) as avg_score,
                SUM(CASE WHEN call_evaluations.status = ? THEN 1 ELSE 0 END) as passed_count
            ', ['passed'])
            ->get()
            ->map(fn ($r) => [
                'employee_id' => (int) $r->employee_id,
                'employee_name' => $r->employee_name,
                'employee_code' => $r->employee_code,
                'evaluations_count' => (int) $r->evaluations_count,
                'average_quality_score' => round((float) $r->avg_score, 1),
                'passing_percentage' => $r->evaluations_count > 0 ? round(($r->passed_count / $r->evaluations_count) * 100, 1) : 0.0,
            ])
            ->values()
            ->all();

        // Branch-wise quality scores (non-employees)
        $branchQuality = ($actor->isEmployee() || empty($evalIds)) ? [] : (clone $evalQuery)
            ->join('branches', 'call_evaluations.branch_id', '=', 'branches.id')
            ->groupBy('call_evaluations.branch_id', 'branches.name', 'branches.code')
            ->selectRaw('
                call_evaluations.branch_id,
                branches.name as branch_name,
                branches.code as branch_code,
                COUNT(*) as evaluations_count,
                AVG(call_evaluations.percentage) as avg_score
            ')
            ->get()
            ->map(fn ($r) => [
                'branch_id' => (int) $r->branch_id,
                'branch_name' => $r->branch_name,
                'branch_code' => $r->branch_code,
                'evaluations_count' => (int) $r->evaluations_count,
                'average_quality_score' => round((float) $r->avg_score, 1),
            ])
            ->values()
            ->all();

        // Dispute statistics
        $disputeQuery = $this->scopeDisputes(EvaluationDispute::query(), $actor, $filters);
        $disputeStats = $disputeQuery->groupBy('status')
            ->selectRaw('status, COUNT(*) as count')
            ->pluck('count', 'status');

        // Coaching completion rate
        $coachingQuery = $this->scopeCoaching(CoachingSession::query(), $actor, $filters);
        $coachingTotal = (clone $coachingQuery)->count();
        $coachingCompleted = (clone $coachingQuery)->where('status', 'completed')->count();

        return [
            'summary' => [
                'total_calls_evaluated' => $totalEvaluated,
                'average_quality_score' => $totalEvaluated > 0 ? round((float) $summary->avg_quality_score, 1) : null,
                'passing_percentage' => $totalEvaluated > 0 ? round(($passedCount / $totalEvaluated) * 100, 1) : 0.0,
                'below_target_evaluations' => (int) ($summary->below_target_count ?? 0),
                'coaching_total' => $coachingTotal,
                'coaching_completion_rate' => $coachingTotal > 0 ? round(($coachingCompleted / $coachingTotal) * 100, 1) : 0.0,
            ],
            'criterion_performance' => $criterionPerformance,
            'common_improvement_areas' => array_slice($criterionPerformance, 0, 3),
            'employee_quality' => $employeeQuality,
            'branch_quality' => $branchQuality,
            'dispute_stats' => $disputeStats,
        ];
    }

    public function scopeEvaluations(Builder $query, User $actor, array $filters = []): Builder
    {
        if ($actor->isSuperAdmin()) {
            if (!empty($filters['organization_id'])) {
                $query->where('call_evaluations.organization_id', (int) $filters['organization_id']);
            }
            if (!empty($filters['branch_id'])) {
                $query->where('call_evaluations.branch_id', (int) $filters['branch_id']);
            }
            return $query;
        }

        $query->where('call_evaluations.organization_id', $actor->organization_id)
            ->where('call_evaluations.branch_id', $actor->branch_id);

        if ($actor->isTeamLeader()) {
            $memberIds = $this->getTeamIds($actor);
            $query->whereIn('call_evaluations.employee_id', $memberIds);
        } elseif ($actor->isEmployee()) {
            $query->where('call_evaluations.employee_id', $actor->id);
        }

        return $query;
    }

    public function scopeDisputes(Builder $query, User $actor, array $filters = []): Builder
    {
        if ($actor->isSuperAdmin()) {
            return $query;
        }
        $query->where('organization_id', $actor->organization_id)
            ->where('branch_id', $actor->branch_id);

        if ($actor->isTeamLeader()) {
            $query->whereIn('employee_id', $this->getTeamIds($actor));
        } elseif ($actor->isEmployee()) {
            $query->where('employee_id', $actor->id);
        }
        return $query;
    }

    public function scopeCoaching(Builder $query, User $actor, array $filters = []): Builder
    {
        if ($actor->isSuperAdmin()) {
            return $query;
        }
        $query->where('organization_id', $actor->organization_id)
            ->where('branch_id', $actor->branch_id);

        if ($actor->isTeamLeader()) {
            $query->whereIn('employee_id', $this->getTeamIds($actor));
        } elseif ($actor->isEmployee()) {
            $query->where('employee_id', $actor->id);
        }
        return $query;
    }

    public function getTeamIds(User $teamLeader): array
    {
        $ids = User::where('branch_id', $teamLeader->branch_id)
            ->where('team_leader_id', $teamLeader->id)
            ->pluck('id')
            ->all();
        $ids[] = $teamLeader->id;
        return array_values(array_unique($ids));
    }
}
