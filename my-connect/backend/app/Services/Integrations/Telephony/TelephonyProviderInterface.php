<?php

namespace App\Services\Integrations\Telephony;

/**
 * Enterprise Telephony Provider Contract (Exotel / Plivo / Twilio).
 * Prepares the architectural foundation for subsequent call automation modules.
 */
interface TelephonyProviderInterface
{
    /**
     * Initiate a click-to-call outbound session bridging agent and lead.
     */
    public function initiateCall(string $agentPhone, string $customerPhone, array $metadata = []): array;

    /**
     * Hang up or terminate an active call session.
     */
    public function terminateCall(string $callSessionId): bool;

    /**
     * Retrieve signed audio recording URL from telephony vendor.
     */
    public function getCallRecordingUrl(string $callSessionId): ?string;

    /**
     * Parse and validate incoming vendor webhook event payload.
     */
    public function parseWebhookPayload(array $payload): array;
}
