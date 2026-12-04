<?php

use App\Models\User;
use Illuminate\Support\Facades\Broadcast;

/*
|--------------------------------------------------------------------------
| Broadcast Channels (Laravel Reverb & WebSockets)
|--------------------------------------------------------------------------
|
| Real-time presence and notification channels for telecalling operations.
|
*/

// Agent-specific private alert channel
Broadcast::channel('App.Models.User.{id}', function (User $user, $id) {
    return (int) $user->id === (int) $id;
});

// Branch-specific live monitoring channel (Branch Admin & Super Admin only)
Broadcast::channel('branch.{branchId}', function (User $user, $branchId) {
    return $user->canAccessBranch((int) $branchId);
});

// Organization-wide Super Admin emergency channel
Broadcast::channel('enterprise.global', function (User $user) {
    return $user->isSuperAdmin();
});
