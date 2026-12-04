<?php

namespace App\Services\Integrations\Notification;

/**
 * Push Notification Provider Contract (Firebase Cloud Messaging / Flutter client).
 */
interface PushNotificationInterface
{
    /**
     * Dispatch instant push alert to agent's Flutter mobile device.
     */
    public function sendToUser(int $userId, string $title, string $body, array $data = []): bool;

    /**
     * Broadcast alert across an entire branch team.
     */
    public function sendToBranch(int $branchId, string $title, string $body, array $data = []): bool;
}
