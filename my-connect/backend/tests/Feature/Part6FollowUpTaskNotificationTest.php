<?php

namespace Tests\Feature;

use App\Models\Call;
use App\Models\Task;
use App\Models\User;
use App\Services\NotificationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class Part6FollowUpTaskNotificationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    protected function loginAs(string $email): string
    {
        $res = $this->postJson('/api/v1/auth/login', [
            'email' => $email,
            'password' => 'Password@123',
        ]);
        $res->assertStatus(200);
        return $res->json('data.token');
    }

    public function test_module_0_employee_never_accesses_own_call_recording(): void
    {
        Storage::fake('local');
        config(['integrations.storage.disk' => 'local']);

        $emp = User::where('email', 'telecaller1.mum@myconnect.com')->firstOrFail();
        $path = 'call-recordings/org-1/branch-1/CALL-MOD0.mp3';
        Storage::disk('local')->put($path, 'AUDIO-BYTES');

        $call = Call::create([
            'call_code' => 'CALL-MOD0',
            'provider' => 'exotel',
            'direction' => 'outbound',
            'organization_id' => $emp->organization_id,
            'branch_id' => $emp->branch_id,
            'employee_id' => $emp->id,
            'customer_phone' => '+919820011111',
            'status' => 'completed',
            'recording_status' => 'available',
            'recording_storage_path' => $path,
            'recording_mime_type' => 'audio/mpeg',
        ]);

        // Employee owns the call, yet MUST receive 403
        $empToken = $this->loginAs('telecaller1.mum@myconnect.com');
        $this->withHeader('Authorization', "Bearer {$empToken}")
            ->getJson("/api/v1/calls/{$call->id}/recording/stream")
            ->assertStatus(403)
            ->assertJsonPath('code', 'RECORDING_ACCESS_DENIED');

        // Team Leader in same branch -> 200
        $this->app['auth']->forgetGuards();
        $tlToken = $this->loginAs('teamleader.mum@myconnect.com');
        $this->withHeader('Authorization', "Bearer {$tlToken}")
            ->get("/api/v1/calls/{$call->id}/recording/stream")
            ->assertStatus(200);

        // Super Admin -> 200
        $this->app['auth']->forgetGuards();
        $saToken = $this->loginAs('superadmin@myconnect.com');
        $this->withHeader('Authorization', "Bearer {$saToken}")
            ->get("/api/v1/calls/{$call->id}/recording/stream")
            ->assertStatus(200);
    }

    public function test_task_creation_follow_up_automation_reminders_and_notifications(): void
    {
        $baToken = $this->loginAs('branchadmin.mum@myconnect.com');
        $emp = User::where('email', 'telecaller1.mum@myconnect.com')->firstOrFail();

        $cust = $this->withHeader('Authorization', "Bearer {$baToken}")
            ->postJson('/api/v1/customers', [
                'name' => 'Task Customer',
                'phone' => '+919820088877',
            ])->json('data');

        $lead = $this->withHeader('Authorization', "Bearer {$baToken}")
            ->postJson('/api/v1/leads', [
                'customer_id' => $cust['id'],
                'title' => 'Task Automation Lead',
                'source' => 'website',
                'assigned_to' => $emp->id,
            ])->json('data');

        // Lead assignment already generated 1 notification for employee
        $this->assertDatabaseHas('notifications', [
            'user_id' => $emp->id,
            'type' => 'lead_assigned',
        ]);

        // Create a due task for employee
        $taskRes = $this->withHeader('Authorization', "Bearer {$baToken}")
            ->postJson('/api/v1/tasks', [
                'title' => 'Call back regarding KYC',
                'type' => 'callback',
                'priority' => 'high',
                'due_at' => now()->addMinutes(15)->toDateTimeString(),
                'lead_id' => $lead['id'],
                'assigned_to' => $emp->id,
            ]);
        $taskRes->assertStatus(201);
        $taskId = $taskRes->json('data.id');

        // Process due reminders -> dispatches 1 reminder and sets reminder_sent_at
        $remRes = $this->withHeader('Authorization', "Bearer {$baToken}")
            ->postJson('/api/v1/tasks/process-reminders');
        $remRes->assertStatus(200)
            ->assertJsonPath('data.reminders_dispatched', 1);

        // Idempotent second run -> 0 reminders
        $this->withHeader('Authorization', "Bearer {$baToken}")
            ->postJson('/api/v1/tasks/process-reminders')
            ->assertStatus(200)
            ->assertJsonPath('data.reminders_dispatched', 0);

        // Employee views own notifications & marks all read
        $this->app['auth']->forgetGuards();
        $empToken = $this->loginAs('telecaller1.mum@myconnect.com');

        $notifRes = $this->withHeader('Authorization', "Bearer {$empToken}")
            ->getJson('/api/v1/notifications');
        $notifRes->assertStatus(200);
        $this->assertGreaterThanOrEqual(3, $notifRes->json('data.unread_count'));

        // Employee completes task
        $this->withHeader('Authorization', "Bearer {$empToken}")
            ->patchJson("/api/v1/tasks/{$taskId}/status", ['status' => 'completed'])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'completed');

        $this->assertDatabaseHas('lead_activities', [
            'lead_id' => $lead['id'],
            'activity_type' => 'task_completed',
        ]);

        // Mark all notifications read
        $this->withHeader('Authorization', "Bearer {$empToken}")
            ->postJson('/api/v1/notifications/read-all')
            ->assertStatus(200);

        $this->withHeader('Authorization', "Bearer {$empToken}")
            ->getJson('/api/v1/notifications')
            ->assertJsonPath('data.unread_count', 0);

        // PushNotificationInterface reports pending_provider honestly when FCM not configured
        $pushService = app(NotificationService::class);
        $this->assertFalse($pushService->sendToUser($emp->id, 'Push Test', 'Body'));
        $this->assertDatabaseHas('notifications', [
            'user_id' => $emp->id,
            'channel' => 'push',
            'delivery_status' => 'pending_provider',
        ]);
    }
}
