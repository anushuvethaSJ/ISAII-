<?php

namespace App\Http\Controllers\Api;

use App\Models\TelephonySetting;
use App\Services\AuditService;
use App\Services\Integrations\Telephony\TelephonyProviderFactory;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class TelephonySettingController extends BaseApiController
{
    public function __construct(
        protected TelephonyProviderFactory $providerFactory,
        protected AuditService $auditService
    ) {}

    /**
     * Get centralized telephony settings and configuration readiness (no secrets exposed).
     * GET /api/v1/telephony/settings
     */
    public function show(): JsonResponse
    {
        $setting = TelephonySetting::with('updatedBy:id,name,email')->first();
        $provider = $setting?->provider ?? config('integrations.telephony.default', 'exotel');

        $incoming = $setting?->incoming_virtual_number ?: config('integrations.telephony.incoming_virtual_number');
        $outgoing = $setting?->outgoing_virtual_number
            ?: config('integrations.telephony.outgoing_virtual_number')
            ?: config("integrations.telephony.providers.{$provider}.caller_id");

        return $this->sendResponse([
            'provider' => $provider,
            'incoming_virtual_number' => $incoming,
            'outgoing_virtual_number' => $outgoing,
            'is_active' => $setting ? $setting->is_active : true,
            'is_configured' => $this->providerFactory->isConfigured(),
            'updated_at' => $setting?->updated_at?->toIso8601String(),
            'updated_by' => $setting?->updatedBy,
        ], 'Telephony settings retrieved successfully.');
    }

    /**
     * Update centralized telephony provider & virtual numbers (Super Admin only).
     * PUT /api/v1/telephony/settings
     */
    public function update(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'provider' => ['required', Rule::in(['exotel', 'plivo'])],
            'incoming_virtual_number' => ['nullable', 'string', 'max:30'],
            'outgoing_virtual_number' => ['nullable', 'string', 'max:30'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $setting = TelephonySetting::first() ?? new TelephonySetting();
        $setting->fill([
            'provider' => $validated['provider'],
            'incoming_virtual_number' => $validated['incoming_virtual_number'] ?? $setting->incoming_virtual_number,
            'outgoing_virtual_number' => $validated['outgoing_virtual_number'] ?? $setting->outgoing_virtual_number,
            'is_active' => $validated['is_active'] ?? true,
            'updated_by' => $request->user()->id,
        ]);
        $setting->save();

        $this->auditService->log($request->user(), 'telephony_settings_updated', $request, [
            'provider' => $setting->provider,
            'has_incoming_number' => !empty($setting->incoming_virtual_number),
            'has_outgoing_number' => !empty($setting->outgoing_virtual_number),
        ]);

        return $this->show();
    }
}
