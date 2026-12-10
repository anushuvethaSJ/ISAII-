<?php

namespace App\Http\Controllers\Api;

use App\Models\AppNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class NotificationController extends BaseApiController
{
    /**
     * List authenticated user's notifications and unread count.
     * GET /api/v1/notifications
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $perPage = min(50, max(1, (int) $request->query('per_page', 15)));

        $notifications = AppNotification::where('user_id', $user->id)
            ->orderByDesc('id')
            ->paginate($perPage);

        $unreadCount = AppNotification::where('user_id', $user->id)
            ->whereNull('read_at')
            ->count();

        return $this->sendResponse([
            'notifications' => $notifications,
            'unread_count' => $unreadCount,
        ], 'Notifications retrieved successfully.');
    }

    /**
     * Mark a single notification as read (only own notifications).
     * PATCH /api/v1/notifications/{id}/read
     */
    public function markAsRead(Request $request, int $id): JsonResponse
    {
        $notification = AppNotification::find($id);
        if (!$notification) {
            return $this->sendError('Notification not found.', [], Response::HTTP_NOT_FOUND, 'NOT_FOUND');
        }

        if ((int) $notification->user_id !== (int) $request->user()->id) {
            return $this->sendError('Access Denied.', [], Response::HTTP_FORBIDDEN, 'ACCESS_DENIED');
        }

        if (!$notification->read_at) {
            $notification->update(['read_at' => now()]);
        }

        return $this->sendResponse($notification, 'Notification marked as read.');
    }

    /**
     * Mark all notifications as read for current user.
     * POST /api/v1/notifications/read-all
     */
    public function markAllAsRead(Request $request): JsonResponse
    {
        AppNotification::where('user_id', $request->user()->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return $this->sendResponse(null, 'All notifications marked as read.');
    }
}
