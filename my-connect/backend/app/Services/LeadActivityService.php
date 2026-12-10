<?php

namespace App\Services;

use App\Models\Lead;
use App\Models\LeadActivity;
use App\Models\User;

class LeadActivityService
{
    public function record(
        Lead $lead,
        ?User $actor,
        string $activityType,
        string $description,
        array $metadata = []
    ): LeadActivity {
        return LeadActivity::create([
            'lead_id' => $lead->id,
            'customer_id' => $lead->customer_id,
            'performed_by' => $actor?->id,
            'activity_type' => $activityType,
            'description' => $description,
            'metadata' => !empty($metadata) ? $metadata : null,
            'created_at' => now(),
        ]);
    }
}
