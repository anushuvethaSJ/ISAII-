<?php

namespace App\Http\Controllers\Api;

use App\Models\Call;
use App\Models\Customer;
use App\Models\Lead;
use App\Services\Integrations\Storage\PrivateRecordingStorageService;
use App\Services\Integrations\Telephony\TelephonyProviderFactory;
use App\Services\LeadActivityService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

class TelephonyWebhookController extends BaseApiController
{
    public function __construct(
        protected TelephonyProviderFactory $providerFactory,
        protected LeadActivityService $activityService,
        protected PrivateRecordingStorageService $recordingStorage
    ) {}

    /**
     * Handle inbound call & outbound status webhooks from Exotel / Plivo.
     * POST /api/v1/telephony/webhooks/{provider}
     */
    public function handle(Request $request, string $provider): JsonResponse
    {
        if (!in_array($provider, ['exotel', 'plivo'], true)) {
            return $this->sendError('Unsupported telephony provider.', [], Response::HTTP_NOT_FOUND, 'UNSUPPORTED_PROVIDER');
        }

        // Optional shared-secret validation if configured
        $secret = config('integrations.telephony.webhook_secret');
        if (!empty($secret) && $request->header('X-Webhook-Secret') !== $secret && $request->query('secret') !== $secret) {
            return $this->sendError('Invalid webhook signature.', [], Response::HTTP_UNAUTHORIZED, 'INVALID_WEBHOOK_SECRET');
        }

        $adapter = $this->providerFactory->resolve($provider);
        $parsed = $adapter->parseWebhookPayload($request->all());

        // 1. Try matching an existing call by provider_call_sid or call_code
        $call = null;
        if (!empty($parsed['provider_call_sid'])) {
            $call = Call::where('provider_call_sid', $parsed['provider_call_sid'])->first();
        }
        if (!$call && !empty($parsed['call_code'])) {
            $call = Call::where('call_code', $parsed['call_code'])->first();
        }

        if ($call) {
            $isTerminal = in_array($parsed['status'], ['completed', 'missed', 'busy', 'failed', 'no_answer'], true);
            $newRecordingUrl = $parsed['recording_url'] ?: $call->recording_url;

            $call->update([
                'provider_call_sid' => $parsed['provider_call_sid'] ?? $call->provider_call_sid,
                'provider_recording_id' => $parsed['provider_recording_id'] ?? $call->provider_recording_id,
                'status' => $parsed['status'],
                'duration_seconds' => $parsed['duration_seconds'] ?: $call->duration_seconds,
                'recording_url' => $newRecordingUrl,
                'recording_status' => $call->recording_status === 'available'
                    ? 'available'
                    : ($parsed['recording_status'] ?? $call->recording_status),
                'recording_duration_seconds' => $parsed['recording_duration_seconds'] ?: $call->recording_duration_seconds,
                'ended_at' => $isTerminal ? now() : $call->ended_at,
                'raw_webhook_payload' => $parsed['raw'],
            ]);

            if (!empty($newRecordingUrl)) {
                $call = $this->recordingStorage->ingestFromVendorUrl($call, $newRecordingUrl);
            }

            if ($isTerminal && $call->lead) {
                $this->activityService->record(
                    $call->lead,
                    $call->employee,
                    "call_{$parsed['status']}",
                    "Call {$call->call_code} ended with status '{$parsed['status']}' ({$call->duration_seconds}s).",
                    ['call_id' => $call->id, 'duration_seconds' => $call->duration_seconds]
                );
            }

            return $this->sendResponse($call, 'Call status updated via webhook.');
        }

        // 2. Inbound call: identify Customer & Lead by caller phone
        $callerPhone = trim((string) ($parsed['from'] ?? ''));
        $customer = $callerPhone !== ''
            ? Customer::where('phone', $callerPhone)->orWhere('alternate_phone', $callerPhone)->first()
            : null;

        $lead = $customer
            ? Lead::where('customer_id', $customer->id)->orderByDesc('id')->first()
            : null;

        $isTerminal = in_array($parsed['status'], ['completed', 'missed', 'busy', 'failed', 'no_answer'], true);

        $inboundCall = Call::create([
            'call_code' => 'CALL-' . strtoupper(Str::random(8)),
            'provider' => $provider,
            'provider_call_sid' => $parsed['provider_call_sid'],
            'provider_recording_id' => $parsed['provider_recording_id'] ?? null,
            'direction' => 'inbound',
            'virtual_number' => $parsed['virtual_number'],
            'organization_id' => $lead?->organization_id ?? $customer?->organization_id,
            'branch_id' => $lead?->branch_id ?? $customer?->branch_id,
            'employee_id' => $lead?->assigned_to,
            'customer_id' => $customer?->id,
            'lead_id' => $lead?->id,
            'customer_phone' => $callerPhone ?: 'Unknown',
            'status' => $parsed['status'],
            'duration_seconds' => $parsed['duration_seconds'],
            'recording_url' => $parsed['recording_url'],
            'recording_status' => $parsed['recording_status'] ?? 'pending',
            'recording_duration_seconds' => $parsed['recording_duration_seconds'] ?? null,
            'started_at' => now(),
            'ended_at' => $isTerminal ? now() : null,
            'raw_webhook_payload' => $parsed['raw'],
        ]);

        if (!empty($parsed['recording_url'])) {
            $inboundCall = $this->recordingStorage->ingestFromVendorUrl($inboundCall, $parsed['recording_url']);
        }

        if ($lead) {
            $this->activityService->record(
                $lead,
                $lead->assignee,
                'inbound_call_received',
                "Inbound call {$inboundCall->call_code} from {$callerPhone} ({$inboundCall->status}).",
                ['call_id' => $inboundCall->id]
            );
        }

        return $this->sendResponse($inboundCall, 'Inbound call recorded.', Response::HTTP_CREATED);
    }
}
