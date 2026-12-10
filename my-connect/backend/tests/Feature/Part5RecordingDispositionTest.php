<?php

namespace Tests\Feature;

use App\Models\Call;
use App\Models\Lead;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class Part5RecordingDispositionTest extends TestCase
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

    public function test_recording_ingestion_idempotency_rbac_stream_and_disposition_automation(): void
    {
        Storage::fake('local');
        config([
            'integrations.storage.disk' => 'local',
            'integrations.telephony.providers.exotel.api_key' => 'test_key',
            'integrations.telephony.providers.exotel.api_token' => 'test_token',
            'integrations.telephony.providers.exotel.account_sid' => 'test_sid',
            'integrations.telephony.outgoing_virtual_number' => '+912249009902',
        ]);

        Http::fake([
            'https://api.exotel.com/*' => Http::response([
                'Call' => [
                    'Sid' => 'exo-rec-001',
                    'Status' => 'in-progress',
                ],
            ], 200),
            'https://recordings.example.com/*' => Http::response(
                'FAKE-MP3-AUDIO-BINARY-BYTES',
                200,
                ['Content-Type' => 'audio/mpeg']
            ),
        ]);

        $baToken = $this->loginAs('branchadmin.mum@myconnect.com');
        $mumbaiEmp = User::where('email', 'telecaller1.mum@myconnect.com')->firstOrFail();

        $cust = $this->withHeader('Authorization', "Bearer {$baToken}")
            ->postJson('/api/v1/customers', [
                'name' => 'Recording Customer',
                'phone' => '+919820055511',
            ])->json('data');

        $lead = $this->withHeader('Authorization', "Bearer {$baToken}")
            ->postJson('/api/v1/leads', [
                'customer_id' => $cust['id'],
                'title' => 'Recording Automation Lead',
                'source' => 'website',
                'assigned_to' => $mumbaiEmp->id,
            ])->json('data');

        $this->app['auth']->forgetGuards();
        $empToken = $this->loginAs('telecaller1.mum@myconnect.com');

        $callRes = $this->withHeader('Authorization', "Bearer {$empToken}")
            ->postJson('/api/v1/calls/outbound', ['lead_id' => $lead['id']]);
        $callRes->assertStatus(201);
        $callId = $callRes->json('data.id');

        // 1. Call completed webhook without recording yet -> status 'processing'
        $this->postJson('/api/v1/telephony/webhooks/exotel', [
            'CallSid' => 'exo-rec-001',
            'Direction' => 'outbound-api',
            'Status' => 'completed',
            'DialCallDuration' => 42,
        ])->assertStatus(200)
            ->assertJsonPath('data.recording_status', 'processing');

        // 2. Recording webhook arrives -> downloads to private storage & hides raw URL
        $recWebhook = $this->postJson('/api/v1/telephony/webhooks/exotel', [
            'CallSid' => 'exo-rec-001',
            'Direction' => 'outbound-api',
            'Status' => 'completed',
            'DialCallDuration' => 42,
            'RecordingUrl' => 'https://recordings.example.com/exo-rec-001.mp3',
            'RecordingSid' => 'rec-sid-777',
        ]);
        $recWebhook->assertStatus(200)
            ->assertJsonPath('data.recording_status', 'available')
            ->assertJsonPath('data.provider_recording_id', 'rec-sid-777')
            ->assertJsonMissingPath('data.recording_url')
            ->assertJsonMissingPath('data.recording_storage_path');

        $callModel = Call::findOrFail($callId);
        Storage::disk('local')->assertExists($callModel->recording_storage_path);

        // 3. Duplicate webhook does not fail or re-download
        $this->postJson('/api/v1/telephony/webhooks/exotel', [
            'CallSid' => 'exo-rec-001',
            'Direction' => 'outbound-api',
            'Status' => 'completed',
            'RecordingUrl' => 'https://recordings.example.com/exo-rec-001.mp3',
        ])->assertStatus(200)
            ->assertJsonPath('data.recording_status', 'available');

        Http::assertSentCount(2); // 1 initiateCall + 1 recording download (not 2 downloads!)

        // 4. RBAC Recording Streaming: Employees NEVER allowed (even own call), Branch Admin allowed for own branch, Delhi blocked
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$empToken}")
            ->getJson("/api/v1/calls/{$callId}/recording/stream")
            ->assertStatus(403)
            ->assertJsonPath('code', 'RECORDING_ACCESS_DENIED');

        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$baToken}")
            ->get("/api/v1/calls/{$callId}/recording/stream")
            ->assertStatus(200)
            ->assertHeader('Content-Type', 'audio/mpeg');

        $this->app['auth']->forgetGuards();
        $delhiToken = $this->loginAs('telecaller.del@myconnect.com');
        $this->withHeader('Authorization', "Bearer {$delhiToken}")
            ->getJson("/api/v1/calls/{$callId}/recording/stream")
            ->assertStatus(403)
            ->assertJsonPath('code', 'RECORDING_ACCESS_DENIED');

        // 5. Disposition Automation -> updates Lead status & next_follow_up_at
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', "Bearer {$empToken}")
            ->patchJson("/api/v1/calls/{$callId}/notes", [
                'disposition' => 'callback_scheduled',
                'notes' => 'Requested call at 4 PM',
                'next_follow_up_at' => '2026-12-20 16:00:00',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.disposition', 'callback_scheduled')
            ->assertJsonPath('data.lead.status', 'follow_up');

        $updatedLead = Lead::findOrFail($lead['id']);
        $this->assertSame('follow_up', $updatedLead->status->value);
        $this->assertNotNull($updatedLead->next_follow_up_at);
    }

    public function test_delayed_recording_sync_endpoint(): void
    {
        Storage::fake('local');
        config([
            'integrations.storage.disk' => 'local',
            'integrations.telephony.providers.exotel.api_key' => 'test_key',
            'integrations.telephony.providers.exotel.api_token' => 'test_token',
            'integrations.telephony.providers.exotel.account_sid' => 'test_sid',
            'integrations.telephony.outgoing_virtual_number' => '+912249009902',
        ]);

        Http::fake([
            'https://api.exotel.com/v1/Accounts/test_sid/Calls/exo-sync-99.json' => Http::response([
                'Call' => [
                    'Sid' => 'exo-sync-99',
                    'RecordingUrl' => 'https://recordings.example.com/exo-sync-99.mp3',
                ],
            ], 200),
            'https://recordings.example.com/exo-sync-99.mp3' => Http::response(
                'SYNCED-AUDIO-BYTES',
                200,
                ['Content-Type' => 'audio/mpeg']
            ),
        ]);

        $emp = User::where('email', 'telecaller1.mum@myconnect.com')->firstOrFail();
        $call = Call::create([
            'call_code' => 'CALL-SYNC99',
            'provider' => 'exotel',
            'provider_call_sid' => 'exo-sync-99',
            'direction' => 'outbound',
            'organization_id' => $emp->organization_id,
            'branch_id' => $emp->branch_id,
            'employee_id' => $emp->id,
            'customer_phone' => '+919820099999',
            'status' => 'completed',
            'recording_status' => 'processing',
        ]);

        $empToken = $this->loginAs('telecaller1.mum@myconnect.com');
        $this->withHeader('Authorization', "Bearer {$empToken}")
            ->postJson("/api/v1/calls/{$call->id}/recording/sync")
            ->assertStatus(200)
            ->assertJsonPath('data.recording_status', 'available');
    }
}
