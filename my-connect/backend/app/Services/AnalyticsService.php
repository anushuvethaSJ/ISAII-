<?php

namespace App\Services;

use App\Enums\LeadStatus;
use App\Enums\UserRole;
use App\Models\Branch;
use App\Models\Call;
use App\Models\EmployeeTarget;
use App\Models\Lead;
use App\Models\Organization;
use App\Models\Task;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

class AnalyticsService
{
    /**
     * Resolve effective date range [start, end] from request filters.
     *
     * @return array{start: ?Carbon, end: ?Carbon}
     */
    public function resolveDateRange(array $filters): array
    {
        $preset = $filters['preset'] ?? null;
        $now = now();

        if ($preset) {
            return match ($preset) {
                'today' => ['start' => $now->copy()->startOfDay(), 'end' => $now->copy()->endOfDay()],
                'yesterday' => ['start' => $now->copy()->subDay()->startOfDay(), 'end' => $now->copy()->subDay()->endOfDay()],
                'last_7_days' => ['start' => $now->copy()->subDays(6)->startOfDay(), 'end' => $now->copy()->endOfDay()],
                'last_30_days' => ['start' => $now->copy()->subDays(29)->startOfDay(), 'end' => $now->copy()->endOfDay()],
                'this_month' => ['start' => $now->copy()->startOfMonth(), 'end' => $now->copy()->endOfMonth()],
                default => ['start' => null, 'end' => null],
            };
        }

        $start = !empty($filters['start_date']) ? Carbon::parse($filters['start_date'])->startOfDay() : null;
        $end = !empty($filters['end_date']) ? Carbon::parse($filters['end_date'])->endOfDay() : null;

        return ['start' => $start, 'end' => $end];
    }

    /**
     * Phase 1: Centralized Analytics Dashboard KPIs.
     */
    public function getOverview(User $actor, array $filters = []): array
    {
        $dates = $this->resolveDateRange($filters);

        $leadQuery = $this->scopeLeads(Lead::query(), $actor, $filters);
        $this->applyDateFilter($leadQuery, 'created_at', $dates);

        $leadStats = (clone $leadQuery)
            ->selectRaw('
                COUNT(*) as total_leads,
                SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as new_leads,
                SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as assigned_leads,
                SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as converted_leads,
                SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as lost_leads
            ', [
                LeadStatus::NEW->value,
                LeadStatus::ASSIGNED->value,
                LeadStatus::CONVERTED->value,
                LeadStatus::LOST->value,
            ])
            ->first();

        $totalLeads = (int) ($leadStats->total_leads ?? 0);
        $convertedLeads = (int) ($leadStats->converted_leads ?? 0);

        $callQuery = $this->scopeCalls(Call::query(), $actor, $filters);
        $this->applyDateFilter($callQuery, 'created_at', $dates);

        $callStats = (clone $callQuery)
            ->selectRaw('
                COUNT(*) as total_calls,
                SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as connected_calls,
                SUM(CASE WHEN status IN (?, ?) THEN 1 ELSE 0 END) as missed_calls
            ', ['completed', 'missed', 'no_answer'])
            ->first();

        $taskQuery = $this->scopeTasks(Task::query(), $actor, $filters);
        $this->applyDateFilter($taskQuery, 'due_at', $dates);

        $nowStr = now()->toDateTimeString();
        $taskStats = (clone $taskQuery)
            ->selectRaw('
                SUM(CASE WHEN status IN (?, ?) AND due_at >= ? THEN 1 ELSE 0 END) as pending_follow_ups,
                SUM(CASE WHEN status IN (?, ?, ?) AND due_at < ? THEN 1 ELSE 0 END) as overdue_follow_ups,
                SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as completed_tasks
            ', ['pending', 'in_progress', $nowStr, 'pending', 'in_progress', 'overdue', $nowStr, 'completed'])
            ->first();

        return [
            'kpis' => [
                'total_leads' => $totalLeads,
                'new_leads' => (int) ($leadStats->new_leads ?? 0),
                'assigned_leads' => (int) ($leadStats->assigned_leads ?? 0),
                'converted_leads' => $convertedLeads,
                'lost_leads' => (int) ($leadStats->lost_leads ?? 0),
                'total_calls' => (int) ($callStats->total_calls ?? 0),
                'connected_calls' => (int) ($callStats->connected_calls ?? 0),
                'missed_calls' => (int) ($callStats->missed_calls ?? 0),
                'pending_follow_ups' => (int) ($taskStats->pending_follow_ups ?? 0),
                'overdue_follow_ups' => (int) ($taskStats->overdue_follow_ups ?? 0),
                'completed_tasks' => (int) ($taskStats->completed_tasks ?? 0),
                'lead_conversion_percentage' => $totalLeads > 0 ? round(($convertedLeads / $totalLeads) * 100, 1) : 0.0,
            ],
            'filters' => [
                'start_date' => $dates['start']?->toDateString(),
                'end_date' => $dates['end']?->toDateString(),
            ],
        ];
    }

    /**
     * Phase 2: Employee Performance Reports (efficient grouped queries, zero N+1).
     */
    public function getEmployeePerformance(User $actor, array $filters = []): array
    {
        $dates = $this->resolveDateRange($filters);
        $empQuery = $this->scopeEmployees(User::query(), $actor, $filters)
            ->with(['organization:id,organization_name,organization_code', 'branch:id,name,code']);

        if ($search = trim((string) ($filters['search'] ?? ''))) {
            $empQuery->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('employee_code', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%");
            });
        }

        $employees = $empQuery->get(['id', 'organization_id', 'branch_id', 'team_leader_id', 'employee_code', 'name', 'email', 'role', 'status']);
        $empIds = $employees->pluck('id')->all();

        if (empty($empIds)) {
            return [
                'data' => [],
                'meta' => ['total' => 0, 'current_page' => 1, 'last_page' => 1, 'per_page' => 15],
                'ranking_criteria' => 'Ranked by Converted Leads (desc), then Conversion Rate % (desc), then Connected Calls (desc). Employees with zero leads/calls appear after active performers.',
            ];
        }

        // Grouped Call metrics
        $callRows = Call::query()
            ->whereIn('employee_id', $empIds);
        $this->applyDateFilter($callRows, 'created_at', $dates);
        $callAgg = $callRows->groupBy('employee_id')
            ->selectRaw('
                employee_id,
                COUNT(*) as total_calls,
                SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as connected_calls,
                SUM(CASE WHEN status IN (?, ?) THEN 1 ELSE 0 END) as missed_calls,
                AVG(CASE WHEN status = ? AND duration_seconds > 0 THEN duration_seconds ELSE NULL END) as avg_duration
            ', ['completed', 'missed', 'no_answer', 'completed'])
            ->get()
            ->keyBy('employee_id');

        // Grouped Lead metrics
        $leadRows = Lead::query()
            ->whereIn('assigned_to', $empIds);
        $this->applyDateFilter($leadRows, 'created_at', $dates);
        $leadAgg = $leadRows->groupBy('assigned_to')
            ->selectRaw('
                assigned_to,
                COUNT(*) as assigned_leads,
                SUM(CASE WHEN status != ? AND status != ? THEN 1 ELSE 0 END) as contacted_leads,
                SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as converted_leads,
                SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as lost_leads
            ', [LeadStatus::NEW->value, LeadStatus::ASSIGNED->value, LeadStatus::CONVERTED->value, LeadStatus::LOST->value])
            ->get()
            ->keyBy('assigned_to');

        // Grouped Task / Follow-up metrics
        $taskRows = Task::query()
            ->whereIn('assigned_to', $empIds);
        $this->applyDateFilter($taskRows, 'due_at', $dates);
        $nowStr = now()->toDateTimeString();
        $taskAgg = $taskRows->groupBy('assigned_to')
            ->selectRaw('
                assigned_to,
                SUM(CASE WHEN status IN (?, ?) AND due_at >= ? THEN 1 ELSE 0 END) as pending_follow_ups,
                SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as completed_tasks,
                SUM(CASE WHEN status IN (?, ?, ?) AND due_at < ? THEN 1 ELSE 0 END) as overdue_follow_ups
            ', ['pending', 'in_progress', $nowStr, 'completed', 'pending', 'in_progress', 'overdue', $nowStr])
            ->get()
            ->keyBy('assigned_to');

        $rows = $employees->map(function (User $emp) use ($callAgg, $leadAgg, $taskAgg) {
            $c = $callAgg->get($emp->id);
            $l = $leadAgg->get($emp->id);
            $t = $taskAgg->get($emp->id);

            $assignedLeads = (int) ($l->assigned_leads ?? 0);
            $convertedLeads = (int) ($l->converted_leads ?? 0);
            $totalCalls = (int) ($c->total_calls ?? 0);
            $connectedCalls = (int) ($c->connected_calls ?? 0);

            return [
                'employee_id' => $emp->id,
                'employee_code' => $emp->employee_code,
                'name' => $emp->name,
                'email' => $emp->email,
                'role' => $emp->role->value,
                'status' => $emp->status->value,
                'organization' => $emp->organization?->organization_name,
                'branch' => $emp->branch?->name,
                'total_calls' => $totalCalls,
                'connected_calls' => $connectedCalls,
                'missed_calls' => (int) ($c->missed_calls ?? 0),
                'assigned_leads' => $assignedLeads,
                'leads_contacted' => (int) ($l->contacted_leads ?? 0),
                'converted_leads' => $convertedLeads,
                'lost_leads' => (int) ($l->lost_leads ?? 0),
                'pending_follow_ups' => (int) ($t->pending_follow_ups ?? 0),
                'completed_follow_ups' => (int) ($t->completed_tasks ?? 0),
                'overdue_follow_ups' => (int) ($t->overdue_follow_ups ?? 0),
                'tasks_completed' => (int) ($t->completed_tasks ?? 0),
                'avg_call_duration_seconds' => $c && $c->avg_duration !== null ? round((float) $c->avg_duration, 1) : null,
                'conversion_percentage' => $assignedLeads > 0 ? round(($convertedLeads / $assignedLeads) * 100, 1) : 0.0,
                'has_activity' => ($totalCalls > 0 || $assignedLeads > 0),
            ];
        });

        // Sorting
        $sortBy = $filters['sort_by'] ?? 'rank';
        $sortDir = strtolower((string) ($filters['sort_dir'] ?? 'desc')) === 'asc' ? 'asc' : 'desc';

        $sorted = $rows->sort(function ($a, $b) use ($sortBy, $sortDir) {
            if ($sortBy === 'calls') {
                return $sortDir === 'asc' ? $a['total_calls'] <=> $b['total_calls'] : $b['total_calls'] <=> $a['total_calls'];
            }
            if ($sortBy === 'conversions') {
                return $sortDir === 'asc' ? $a['converted_leads'] <=> $b['converted_leads'] : $b['converted_leads'] <=> $a['converted_leads'];
            }
            if ($sortBy === 'conversion_rate') {
                return $sortDir === 'asc' ? $a['conversion_percentage'] <=> $b['conversion_percentage'] : $b['conversion_percentage'] <=> $a['conversion_percentage'];
            }
            // Transparent default ranking: active performers first, then converted_leads, conversion_percentage, connected_calls
            return [$b['has_activity'], $b['converted_leads'], $b['conversion_percentage'], $b['connected_calls']]
                <=> [$a['has_activity'], $a['converted_leads'], $a['conversion_percentage'], $a['connected_calls']];
        })->values();

        // Assign rank (null for zero-activity employees so ranking is fair & transparent)
        $rankCounter = 1;
        $ranked = $sorted->map(function ($row) use (&$rankCounter) {
            $row['rank'] = $row['has_activity'] ? $rankCounter++ : null;
            return $row;
        });

        $perPage = min(100, max(1, (int) ($filters['per_page'] ?? 15)));
        $page = max(1, (int) ($filters['page'] ?? 1));
        $total = $ranked->count();
        $lastPage = max(1, (int) ceil($total / $perPage));
        $sliced = $ranked->slice(($page - 1) * $perPage, $perPage)->values()->all();

        return [
            'data' => $sliced,
            'meta' => [
                'total' => $total,
                'current_page' => $page,
                'last_page' => $lastPage,
                'per_page' => $perPage,
            ],
            'ranking_criteria' => 'Ranked by Converted Leads, then Conversion Rate %, then Connected Calls. Employees with zero activity are unranked.',
        ];
    }

    /**
     * Phase 3: Team Leader Performance + Target vs Achievement (only real DB targets).
     */
    public function getTeamPerformance(User $actor, array $filters = []): array
    {
        $dates = $this->resolveDateRange($filters);

        $tlQuery = User::query()->where('role', UserRole::TEAM_LEADER->value);
        if ($actor->isSuperAdmin()) {
            if (!empty($filters['organization_id'])) {
                $tlQuery->where('organization_id', (int) $filters['organization_id']);
            }
            if (!empty($filters['branch_id'])) {
                $tlQuery->where('branch_id', (int) $filters['branch_id']);
            }
        } elseif ($actor->isBranchAdmin()) {
            $tlQuery->where('organization_id', $actor->organization_id)
                ->where('branch_id', $actor->branch_id);
        } elseif ($actor->isTeamLeader()) {
            $tlQuery->where('id', $actor->id);
        } else {
            return ['teams' => [], 'member_comparison' => [], 'targets' => []];
        }

        $teamLeaders = $tlQuery->with(['branch:id,name,code'])->get(['id', 'organization_id', 'branch_id', 'name', 'employee_code', 'status']);

        $teams = [];
        $allMemberIds = [];

        foreach ($teamLeaders as $tl) {
            $members = User::query()
                ->where('branch_id', $tl->branch_id)
                ->where(function ($q) use ($tl) {
                    $q->where('team_leader_id', $tl->id)->orWhere('id', $tl->id);
                })
                ->get(['id', 'status']);

            $memberIds = $members->pluck('id')->all();
            $allMemberIds = array_merge($allMemberIds, $memberIds);

            $callQ = Call::query()->whereIn('employee_id', $memberIds);
            $this->applyDateFilter($callQ, 'created_at', $dates);
            $callStats = $callQ->selectRaw('COUNT(*) as total, SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as connected', ['completed'])->first();

            $leadQ = Lead::query()->whereIn('assigned_to', $memberIds);
            $this->applyDateFilter($leadQ, 'created_at', $dates);
            $leadStats = $leadQ->selectRaw('COUNT(*) as total, SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as converted', [LeadStatus::CONVERTED->value])->first();

            $taskQ = Task::query()->whereIn('assigned_to', $memberIds);
            $this->applyDateFilter($taskQ, 'due_at', $dates);
            $taskStats = $taskQ->selectRaw('COUNT(*) as total, SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as completed', ['completed'])->first();

            $totalLeads = (int) ($leadStats->total ?? 0);
            $convertedLeads = (int) ($leadStats->converted ?? 0);
            $totalTasks = (int) ($taskStats->total ?? 0);
            $completedTasks = (int) ($taskStats->completed ?? 0);

            $teams[] = [
                'team_leader_id' => $tl->id,
                'team_leader_name' => $tl->name,
                'team_leader_code' => $tl->employee_code,
                'branch' => $tl->branch?->name,
                'total_team_members' => $members->count(),
                'active_team_members' => $members->where('status.value', 'active')->count(),
                'team_calls' => (int) ($callStats->total ?? 0),
                'team_connected_calls' => (int) ($callStats->connected ?? 0),
                'team_leads' => $totalLeads,
                'team_conversions' => $convertedLeads,
                'team_follow_up_completion_percentage' => $totalTasks > 0 ? round(($completedTasks / $totalTasks) * 100, 1) : 0.0,
                'team_conversion_percentage' => $totalLeads > 0 ? round(($convertedLeads / $totalLeads) * 100, 1) : 0.0,
            ];
        }

        $memberComparison = $this->getEmployeePerformance($actor, array_merge($filters, ['per_page' => 50]))['data'];

        // Actual DB targets only (never invented)
        $targets = [];
        $uniqueMemberIds = array_values(array_unique($allMemberIds));
        if (!empty($uniqueMemberIds)) {
            $targetRows = EmployeeTarget::with('employee:id,name,employee_code')
                ->whereIn('employee_id', $uniqueMemberIds)
                ->orderByDesc('period_start')
                ->limit(50)
                ->get();

            foreach ($targetRows as $t) {
                $actualCalls = Call::where('employee_id', $t->employee_id)
                    ->whereBetween('created_at', [$t->period_start->startOfDay(), $t->period_end->endOfDay()])
                    ->count();
                $actualConversions = Lead::where('assigned_to', $t->employee_id)
                    ->where('status', LeadStatus::CONVERTED->value)
                    ->whereBetween('created_at', [$t->period_start->startOfDay(), $t->period_end->endOfDay()])
                    ->count();

                $targets[] = [
                    'id' => $t->id,
                    'employee_id' => $t->employee_id,
                    'employee_name' => $t->employee?->name,
                    'employee_code' => $t->employee?->employee_code,
                    'period_start' => $t->period_start->format('Y-m-d'),
                    'period_end' => $t->period_end->format('Y-m-d'),
                    'target_calls' => $t->target_calls,
                    'actual_calls' => $actualCalls,
                    'calls_achievement_pct' => $t->target_calls > 0 ? round(($actualCalls / $t->target_calls) * 100, 1) : 0.0,
                    'target_conversions' => $t->target_conversions,
                    'actual_conversions' => $actualConversions,
                    'conversions_achievement_pct' => $t->target_conversions > 0 ? round(($actualConversions / $t->target_conversions) * 100, 1) : 0.0,
                ];
            }
        }

        return [
            'teams' => $teams,
            'member_comparison' => $memberComparison,
            'targets' => $targets,
        ];
    }

    /**
     * Phase 4: Organization & Branch Analytics.
     */
    public function getBranchAndOrgPerformance(User $actor, array $filters = []): array
    {
        $dates = $this->resolveDateRange($filters);

        $orgQuery = Organization::query();
        $branchQuery = Branch::query()->with('organization:id,organization_name,organization_code');

        if ($actor->isSuperAdmin()) {
            if (!empty($filters['organization_id'])) {
                $orgQuery->where('id', (int) $filters['organization_id']);
                $branchQuery->where('organization_id', (int) $filters['organization_id']);
            }
            if (!empty($filters['branch_id'])) {
                $branchQuery->where('id', (int) $filters['branch_id']);
            }
        } elseif ($actor->isBranchAdmin() || $actor->isTeamLeader()) {
            $orgQuery->where('id', $actor->organization_id);
            $branchQuery->where('id', $actor->branch_id);
        } else {
            return ['organizations' => [], 'branches' => []];
        }

        $branches = $branchQuery->get(['id', 'organization_id', 'name', 'code', 'city', 'status']);
        $branchIds = $branches->pluck('id')->all();

        $empCounts = empty($branchIds) ? collect() : User::whereIn('branch_id', $branchIds)->where('role', '!=', 'super_admin')
            ->groupBy('branch_id')
            ->selectRaw('branch_id, COUNT(*) as total_employees')
            ->pluck('total_employees', 'branch_id');

        $leadQuery = Lead::whereIn('branch_id', $branchIds ?: [0]);
        $this->applyDateFilter($leadQuery, 'created_at', $dates);
        $leadAgg = $leadQuery->groupBy('branch_id')
            ->selectRaw('branch_id, COUNT(*) as total_leads, SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as converted_leads', [LeadStatus::CONVERTED->value])
            ->get()
            ->keyBy('branch_id');

        $callQuery = Call::whereIn('branch_id', $branchIds ?: [0]);
        $this->applyDateFilter($callQuery, 'created_at', $dates);
        $callAgg = $callQuery->groupBy('branch_id')
            ->selectRaw('branch_id, COUNT(*) as total_calls, SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as connected_calls', ['completed'])
            ->get()
            ->keyBy('branch_id');

        $branchRows = $branches->map(function (Branch $b) use ($empCounts, $leadAgg, $callAgg) {
            $l = $leadAgg->get($b->id);
            $c = $callAgg->get($b->id);
            $totalLeads = (int) ($l->total_leads ?? 0);
            $converted = (int) ($l->converted_leads ?? 0);

            return [
                'branch_id' => $b->id,
                'branch_name' => $b->name,
                'branch_code' => $b->code,
                'city' => $b->city,
                'status' => $b->status,
                'organization_id' => $b->organization_id,
                'organization_name' => $b->organization?->organization_name,
                'employees_count' => (int) ($empCounts[$b->id] ?? 0),
                'total_leads' => $totalLeads,
                'converted_leads' => $converted,
                'conversion_percentage' => $totalLeads > 0 ? round(($converted / $totalLeads) * 100, 1) : 0.0,
                'total_calls' => (int) ($c->total_calls ?? 0),
                'connected_calls' => (int) ($c->connected_calls ?? 0),
            ];
        })->values()->all();

        // Roll up by organization
        $orgs = $orgQuery->get(['id', 'organization_name', 'organization_code', 'status']);
        $orgRows = $orgs->map(function (Organization $o) use ($branchRows) {
            $orgBranches = collect($branchRows)->where('organization_id', $o->id);
            $totalLeads = $orgBranches->sum('total_leads');
            $converted = $orgBranches->sum('converted_leads');
            return [
                'organization_id' => $o->id,
                'organization_name' => $o->organization_name,
                'organization_code' => $o->organization_code,
                'status' => $o->status,
                'branches_count' => $orgBranches->count(),
                'employees_count' => $orgBranches->sum('employees_count'),
                'total_leads' => $totalLeads,
                'converted_leads' => $converted,
                'conversion_percentage' => $totalLeads > 0 ? round(($converted / $totalLeads) * 100, 1) : 0.0,
                'total_calls' => $orgBranches->sum('total_calls'),
                'connected_calls' => $orgBranches->sum('connected_calls'),
            ];
        })->values()->all();

        return [
            'organizations' => $orgRows,
            'branches' => $branchRows,
        ];
    }

    /**
     * Phase 5: Lead Conversion Analytics.
     */
    public function getLeadAnalytics(User $actor, array $filters = []): array
    {
        $dates = $this->resolveDateRange($filters);
        $base = $this->scopeLeads(Lead::query(), $actor, $filters);
        $this->applyDateFilter($base, 'created_at', $dates);

        $statusDistribution = (clone $base)
            ->groupBy('status')
            ->selectRaw('status, COUNT(*) as count')
            ->get()
            ->map(fn ($r) => ['status' => $r->status->value ?? $r->status, 'count' => (int) $r->count])
            ->values()
            ->all();

        $sourceAnalysis = (clone $base)
            ->groupBy('source')
            ->selectRaw('source, COUNT(*) as total, SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as converted', [LeadStatus::CONVERTED->value])
            ->get()
            ->map(fn ($r) => [
                'source' => $r->source,
                'total' => (int) $r->total,
                'converted' => (int) $r->converted,
                'conversion_percentage' => $r->total > 0 ? round(($r->converted / $r->total) * 100, 1) : 0.0,
            ])
            ->values()
            ->all();

        $dateTrends = (clone $base)
            ->selectRaw('DATE(created_at) as date, COUNT(*) as total_leads, SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as converted_leads', [LeadStatus::CONVERTED->value])
            ->groupBy(DB::raw('DATE(created_at)'))
            ->orderBy('date')
            ->get()
            ->map(fn ($r) => [
                'date' => $r->date,
                'total_leads' => (int) $r->total_leads,
                'converted_leads' => (int) $r->converted_leads,
            ])
            ->values()
            ->all();

        $convertedCount = (clone $base)->where('status', LeadStatus::CONVERTED->value)->count();
        $lostCount = (clone $base)->where('status', LeadStatus::LOST->value)->count();
        $assignedCount = (clone $base)->whereNotNull('assigned_to')->count();
        $unassignedCount = (clone $base)->whereNull('assigned_to')->count();

        $branchComparison = $actor->isEmployee()
            ? []
            : $this->getBranchAndOrgPerformance($actor, $filters)['branches'];

        return [
            'status_distribution' => $statusDistribution,
            'source_analysis' => $sourceAnalysis,
            'converted_vs_lost' => [
                'converted' => $convertedCount,
                'lost' => $lostCount,
            ],
            'assignment_summary' => [
                'assigned' => $assignedCount,
                'unassigned' => $unassignedCount,
            ],
            'date_trends' => $dateTrends,
            'branch_comparison' => $branchComparison,
        ];
    }

    /**
     * Phase 6: Call Analytics (strictly excludes recording_url, storage paths, and raw payloads).
     */
    public function getCallAnalytics(User $actor, array $filters = []): array
    {
        $dates = $this->resolveDateRange($filters);
        $base = $this->scopeCalls(Call::query(), $actor, $filters);
        $this->applyDateFilter($base, 'created_at', $dates);

        $summary = (clone $base)
            ->selectRaw('
                COUNT(*) as total_calls,
                SUM(CASE WHEN direction = ? THEN 1 ELSE 0 END) as outbound_calls,
                SUM(CASE WHEN direction = ? THEN 1 ELSE 0 END) as inbound_calls,
                SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as connected_calls,
                SUM(CASE WHEN status IN (?, ?) THEN 1 ELSE 0 END) as missed_calls,
                SUM(CASE WHEN status IN (?, ?) THEN 1 ELSE 0 END) as failed_calls,
                AVG(CASE WHEN status = ? AND duration_seconds > 0 THEN duration_seconds ELSE NULL END) as avg_duration
            ', ['outbound', 'inbound', 'completed', 'missed', 'no_answer', 'failed', 'busy', 'completed'])
            ->first();

        $dateVolume = (clone $base)
            ->selectRaw('
                DATE(created_at) as date,
                COUNT(*) as total_calls,
                SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as connected_calls,
                AVG(CASE WHEN status = ? AND duration_seconds > 0 THEN duration_seconds ELSE NULL END) as avg_duration
            ', ['completed', 'completed'])
            ->groupBy(DB::raw('DATE(created_at)'))
            ->orderBy('date')
            ->get()
            ->map(fn ($r) => [
                'date' => $r->date,
                'total_calls' => (int) $r->total_calls,
                'connected_calls' => (int) $r->connected_calls,
                'avg_duration_seconds' => $r->avg_duration !== null ? round((float) $r->avg_duration, 1) : 0.0,
            ])
            ->values()
            ->all();

        $dispositions = (clone $base)
            ->whereNotNull('disposition')
            ->where('disposition', '!=', '')
            ->groupBy('disposition')
            ->selectRaw('disposition, COUNT(*) as count')
            ->get()
            ->map(fn ($r) => ['disposition' => $r->disposition, 'count' => (int) $r->count])
            ->values()
            ->all();

        return [
            'summary' => [
                'total_calls' => (int) ($summary->total_calls ?? 0),
                'outbound_calls' => (int) ($summary->outbound_calls ?? 0),
                'inbound_calls' => (int) ($summary->inbound_calls ?? 0),
                'connected_calls' => (int) ($summary->connected_calls ?? 0),
                'missed_calls' => (int) ($summary->missed_calls ?? 0),
                'failed_calls' => (int) ($summary->failed_calls ?? 0),
                'avg_duration_seconds' => $summary && $summary->avg_duration !== null ? round((float) $summary->avg_duration, 1) : null,
            ],
            'date_volume' => $dateVolume,
            'disposition_distribution' => $dispositions,
        ];
    }

    /**
     * Follow-up & Task Analytics.
     */
    public function getFollowUpAnalytics(User $actor, array $filters = []): array
    {
        $dates = $this->resolveDateRange($filters);
        $base = $this->scopeTasks(Task::query(), $actor, $filters);
        $this->applyDateFilter($base, 'due_at', $dates);

        $nowStr = now()->toDateTimeString();
        $summary = (clone $base)
            ->selectRaw('
                COUNT(*) as total_tasks,
                SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as completed_tasks,
                SUM(CASE WHEN status IN (?, ?) AND due_at >= ? THEN 1 ELSE 0 END) as pending_follow_ups,
                SUM(CASE WHEN status IN (?, ?, ?) AND due_at < ? THEN 1 ELSE 0 END) as overdue_follow_ups,
                SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as cancelled_tasks
            ', ['completed', 'pending', 'in_progress', $nowStr, 'pending', 'in_progress', 'overdue', $nowStr, 'cancelled'])
            ->first();

        $byType = (clone $base)
            ->groupBy('type')
            ->selectRaw('type, COUNT(*) as total, SUM(CASE WHEN status = ? THEN 1 ELSE 0 END) as completed', ['completed'])
            ->get()
            ->map(fn ($r) => [
                'type' => $r->type,
                'total' => (int) $r->total,
                'completed' => (int) $r->completed,
            ])
            ->values()
            ->all();

        $total = (int) ($summary->total_tasks ?? 0);
        $completed = (int) ($summary->completed_tasks ?? 0);

        return [
            'summary' => [
                'total_tasks' => $total,
                'completed_tasks' => $completed,
                'pending_follow_ups' => (int) ($summary->pending_follow_ups ?? 0),
                'overdue_follow_ups' => (int) ($summary->overdue_follow_ups ?? 0),
                'cancelled_tasks' => (int) ($summary->cancelled_tasks ?? 0),
                'completion_percentage' => $total > 0 ? round(($completed / $total) * 100, 1) : 0.0,
            ],
            'by_type' => $byType,
        ];
    }

    // ------------------------------------------------------------------
    // DB-LEVEL RBAC SCOPING HELPERS
    // ------------------------------------------------------------------

    protected function scopeLeads(Builder $query, User $actor, array $filters): Builder
    {
        if ($actor->isSuperAdmin()) {
            if (!empty($filters['organization_id'])) {
                $query->where('organization_id', (int) $filters['organization_id']);
            }
            if (!empty($filters['branch_id'])) {
                $query->where('branch_id', (int) $filters['branch_id']);
            }
            return $query;
        }

        $query->where('organization_id', $actor->organization_id)
            ->where('branch_id', $actor->branch_id);

        if ($actor->isTeamLeader()) {
            $memberIds = $this->getTeamMemberIds($actor);
            $query->whereIn('assigned_to', $memberIds);
        } elseif ($actor->isEmployee()) {
            $query->where('assigned_to', $actor->id);
        }

        return $query;
    }

    protected function scopeCalls(Builder $query, User $actor, array $filters): Builder
    {
        if ($actor->isSuperAdmin()) {
            if (!empty($filters['organization_id'])) {
                $query->where('organization_id', (int) $filters['organization_id']);
            }
            if (!empty($filters['branch_id'])) {
                $query->where('branch_id', (int) $filters['branch_id']);
            }
            return $query;
        }

        $query->where('organization_id', $actor->organization_id)
            ->where('branch_id', $actor->branch_id);

        if ($actor->isTeamLeader()) {
            $memberIds = $this->getTeamMemberIds($actor);
            $query->whereIn('employee_id', $memberIds);
        } elseif ($actor->isEmployee()) {
            $query->where('employee_id', $actor->id);
        }

        return $query;
    }

    protected function scopeTasks(Builder $query, User $actor, array $filters): Builder
    {
        if ($actor->isSuperAdmin()) {
            if (!empty($filters['organization_id'])) {
                $query->where('organization_id', (int) $filters['organization_id']);
            }
            if (!empty($filters['branch_id'])) {
                $query->where('branch_id', (int) $filters['branch_id']);
            }
            return $query;
        }

        $query->where('organization_id', $actor->organization_id)
            ->where('branch_id', $actor->branch_id);

        if ($actor->isTeamLeader()) {
            $memberIds = $this->getTeamMemberIds($actor);
            $query->whereIn('assigned_to', $memberIds);
        } elseif ($actor->isEmployee()) {
            $query->where('assigned_to', $actor->id);
        }

        return $query;
    }

    protected function scopeEmployees(Builder $query, User $actor, array $filters): Builder
    {
        $query->where('role', '!=', UserRole::SUPER_ADMIN->value);

        if ($actor->isSuperAdmin()) {
            if (!empty($filters['organization_id'])) {
                $query->where('organization_id', (int) $filters['organization_id']);
            }
            if (!empty($filters['branch_id'])) {
                $query->where('branch_id', (int) $filters['branch_id']);
            }
            return $query;
        }

        $query->where('organization_id', $actor->organization_id)
            ->where('branch_id', $actor->branch_id);

        if ($actor->isTeamLeader()) {
            $memberIds = $this->getTeamMemberIds($actor);
            $query->whereIn('id', $memberIds);
        } elseif ($actor->isEmployee()) {
            $query->where('id', $actor->id);
        }

        return $query;
    }

    /**
     * @return array<int, int>
     */
    protected function getTeamMemberIds(User $teamLeader): array
    {
        $ids = User::where('branch_id', $teamLeader->branch_id)
            ->where('team_leader_id', $teamLeader->id)
            ->pluck('id')
            ->all();

        $ids[] = $teamLeader->id;
        return array_values(array_unique($ids));
    }

    protected function applyDateFilter(Builder $query, string $column, array $dates): void
    {
        if ($dates['start']) {
            $query->where($column, '>=', $dates['start']);
        }
        if ($dates['end']) {
            $query->where($column, '<=', $dates['end']);
        }
    }
}
