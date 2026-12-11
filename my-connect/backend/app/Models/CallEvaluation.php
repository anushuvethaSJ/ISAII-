<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CallEvaluation extends Model
{
    protected $fillable = [
        'evaluation_code',
        'organization_id',
        'branch_id',
        'call_id',
        'employee_id',
        'reviewer_id',
        'scorecard_id',
        'scorecard_version',
        'scorecard_name',
        'passing_percentage',
        'total_score',
        'max_possible_score',
        'percentage',
        'status',
        'is_re_evaluation',
        'parent_evaluation_id',
        'audio_available',
        'general_feedback',
        'improvement_suggestions',
        'evaluated_at',
    ];

    protected function casts(): array
    {
        return [
            'scorecard_version' => 'integer',
            'passing_percentage' => 'float',
            'total_score' => 'float',
            'max_possible_score' => 'float',
            'percentage' => 'float',
            'is_re_evaluation' => 'boolean',
            'audio_available' => 'boolean',
            'evaluated_at' => 'datetime',
        ];
    }

    public function call(): BelongsTo
    {
        return $this->belongsTo(Call::class);
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'employee_id');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewer_id');
    }

    public function scorecard(): BelongsTo
    {
        return $this->belongsTo(QualityScorecard::class, 'scorecard_id');
    }

    public function parentEvaluation(): BelongsTo
    {
        return $this->belongsTo(CallEvaluation::class, 'parent_evaluation_id');
    }

    public function scores(): HasMany
    {
        return $this->hasMany(CallEvaluationScore::class, 'evaluation_id');
    }

    public function disputes(): HasMany
    {
        return $this->hasMany(EvaluationDispute::class, 'evaluation_id')->orderByDesc('id');
    }
}
