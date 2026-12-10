<?php

namespace App\Services\Integrations\Telephony;

use Illuminate\Support\Facades\Http;

class ExotelTelephonyAdapter implements TelephonyProviderInterface
{
    public function __construct(
        protected ?string $apiKey,
        protected ?string $apiToken,
        protected string $subdomain,
        protected ?string $accountSid,
        protected ?string $outgoingVirtualNumber
    ) {}

    public function isConfigured(): bool
    {
        return !empty($this->apiKey)
            && !empty($this->apiToken)
            && !empty($this->accountSid)
            && !empty($this->outgoingVirtualNumber);
    }

    public function initiateCall(string $agentPhone, string $customerPhone, array $metadata = []): array
    {
        if (!$this->isConfigured()) {
            throw new TelephonyNotConfiguredException(
                'Exotel telephony credentials or outgoing virtual number are not configured.'
            );
        }

        $endpoint = "https://{$this->subdomain}/v1/Accounts/{$this->accountSid}/Calls/connect.json";

        $payload = array_filter([
            'From' => $agentPhone,
            'To' => $customerPhone,
            'CallerId' => $this->outgoingVirtualNumber,
            'Record' => 'true',
            'StatusCallback' => $metadata['status_callback_url'] ?? null,
            'CustomField' => $metadata['call_code'] ?? null,
        ]);

        $response = Http::withBasicAuth($this->apiKey, $this->apiToken)
            ->asForm()
            ->timeout(15)
            ->post($endpoint, $payload);

        if (!$response->successful()) {
            throw new \RuntimeException('Exotel API error: ' . $response->body());
        }

        $body = $response->json();
        $call = $body['Call'] ?? [];

        return [
            'provider' => 'exotel',
            'provider_call_sid' => $call['Sid'] ?? null,
            'status' => $this->mapStatus($call['Status'] ?? 'initiated'),
            'virtual_number' => $this->outgoingVirtualNumber,
            'raw' => $body,
        ];
    }

    public function terminateCall(string $callSessionId): bool
    {
        if (!$this->isConfigured()) {
            throw new TelephonyNotConfiguredException('Exotel telephony credentials are not configured.');
        }

        $endpoint = "https://{$this->subdomain}/v1/Accounts/{$this->accountSid}/Calls/{$callSessionId}.json";
        $response = Http::withBasicAuth($this->apiKey, $this->apiToken)
            ->asForm()
            ->timeout(10)
            ->post($endpoint, ['Status' => 'completed']);

        return $response->successful();
    }

    public function getCallRecordingUrl(string $callSessionId): ?string
    {
        if (!$this->isConfigured()) {
            return null;
        }

        $endpoint = "https://{$this->subdomain}/v1/Accounts/{$this->accountSid}/Calls/{$callSessionId}.json";
        $response = Http::withBasicAuth($this->apiKey, $this->apiToken)
            ->timeout(10)
            ->get($endpoint);

        if (!$response->successful()) {
            return null;
        }

        return $response->json('Call.RecordingUrl');
    }

    public function parseWebhookPayload(array $payload): array
    {
        $directionRaw = strtolower((string) ($payload['Direction'] ?? $payload['CallType'] ?? 'inbound'));
        $direction = str_contains($directionRaw, 'out') ? 'outbound' : 'inbound';

        $status = $this->mapStatus($payload['Status'] ?? $payload['CallStatus'] ?? 'in_progress');
        $recordingUrl = $payload['RecordingUrl'] ?? null;
        $recordingStatus = $this->resolveRecordingStatus($status, $recordingUrl);

        return [
            'provider' => 'exotel',
            'provider_call_sid' => $payload['CallSid'] ?? $payload['Sid'] ?? null,
            'provider_recording_id' => $payload['RecordingSid'] ?? ($recordingUrl ? basename(parse_url($recordingUrl, PHP_URL_PATH) ?: '') : null),
            'call_code' => $payload['CustomField'] ?? null,
            'direction' => $direction,
            'from' => $payload['From'] ?? $payload['CallFrom'] ?? null,
            'to' => $payload['To'] ?? $payload['CallTo'] ?? null,
            'virtual_number' => $payload['CallTo'] ?? $payload['To'] ?? $payload['CallerId'] ?? null,
            'status' => $status,
            'duration_seconds' => (int) ($payload['DialCallDuration'] ?? $payload['Duration'] ?? 0),
            'recording_url' => $recordingUrl,
            'recording_status' => $recordingStatus,
            'recording_duration_seconds' => (int) ($payload['RecordingDuration'] ?? $payload['DialCallDuration'] ?? $payload['Duration'] ?? 0),
            'raw' => $payload,
        ];
    }

    protected function resolveRecordingStatus(string $callStatus, ?string $recordingUrl): string
    {
        if (!empty($recordingUrl)) {
            return 'available';
        }
        if (in_array($callStatus, ['missed', 'busy', 'failed', 'no_answer'], true)) {
            return 'not_available';
        }
        if ($callStatus === 'completed') {
            return 'processing';
        }
        return 'pending';
    }

    protected function mapStatus(string $vendorStatus): string
    {
        return match (strtolower(trim($vendorStatus))) {
            'queued', 'initiated' => 'initiated',
            'ringing' => 'ringing',
            'in-progress', 'in_progress', 'answered' => 'in_progress',
            'completed' => 'completed',
            'busy' => 'busy',
            'no-answer', 'no_answer' => 'no_answer',
            'missed', 'canceled' => 'missed',
            'failed' => 'failed',
            default => 'in_progress',
        };
    }
}
