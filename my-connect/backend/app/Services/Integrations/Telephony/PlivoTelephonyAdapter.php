<?php

namespace App\Services\Integrations\Telephony;

use Illuminate\Support\Facades\Http;

class PlivoTelephonyAdapter implements TelephonyProviderInterface
{
    public function __construct(
        protected ?string $authId,
        protected ?string $authToken,
        protected ?string $outgoingVirtualNumber
    ) {}

    public function isConfigured(): bool
    {
        return !empty($this->authId)
            && !empty($this->authToken)
            && !empty($this->outgoingVirtualNumber);
    }

    public function initiateCall(string $agentPhone, string $customerPhone, array $metadata = []): array
    {
        if (!$this->isConfigured()) {
            throw new TelephonyNotConfiguredException(
                'Plivo telephony credentials or outgoing virtual number are not configured.'
            );
        }

        $endpoint = "https://api.plivo.com/v1/Account/{$this->authId}/Call/";

        $response = Http::withBasicAuth($this->authId, $this->authToken)
            ->timeout(15)
            ->post($endpoint, array_filter([
                'from' => $this->outgoingVirtualNumber,
                'to' => $customerPhone,
                'record' => true,
                'record_callback_url' => $metadata['status_callback_url'] ?? null,
                'answer_url' => $metadata['answer_url'] ?? null,
                'hangup_url' => $metadata['status_callback_url'] ?? null,
            ]));

        if (!$response->successful()) {
            throw new \RuntimeException('Plivo API error: ' . $response->body());
        }

        $body = $response->json();

        return [
            'provider' => 'plivo',
            'provider_call_sid' => $body['request_uuid'] ?? null,
            'status' => 'initiated',
            'virtual_number' => $this->outgoingVirtualNumber,
            'raw' => $body,
        ];
    }

    public function terminateCall(string $callSessionId): bool
    {
        if (!$this->isConfigured()) {
            throw new TelephonyNotConfiguredException('Plivo telephony credentials are not configured.');
        }

        $endpoint = "https://api.plivo.com/v1/Account/{$this->authId}/Call/{$callSessionId}/";
        $response = Http::withBasicAuth($this->authId, $this->authToken)
            ->timeout(10)
            ->delete($endpoint);

        return $response->successful();
    }

    public function getCallRecordingUrl(string $callSessionId): ?string
    {
        if (!$this->isConfigured()) {
            return null;
        }

        $endpoint = "https://api.plivo.com/v1/Account/{$this->authId}/Recording/";
        $response = Http::withBasicAuth($this->authId, $this->authToken)
            ->timeout(10)
            ->get($endpoint, ['call_uuid' => $callSessionId]);

        if (!$response->successful()) {
            return null;
        }

        return $response->json('objects.0.recording_url');
    }

    public function parseWebhookPayload(array $payload): array
    {
        $directionRaw = strtolower((string) ($payload['Direction'] ?? 'inbound'));
        $direction = str_contains($directionRaw, 'out') ? 'outbound' : 'inbound';

        $status = $this->mapStatus($payload['CallStatus'] ?? $payload['Event'] ?? 'in_progress');
        $recordingUrl = $payload['RecordUrl'] ?? $payload['RecordingUrl'] ?? null;
        $recordingStatus = !empty($recordingUrl)
            ? 'available'
            : (in_array($status, ['missed', 'busy', 'failed', 'no_answer'], true)
                ? 'not_available'
                : ($status === 'completed' ? 'processing' : 'pending'));

        return [
            'provider' => 'plivo',
            'provider_call_sid' => $payload['CallUUID'] ?? $payload['RequestUUID'] ?? null,
            'provider_recording_id' => $payload['RecordingID'] ?? $payload['RecordUuid'] ?? null,
            'call_code' => $payload['CustomField'] ?? null,
            'direction' => $direction,
            'from' => $payload['From'] ?? null,
            'to' => $payload['To'] ?? null,
            'virtual_number' => $payload['To'] ?? $payload['From'] ?? null,
            'status' => $status,
            'duration_seconds' => (int) ($payload['Duration'] ?? $payload['BillDuration'] ?? 0),
            'recording_url' => $recordingUrl,
            'recording_status' => $recordingStatus,
            'recording_duration_seconds' => (int) ($payload['RecordingDuration'] ?? $payload['Duration'] ?? 0),
            'raw' => $payload,
        ];
    }

    protected function mapStatus(string $vendorStatus): string
    {
        return match (strtolower(trim($vendorStatus))) {
            'ringing' => 'ringing',
            'in-progress', 'answer', 'answered' => 'in_progress',
            'completed', 'hangup' => 'completed',
            'busy' => 'busy',
            'no-answer', 'timeout' => 'no_answer',
            'missed', 'cancel' => 'missed',
            'failed' => 'failed',
            default => 'initiated',
        };
    }
}
