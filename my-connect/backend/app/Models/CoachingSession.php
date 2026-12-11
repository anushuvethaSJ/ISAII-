<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CoachingSession extends Model
{
    protected $fillable = [
        'coaching_code',
        'organization_id',
        'branch_id',
        'employee_id',
        'assigned_by',
        'evaluation_id',
        'task_id',
        'title',
        'improvement_areas',
        'coaching_goals',
        'notes',
        'employee_response',
        'acknowledged_at',
        'due_at',
        'status',
        'completed_at',
    ];

    protected function casts(): array
    {
        return [
            'acknowledged_at' => 'datetime',
            'due_at' => 'datetime',
            'completed_at' => 'datetime',
        ];
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'employee_id');
    }

    public function assignedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_by');
    }

    public function evaluation(): BelongsTo
    {
        return $this->belongsTo(CallEvaluation::class, 'evaluation_id');
    }

    public function task(): BelongsTo
    {
        return $this->belongsTo(Task::class, 'task_id');
    }
}
