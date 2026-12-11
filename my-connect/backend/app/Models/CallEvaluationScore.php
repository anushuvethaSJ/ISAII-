<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CallEvaluationScore extends Model
{
    protected $fillable = [
        'evaluation_id',
        'criterion_id',
        'criterion_name',
        'max_score',
        'weight',
        'assigned_score',
        'remarks',
    ];

    protected function casts(): array
    {
        return [
            'max_score' => 'float',
            'weight' => 'float',
            'assigned_score' => 'float',
        ];
    }

    public function evaluation(): BelongsTo
    {
        return $this->belongsTo(CallEvaluation::class, 'evaluation_id');
    }
}
