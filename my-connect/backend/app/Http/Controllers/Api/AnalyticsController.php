<?php

namespace App\Http\Controllers\Api;

use App\Http\Requests\Analytics\AnalyticsFilterRequest;
use App\Models\EmployeeTarget;
use App\Models\User;
use App\Services\AnalyticsService;
use App\Services\AuditService;
use App\Services\ReportExportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class AnalyticsController extends BaseApiController
{
    public function __construct(
        protected AnalyticsService $analyticsService,
        protected ReportExportService $exportService,
        protected AuditService $auditService
    ) {}

    public function overview(AnalyticsFilterRequest $request): JsonResponse
    {
        if ($denied = $this->guardCrossScopeAttempt($request)) {
            return $denied;
        }
        $data = $this->analyticsService->getOverview($request->user(), $request->validated());
        return $this->sendResponse($data, 'Analytics overview retrieved successfully.');
    }

    public function employees(AnalyticsFilterRequest $request): JsonResponse
    {
        if ($denied = $this->guardCrossScopeAttempt($request)) {
            return $denied;
        }
        $data = $this->analyticsService->getEmployeePerformance($request->user(), $request->validated());
        return $this->sendResponse($data, 'Employee performance analytics retrieved successfully.');
    }

    public function teams(AnalyticsFilterRequest $request): JsonResponse
    {
        $actor = $request->user();
        if ($actor->isEmployee()) {
            return $this->sendError('Employees cannot access team performance reports.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
        }
        if ($denied = $this->guardCrossScopeAttempt($request)) {
            return $denied;
        }
        $data = $this->analyticsService->getTeamPerformance($actor, $request->validated());
        return $this->sendResponse($data, 'Team performance analytics retrieved successfully.');
    }

    public function branches(AnalyticsFilterRequest $request): JsonResponse
    {
        $actor = $request->user();
        if ($actor->isEmployee()) {
            return $this->sendError('Employees cannot access branch or organization analytics.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
        }
        if ($denied = $this->guardCrossScopeAttempt($request)) {
            return $denied;
        }
        $data = $this->analyticsService->getBranchAndOrgPerformance($actor, $request->validated());
        return $this->sendResponse($data, 'Branch and organization analytics retrieved successfully.');
    }

    public function leads(AnalyticsFilterRequest $request): JsonResponse
    {
        if ($denied = $this->guardCrossScopeAttempt($request)) {
            return $denied;
        }
        $data = $this->analyticsService->getLeadAnalytics($request->user(), $request->validated());
        return $this->sendResponse($data, 'Lead conversion analytics retrieved successfully.');
    }

    public function calls(AnalyticsFilterRequest $request): JsonResponse
    {
        if ($denied = $this->guardCrossScopeAttempt($request)) {
            return $denied;
        }
        $data = $this->analyticsService->getCallAnalytics($request->user(), $request->validated());
        return $this->sendResponse($data, 'Call analytics retrieved successfully.');
    }

    public function followUps(AnalyticsFilterRequest $request): JsonResponse
    {
        if ($denied = $this->guardCrossScopeAttempt($request)) {
            return $denied;
        }
        $data = $this->analyticsService->getFollowUpAnalytics($request->user(), $request->validated());
        return $this->sendResponse($data, 'Follow-up and task analytics retrieved successfully.');
    }

    /**
     * Create/assign an employee performance target (Super Admin, Branch Admin, Team Leader).
     * POST /api/v1/analytics/targets
     */
    public function storeTarget(Request $request): JsonResponse
    {
        $actor = $request->user();
        if ($actor->isEmployee()) {
            return $this->sendError('Employees cannot set targets.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
        }

        $validated = $request->validate([
            'employee_id' => ['required', 'integer', 'exists:users,id'],
            'period_start' => ['required', 'date'],
            'period_end' => ['required', 'date', 'after_or_equal:period_start'],
            'target_calls' => ['required', 'integer', 'min:0'],
            'target_conversions' => ['required', 'integer', 'min:0'],
        ]);

        $emp = User::findOrFail($validated['employee_id']);
        if (!$actor->isSuperAdmin()) {
            if ((int) $emp->organization_id !== (int) $actor->organization_id || (int) $emp->branch_id !== (int) $actor->branch_id) {
                return $this->sendError('Cannot set target for an employee outside your branch.', [], Response::HTTP_FORBIDDEN, 'BRANCH_ISOLATION');
            }
            if ($actor->isTeamLeader() && (int) $emp->team_leader_id !== $actor->id && (int) $emp->id !== $actor->id) {
                return $this->sendError('Team Leader can only set targets for their own team members.', [], Response::HTTP_FORBIDDEN, 'TEAM_ISOLATION');
            }
        }

        $target = EmployeeTarget::create([
            'organization_id' => $emp->organization_id,
            'branch_id' => $emp->branch_id,
            'employee_id' => $emp->id,
            'created_by' => $actor->id,
            'period_start' => $validated['period_start'],
            'period_end' => $validated['period_end'],
            'target_calls' => $validated['target_calls'],
            'target_conversions' => $validated['target_conversions'],
        ]);

        $this->auditService->log($actor, 'employee_target_created', $request, [
            'target_id' => $target->id,
            'employee_id' => $emp->id,
        ]);

        return $this->sendResponse($target, 'Employee target saved successfully.', Response::HTTP_CREATED);
    }

    /**
     * Export RBAC-scoped report as PDF or XLSX.
     * GET /api/v1/analytics/exports/{reportType}
     */
    public function export(AnalyticsFilterRequest $request, string $reportType): Response
    {
        $actor = $request->user();

        if (!in_array($reportType, ReportExportService::VALID_REPORT_TYPES, true)) {
            return $this->sendError('Invalid report type.', [], Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_REPORT_TYPE');
        }

        if ($denied = $this->guardCrossScopeAttempt($request)) {
            return $denied;
        }

        // Role restrictions per report type
        if ($reportType === 'organization' && !$actor->isSuperAdmin()) {
            return $this->sendError('Only Super Admin can export organization-wide reports.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
        }
        if ($reportType === 'branch' && $actor->isEmployee()) {
            return $this->sendError('Employees cannot export branch reports.', [], Response::HTTP_FORBIDDEN, 'FORBIDDEN_ROLE');
        }

        $format = $request->validated()['format'] ?? 'xlsx';
        $dataset = $this->exportService->buildReportDataset($actor, $reportType, $request->validated());

        $this->auditService->log($actor, 'analytics_report_exported', $request, [
            'report_type' => $reportType,
            'format' => $format,
        ]);

        $filename = "myconnect-{$reportType}-" . now()->format('Ymd-His') . ".{$format}";

        if ($format === 'pdf') {
            $binary = $this->exportService->renderPdf($dataset);
            return response($binary, Response::HTTP_OK, [
                'Content-Type' => 'application/pdf',
                'Content-Disposition' => "attachment; filename=\"{$filename}\"",
                'Cache-Control' => 'no-store, private',
            ]);
        }

        $binary = $this->exportService->renderXlsx($dataset);
        return response($binary, Response::HTTP_OK, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'Cache-Control' => 'no-store, private',
        ]);
    }

    /**
     * Reject explicit attempts by non-Super-Admin users to query another organization or branch.
     */
    protected function guardCrossScopeAttempt(AnalyticsFilterRequest $request): ?JsonResponse
    {
        $actor = $request->user();
        if ($actor->isSuperAdmin()) {
            return null;
        }

        $reqOrg = $request->query('organization_id');
        $reqBranch = $request->query('branch_id');

        if ($reqOrg !== null && (int) $reqOrg !== (int) $actor->organization_id) {
            return $this->sendError('Access Denied: Cross-organization analytics access is forbidden.', [], Response::HTTP_FORBIDDEN, 'ORGANIZATION_ISOLATION');
        }
        if ($reqBranch !== null && (int) $reqBranch !== (int) $actor->branch_id) {
            return $this->sendError('Access Denied: Cross-branch analytics access is forbidden.', [], Response::HTTP_FORBIDDEN, 'BRANCH_ISOLATION');
        }

        return null;
    }
}
