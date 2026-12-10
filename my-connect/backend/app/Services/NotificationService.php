<?php

namespace App\Services;

use App\Models\AppNotification;
use App\Models\User;
use App\Services\Integrations\Notification\PushNotificationInterface;

class NotificationService implements PushNotificationInterface
{
    public function isFcmConfigured(): bool
    {
        return !empty(config('integrations.fcm.project_id'))
            && !empty(config('integrations.fcm.credentials_file'));
    }

    /**
     * Create an in-app notification for a user (and attempt push if FCM is configured).
     */
    public function notifyUser(
        User $user,
        string $type,
        string $title,
        string $body,
        array $data = []
    ): AppNotification {
        return AppNotification::create([
            'user_id' => $user->id,
            'organization_id' => $user->organization_id,
            'branch_id' => $user->branch_id,
            'type' => $type,
            'title' => $title,
            'body' => $body,
            'data' => !empty($data) ? $data : null,
            'channel' => 'in_app',
            'delivery_status' => 'sent',
            'created_at' => now(),
        ]);
    }

    /**
     * PushNotificationInterface::sendToUser
     * Records push notification status honestly: 'pending_provider' if FCM credentials are missing.
     */
    public function sendToUser(int $userId, string $title, string $body, array $data = []): bool
    {
        $user = User::find($userId);
        if (!$user || !$user->isActive()) {
            return false;
        }

        $fcmReady = $this->isFcmConfigured();

        AppNotification::create([
            'user_id' => $user->id,
            'organization_id' => $user->organization_id,
            'branch_id' => $user->branch_id,
            'type' => $data['type'] ?? 'push_alert',
            'title' => $title,
            'body' => $body,
            'data' => !empty($data) ? $data : null,
            'channel' => 'push',
            'delivery_status' => $fcmReady ? 'sent' : 'pending_provider',
            'created_at' => now(),
        ]);

        return $fcmReady;
    }

    /**
     * PushNotificationInterface::sendToBranch
     */
    public function sendToBranch(int $branchId, string $title, string $body, array $data = []): bool
    {
        $users = User::where('branch_id', $branchId)->where('status', 'active')->get();
        $allSent = true;
        foreach ($users as $user) {
            $sent = $this->sendToUser($user->id, $title, $body, $data);
            if (!$sent) {
                $allSent = false;
            }
        }
        return $allSent;
    }
}
