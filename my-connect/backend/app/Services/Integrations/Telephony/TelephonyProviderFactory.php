<?php

namespace App\Services\Integrations\Telephony;

use App\Models\TelephonySetting;

class TelephonyProviderFactory
{
    public function resolve(?string $overrideProvider = null): TelephonyProviderInterface
    {
        $setting = TelephonySetting::query()->first();
        $provider = $overrideProvider ?: ($setting?->provider ?? config('integrations.telephony.default', 'exotel'));

        if ($provider === 'plivo') {
            $cfg = config('integrations.telephony.providers.plivo');
            $outgoing = $setting?->outgoing_virtual_number
                ?: config('integrations.telephony.outgoing_virtual_number')
                ?: ($cfg['caller_id'] ?? null);

            return new PlivoTelephonyAdapter(
                $cfg['auth_id'] ?? null,
                $cfg['auth_token'] ?? null,
                $outgoing
            );
        }

        $cfg = config('integrations.telephony.providers.exotel');
        $outgoing = $setting?->outgoing_virtual_number
            ?: config('integrations.telephony.outgoing_virtual_number')
            ?: ($cfg['caller_id'] ?? null);

        return new ExotelTelephonyAdapter(
            $cfg['api_key'] ?? null,
            $cfg['api_token'] ?? null,
            $cfg['subdomain'] ?? 'api.exotel.com',
            $cfg['account_sid'] ?? null,
            $outgoing
        );
    }

    public function getActiveProviderName(): string
    {
        $setting = TelephonySetting::query()->first();
        return $setting?->provider ?? config('integrations.telephony.default', 'exotel');
    }

    public function isConfigured(): bool
    {
        $adapter = $this->resolve();
        if (method_exists($adapter, 'isConfigured')) {
            return $adapter->isConfigured();
        }
        return false;
    }
}
