<?php

namespace App\Http\Controllers\Api;

use App\Enums\LeadStatus;
use App\Models\Call;
use App\Models\Lead;
use App\Models\Task;
use App\Models\TelephonySetting;
use App\Models\User;
use App\Services\AuditService;
use App\Services\Integrations\Storage\PrivateRecordingStorageService;
use App\Services\Integrations\Telephony\TelephonyNotConfiguredException;
use App\Services\Integrations\Telephony\TelephonyProviderFactory;
use App\Services\LeadActivityService;
use App\Services\NotificationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class CallController extends BaseApiController
{
    public function __construct(
        protected TelephonyProviderFactory $providerFactory,
        protected LeadActivityService $activityService,
        protected AuditService $auditService,
        protected PrivateRecordingStorageService $recordingStorage,
        protected NotificationService $notificationService
    ) {}

    /**
     * List call logs scoped by RBAC.
     * GET /api/v1/calls
     */
    public function index(Request $request): JsonResponse
    {
        $actor = $request->user();

        $query = Call::query()->with([
            'organization:id,organization_name,organization_code',
            'branch:id,name,code',
            'employee:id,name,email,employee_code',
            'customer:id,customer_code,name,phone',
            'lead:id,lead_code,title,status',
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
            $query->where('employee_id', $actor->id);
        }

        if ($leadId = $request->query('lead_id')) {
            $query->where('lead_id', (int) $leadId);
        }

        if ($direction = $request->query('direction')) {
            if (in_array($direction, ['outbound', 'inbound'], true)) {
                $query->where('direction', $direction);
            }
        }

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('call_code', 'like', "%{$search}%")
                    ->orWhere('customer_phone', 'like', "%{$search}%")
                    ->orWhere('agent_phone', 'like', "%{$search}%");
            });
        }

        $perPage = min(100, max(1, (int) $request->query('per_page', 15)));
        return $this->sendResponse($query->orderByDesc('id')->paginate($perPage), 'Calls retrieved successfully.');
    }

    /**
     * Initiate an outbound click-to-call session for an assigned lead.
     * POST /api/v1/calls/outbound
     */
    public function initiateOutbound(Request $request): JsonResponse
    {
        $actor = $request->user();

        $validated = $request->validate([
            'lead_id' => ['required', 'integer', 'exists:leads,id'],
            'agent_phone' => ['nullable', 'string', 'min:7', 'max:30'],
        ]);

        $lead = Lead::with('customer')->findOrFail($validated['lead_id']);

        // RBAC & Ownership checks
        if (!$actor->isSuperAdmin()) {
            if ((int) $lead->organization_id !== (int) $actor->organization_id || (int) $lead->branch_id !== (int) $actor->branch_id) {
                return $this->sendError('Access Denied: Lead belongs to another branch.', [], Response::HTTP_FORBIDDEN, 'BRANCH_ISOLATION');
            }
            if ($actor->isEmployee() && (int) $lead->assigned_to !== $actor->id) {
                return $this->sendError('Access Denied: You can only call leads assigned to you.', [], Response::HTTP_FORBIDDEN, 'LEAD_NOT_ASSIGNED');
            }
        }

        $customer = $lead->customer;
        if (!$customer || $customer->status !== 'active' || empty($customer->phone)) {
            return $this->sendError('Customer is inactive or missing a valid phone number.', [], Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_CUSTOMER_PHONE');
        }

        $agentPhone = trim((string) ($validated['agent_phone'] ?? $actor->phone ?? ''));
        if ($agentPhone === '') {
            return $this->sendError('Your user profile must have a phone number to bridge click-to-call.', [], Response::HTTP_UNPROCESSABLE_ENTITY, 'MISSING_AGENT_PHONE');
        }

        $setting = TelephonySetting::first();
        if ($setting && !$setting->is_active) {
            return $this->sendError('Centralized telephony service is currently disabled by Super Admin.', [], Response::HTTP_SERVICE_UNAVAILABLE, 'TELEPHONY_DISABLED');
        }

        $callCode = 'CALL-' . strtoupper(Str::random(8));
        $providerName = $this->providerFactory->getActiveProviderName();

        try {
            $adapter = $this->providerFactory->resolve($providerName);
            $result = $adapter->initiateCall($agentPhone, $customer->phone, [
                'call_code' => $callCode,
                'lead_id' => $lead->id,
                'customer_id' => $customer->id,
                'employee_id' => $actor->id,
                'status_callback_url' => url("/api/v1/telephony/webhooks/{$providerName}"),
            ]);
        } catch (TelephonyNotConfiguredException $e) {
            return $this->sendError(
                $e->getMessage(),
                [],
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'TELEPHONY_NOT_CONFIGURED'
            );
        } catch (\Throwable $e) {
            return $this->sendError(
                'Failed to initiate call with telephony provider: ' . $e->getMessage(),
                [],
                Response::HTTP_BAD_GATEWAY,
                'TELEPHONY_PROVIDER_ERROR'
            );
        }

        $call = Call::create([
            'call_code' => $callCode,
            'provider' => $result['provider'] ?? $providerName,
            'provider_call_sid' => $result['provider_call_sid'] ?? null,
            'direction' => 'outbound',
            'virtual_number' => $result['virtual_number'] ?? null,
            'organization_id' => $lead->organization_id,
            'branch_id' => $lead->branch_id,
            'employee_id' => $actor->id,
            'customer_id' => $customer->id,
            'lead_id' => $lead->id,
            'agent_phone' => $agentPhone,
            'customer_phone' => $customer->phone,
            'status' => $result['status'] ?? 'initiated',
            'started_at' => now(),
            'raw_webhook_payload' => $result['raw'] ?? null,
        ]);

        $this->activityService->record(
            $lead,
            $actor,
            'call_initiated',
            "Outbound call {$call->call_code} initiated to {$customer->phone} via {$call->provider}.",
            ['call_id' => $call->id, 'call_code' => $call->call_code]
        );

        $this->auditService->log($actor, 'outbound_call_initiated', $request, [
            'call_id' => $call->id,
            'lead_id' => $lead->id,
            'provider' => $call->provider,
        ]);

        $call->load(['employee:id,name,employee_code', 'customer:id,name,phone', 'lead:id,lead_code,title']);

        return $this->sendResponse($call, 'Outbound call initiated successfully.', Response::HTTP_CREATED);
    }

    /**
     * Get single call details.
     * GET /api/v1/calls/{id}
     */
    public function show(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        $call = Call::with([
            'organization:id,organization_name,organization_code',
            'branch:id,name,code',
            'employee:id,name,email,employee_code',
            'customer:id,customer_code,name,phone',
            'lead:id,lead_code,title,status',
        ])->find($id);

        if (!$call) {
            return $this->sendError('Call record not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$this->canAccessCall($actor, $call)) {
            return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'ACCESS_DENIED');
        }

        return $this->sendResponse($call, 'Call details retrieved successfully.');
    }

    /**
     * Save call disposition, notes, and run automated CRM lead status/follow-up transitions.
     * PATCH /api/v1/calls/{id}/notes
     */
    public function updateNotes(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        $call = Call::with('lead')->find($id);

        if (!$call) {
            return $this->sendError('Call record not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$this->canAccessCall($actor, $call)) {
            return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'ACCESS_DENIED');
        }

        $validated = $request->validate([
            'disposition' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'next_follow_up_at' => ['nullable', 'date'],
        ]);

        $call->update([
            'disposition' => $validated['disposition'] ?? $call->disposition,
            'notes' => $validated['notes'] ?? $call->notes,
            'disposition_at' => !empty($validated['disposition']) ? now() : $call->disposition_at,
        ]);

        $automatedLeadStatus = null;
        if ($call->lead) {
            $summary = trim(($validated['disposition'] ?? '') . ' ' . ($validated['notes'] ?? ''));
            if ($summary !== '') {
                $this->activityService->record(
                    $call->lead,
                    $actor,
                    'call_disposition_logged',
                    "Call {$call->call_code} disposition: {$summary}",
                    ['call_id' => $call->id, 'disposition' => $validated['disposition'] ?? null]
                );
            }

            // Disposition -> LeadStatus automation
            $dispKey = strtolower(str_replace([' ', '-'], '_', trim((string) ($validated['disposition'] ?? ''))));
            $targetStatus = match ($dispKey) {
                'interested' => LeadStatus::INTERESTED,
                'callback_scheduled', 'follow_up_required', 'follow_up' => LeadStatus::FOLLOW_UP,
                'not_interested', 'wrong_number' => LeadStatus::NOT_INTERESTED,
                'converted' => LeadStatus::CONVERTED,
                default => null,
            };

            $leadUpdates = [];
            if (!empty($validated['next_follow_up_at'])) {
                $leadUpdates['next_follow_up_at'] = $validated['next_follow_up_at'];
            }

            $isAdmin = $actor->isSuperAdmin() || $actor->isBranchAdmin();
            if ($targetStatus && $call->lead->status->canTransitionTo($targetStatus, $isAdmin)) {
                $oldStatus = $call->lead->status;
                $leadUpdates['status'] = $targetStatus->value;
                $automatedLeadStatus = $targetStatus->value;

                if ($targetStatus !== $oldStatus) {
                    $this->activityService->record(
                        $call->lead,
                        $actor,
                        'status_changed',
                        "Lead status automatically updated from {$oldStatus->label()} to {$targetStatus->label()} via call disposition '{$validated['disposition']}'.",
                        ['call_id' => $call->id]
                    );
                }
            }

            if (!empty($leadUpdates)) {
                $call->lead->update($leadUpdates);
            }

            // Automatically create follow-up Task & notify assignee when next_follow_up_at is scheduled
            if (!empty($validated['next_follow_up_at'])) {
                $assignee = $call->lead->assignee ?? $actor;
                $task = Task::create([
                    'task_code' => 'TASK-' . strtoupper(Str::random(6)),
                    'organization_id' => $call->lead->organization_id,
                    'branch_id' => $call->lead->branch_id,
                    'lead_id' => $call->lead->id,
                    'customer_id' => $call->lead->customer_id,
                    'call_id' => $call->id,
                    'assigned_to' => $assignee->id,
                    'created_by' => $actor->id,
                    'title' => "Follow-up: {$call->lead->title}",
                    'description' => $validated['notes'] ?? "Scheduled from call {$call->call_code}",
                    'type' => 'follow_up',
                    'priority' => $call->lead->priority ?? 'medium',
                    'status' => 'pending',
                    'due_at' => $validated['next_follow_up_at'],
                ]);

                $this->notificationService->notifyUser(
                    $assignee,
                    'follow_up_scheduled',
                    "Follow-up Scheduled: {$call->lead->title}",
                    "Due at {$task->due_at->format('d M Y, h:i A')}.",
                    ['task_id' => $task->id, 'lead_id' => $call->lead->id]
                );
            }
        }

        $this->auditService->log($actor, 'call_disposition_updated', $request, [
            'call_id' => $call->id,
            'disposition' => $call->disposition,
            'automated_lead_status' => $automatedLeadStatus,
        ]);

        return $this->sendResponse($call->fresh(['lead:id,lead_code,title,status,next_follow_up_at']), 'Call disposition & notes updated successfully.');
    }

    /**
     * Sync/fetch delayed recording from provider and store in private storage.
     * POST /api/v1/calls/{id}/recording/sync
     */
    public function syncRecording(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        $call = Call::find($id);

        if (!$call) {
            return $this->sendError('Call record not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$this->canAccessCall($actor, $call)) {
            return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'ACCESS_DENIED');
        }

        if ($call->recording_status === 'available' && !empty($call->recording_storage_path) && $this->recordingStorage->exists($call->recording_storage_path)) {
            return $this->sendResponse($call, 'Recording already available in private storage.');
        }

        $vendorUrl = $call->recording_url;
        if (empty($vendorUrl) && !empty($call->provider_call_sid)) {
            try {
                $adapter = $this->providerFactory->resolve($call->provider);
                $vendorUrl = $adapter->getCallRecordingUrl($call->provider_call_sid);
                if (!empty($vendorUrl)) {
                    $call->update(['recording_url' => $vendorUrl]);
                }
            } catch (\Throwable $e) {
                return $this->sendError('Failed to query provider recording: ' . $e->getMessage(), [], Response::HTTP_BAD_GATEWAY);
            }
        }

        if (empty($vendorUrl)) {
            return $this->sendResponse($call, 'Recording is not yet available from provider.');
        }

        $call = $this->recordingStorage->ingestFromVendorUrl($call, $vendorUrl);

        return $this->sendResponse($call, 'Recording synchronization completed.');
    }

    /**
     * Stream call recording securely from private storage (RBAC enforced).
     * GET /api/v1/calls/{id}/recording/stream
     */
    public function streamRecording(Request $request, int $id): Response
    {
        $actor = $request->user();
        $call = Call::find($id);

        if (!$call) {
            return $this->sendError('Call record not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$this->recordingStorage->canUserAccessRecording($actor, $call)) {
            return $this->sendError('Access Denied: You are not authorized to access this recording.', [], Response::HTTP_FORBIDDEN, 'RECORDING_ACCESS_DENIED');
        }

        if ($call->recording_status !== 'available' || empty($call->recording_storage_path)) {
            return $this->sendError('Recording is not available for this call.', [], Response::HTTP_NOT_FOUND, 'RECORDING_NOT_AVAILABLE');
        }

        $content = $this->recordingStorage->getContent($call->recording_storage_path);
        if ($content === null) {
            return $this->sendError('Recording file missing from private storage.', [], Response::HTTP_NOT_FOUND, 'RECORDING_FILE_MISSING');
        }

        $this->auditService->log($actor, 'call_recording_accessed', $request, [
            'call_id' => $call->id,
            'call_code' => $call->call_code,
        ]);

        return response($content, Response::HTTP_OK, [
            'Content-Type' => $call->recording_mime_type ?: 'audio/mpeg',
            'Content-Length' => (string) strlen($content),
            'Content-Disposition' => 'inline; filename="' . $call->call_code . '.mp3"',
            'Cache-Control' => 'no-store, private',
        ]);
    }

    /**
     * Hang up an active call via provider adapter.
     * POST /api/v1/calls/{id}/hangup
     */
    public function hangup(Request $request, int $id): JsonResponse
    {
        $actor = $request->user();
        $call = Call::find($id);

        if (!$call) {
            return $this->sendError('Call record not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if (!$this->canAccessCall($actor, $call)) {
            return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'ACCESS_DENIED');
        }

        if ($call->provider_call_sid) {
            try {
                $adapter = $this->providerFactory->resolve($call->provider);
                $adapter->terminateCall($call->provider_call_sid);
            } catch (\Throwable $e) {
                return $this->sendError('Failed to hang up call: ' . $e->getMessage(), [], Response::HTTP_BAD_GATEWAY);
            }
        }

        $call->update([
            'status' => 'completed',
            'ended_at' => now(),
        ]);

        return $this->sendResponse($call, 'Call terminated.');
    }

    protected function canAccessCall(User $actor, Call $call): bool
    {
        if ($actor->isSuperAdmin()) {
            return true;
        }
        if ((int) $actor->organization_id !== (int) $call->organization_id || (int) $actor->branch_id !== (int) $call->branch_id) {
            return false;
        }
        if ($actor->isEmployee()) {
            return (int) $call->employee_id === $actor->id;
        }
        return true;
    }
}
