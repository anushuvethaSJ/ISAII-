<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QualityScorecardCriterion extends Model
{
    protected $table = 'quality_scorecard_criteria';

    protected $fillable = [
        'scorecard_id',
        'sort_order',
        'name',
        'description',
        'max_score',
        'weight',
    ];

    protected function casts(): array
    {
        return [
            'sort_order' => 'integer',
            'max_score' => 'float',
            'weight' => 'float',
        ];
    }

    public function scorecard(): BelongsTo
    {
        return $this->belongsTo(QualityScorecard::class, 'scorecard_id');
    }
}
