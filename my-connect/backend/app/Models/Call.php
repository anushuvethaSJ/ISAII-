<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class Call extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'call_code',
        'provider',
        'provider_call_sid',
        'provider_recording_id',
        'direction',
        'virtual_number',
        'organization_id',
        'branch_id',
        'employee_id',
        'customer_id',
        'lead_id',
        'agent_phone',
        'customer_phone',
        'status',
        'duration_seconds',
        'recording_url',
        'recording_status',
        'recording_storage_path',
        'recording_mime_type',
        'recording_size_bytes',
        'recording_duration_seconds',
        'recording_error',
        'disposition',
        'disposition_at',
        'notes',
        'started_at',
        'ended_at',
        'raw_webhook_payload',
    ];

    protected $hidden = [
        'recording_url',
        'recording_storage_path',
        'raw_webhook_payload',
    ];

    protected function casts(): array
    {
        return [
            'duration_seconds' => 'integer',
            'recording_size_bytes' => 'integer',
            'recording_duration_seconds' => 'integer',
            'disposition_at' => 'datetime',
            'started_at' => 'datetime',
            'ended_at' => 'datetime',
            'raw_webhook_payload' => 'array',
        ];
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'employee_id');
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function lead(): BelongsTo
    {
        return $this->belongsTo(Lead::class);
    }

    public function evaluations(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(CallEvaluation::class, 'call_id')->orderByDesc('id');
    }
}
