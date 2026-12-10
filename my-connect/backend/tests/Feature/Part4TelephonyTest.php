<?php

namespace Tests\Feature;

use App\Models\Call;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class Part4TelephonyTest extends TestCase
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

    public function test_super_admin_only_can_update_telephony_settings(): void
    {
        $empToken = $this->loginAs('telecaller1.mum@myconnect.com');
        $this->withHeader('Authorization', "Bearer {$empToken}")
            ->getJson('/api/v1/telephony/settings')
            ->assertStatus(200)
            ->assertJsonPath('data.is_configured', false);

        $this->withHeader('Authorization', "Bearer {$empToken}")
            ->putJson('/api/v1/telephony/settings', [
                'provider' => 'plivo',
            ])
            ->assertStatus(403);

        $this->app['auth']->forgetGuards();
        $saToken = $this->loginAs('superadmin@myconnect.com');
        $this->withHeader('Authorization', "Bearer {$saToken}")
            ->putJson('/api/v1/telephony/settings', [
                'provider' => 'exotel',
                'incoming_virtual_number' => '+912249009901',
                'outgoing_virtual_number' => '+912249009902',
                'is_active' => true,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.incoming_virtual_number', '+912249009901')
            ->assertJsonPath('data.outgoing_virtual_number', '+912249009902');
    }

    public function test_outbound_call_fails_cleanly_when_credentials_missing(): void
    {
        $baToken = $this->loginAs('branchadmin.mum@myconnect.com');
        $mumbaiEmp = User::where('email', 'telecaller1.mum@myconnect.com')->firstOrFail();

        $cust = $this->withHeader('Authorization', "Bearer {$baToken}")
            ->postJson('/api/v1/customers', [
                'name' => 'Test Caller',
                'phone' => '+919820012345',
            ])->json('data');

        $lead = $this->withHeader('Authorization', "Bearer {$baToken}")
            ->postJson('/api/v1/leads', [
                'customer_id' => $cust['id'],
                'title' => 'Call Test Lead',
                'source' => 'website',
                'assigned_to' => $mumbaiEmp->id,
            ])->json('data');

        $this->app['auth']->forgetGuards();
        $empToken = $this->loginAs('telecaller1.mum@myconnect.com');

        $this->withHeader('Authorization', "Bearer {$empToken}")
            ->postJson('/api/v1/calls/outbound', ['lead_id' => $lead['id']])
            ->assertStatus(422)
            ->assertJsonPath('code', 'TELEPHONY_NOT_CONFIGURED');
    }

    public function test_click_to_call_with_configured_exotel_adapter_and_rbac(): void
    {
        config([
            'integrations.telephony.providers.exotel.api_key' => 'test_key',
            'integrations.telephony.providers.exotel.api_token' => 'test_token',
            'integrations.telephony.providers.exotel.account_sid' => 'test_sid',
            'integrations.telephony.outgoing_virtual_number' => '+912249009902',
        ]);

        Http::fake([
            'https://api.exotel.com/*' => Http::response([
                'Call' => [
                    'Sid' => 'exo-sid-12345',
                    'Status' => 'in-progress',
                ],
            ], 200),
        ]);

        $baToken = $this->loginAs('branchadmin.mum@myconnect.com');
        $mumbaiEmp = User::where('email', 'telecaller1.mum@myconnect.com')->firstOrFail();

        $cust = $this->withHeader('Authorization', "Bearer {$baToken}")
            ->postJson('/api/v1/customers', [
                'name' => 'Exotel Customer',
                'phone' => '+919820067890',
            ])->json('data');

        $lead = $this->withHeader('Authorization', "Bearer {$baToken}")
            ->postJson('/api/v1/leads', [
                'customer_id' => $cust['id'],
                'title' => 'Exotel Outbound Lead',
                'source' => 'website',
                'assigned_to' => $mumbaiEmp->id,
            ])->json('data');

        $unassignedLead = $this->withHeader('Authorization', "Bearer {$baToken}")
            ->postJson('/api/v1/leads', [
                'customer_id' => $cust['id'],
                'title' => 'Unassigned Lead',
                'source' => 'manual_entry',
            ])->json('data');

        // Employee cannot call unassigned lead
        $this->app['auth']->forgetGuards();
        $empToken = $this->loginAs('telecaller1.mum@myconnect.com');

        $this->withHeader('Authorization', "Bearer {$empToken}")
            ->postJson('/api/v1/calls/outbound', ['lead_id' => $unassignedLead['id']])
            ->assertStatus(403)
            ->assertJsonPath('code', 'LEAD_NOT_ASSIGNED');

        // Employee can call assigned lead
        $callRes = $this->withHeader('Authorization', "Bearer {$empToken}")
            ->postJson('/api/v1/calls/outbound', ['lead_id' => $lead['id']]);

        $callRes->assertStatus(201)
            ->assertJsonPath('data.provider', 'exotel')
            ->assertJsonPath('data.provider_call_sid', 'exo-sid-12345')
            ->assertJsonPath('data.direction', 'outbound')
            ->assertJsonPath('data.virtual_number', '+912249009902');

        $callId = $callRes->json('data.id');

        // Log notes/disposition
        $this->withHeader('Authorization', "Bearer {$empToken}")
            ->patchJson("/api/v1/calls/{$callId}/notes", [
                'disposition' => 'Interested',
                'notes' => 'Customer wants a demo tomorrow.',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.disposition', 'Interested');

        // Webhook status update
        $this->postJson('/api/v1/telephony/webhooks/exotel', [
            'CallSid' => 'exo-sid-12345',
            'Direction' => 'outbound-api',
            'Status' => 'completed',
            'DialCallDuration' => 94,
            'RecordingUrl' => 'https://recordings.example.com/exo-sid-12345.mp3',
        ])->assertStatus(200)
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.duration_seconds', 94);

        // Inbound call webhook auto-identifies customer & lead
        $this->postJson('/api/v1/telephony/webhooks/exotel', [
            'CallSid' => 'exo-in-999',
            'Direction' => 'incoming',
            'From' => '+919820067890',
            'To' => '+912249009901',
            'CallStatus' => 'completed',
            'DialCallDuration' => 45,
        ])->assertStatus(201)
            ->assertJsonPath('data.direction', 'inbound')
            ->assertJsonPath('data.customer_id', $cust['id'])
            ->assertJsonPath('data.lead_id', $unassignedLead['id']);

        $this->assertDatabaseHas('lead_activities', [
            'lead_id' => $lead['id'],
            'activity_type' => 'call_initiated',
        ]);
    }
}
