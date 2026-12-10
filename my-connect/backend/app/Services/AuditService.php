<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AuditService
{
    public function log(
        ?User $actor,
        string $event,
        Request $request,
        array $metadata = []
    ): void {
        try {
            DB::table('auth_activity_logs')->insert([
                'user_id' => $actor?->id,
                'email' => $actor?->email ?? 'system@myconnect.com',
                'event' => $event,
                'ip_address' => $request->ip(),
                'user_agent' => substr($request->userAgent() ?? '', 0, 500),
                'metadata' => !empty($metadata) ? json_encode($metadata) : null,
                'created_at' => now(),
            ]);
        } catch (\Throwable) {
            // Non-blocking audit logging
        }
    }
}
