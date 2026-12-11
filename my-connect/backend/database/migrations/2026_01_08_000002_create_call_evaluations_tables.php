<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('call_evaluations', function (Blueprint $table) {
            $table->id();
            $table->string('evaluation_code', 50)->unique();
            $table->foreignId('organization_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('call_id')->constrained('calls')->cascadeOnDelete();
            $table->foreignId('employee_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('reviewer_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('scorecard_id')->constrained('quality_scorecards')->restrictOnDelete();
            $table->unsignedInteger('scorecard_version');
            $table->string('scorecard_name', 150);
            $table->decimal('passing_percentage', 5, 2);
            $table->decimal('total_score', 8, 2);
            $table->decimal('max_possible_score', 8, 2);
            $table->decimal('percentage', 5, 2);
            $table->enum('status', ['passed', 'needs_improvement', 'failed']);
            $table->boolean('is_re_evaluation')->default(false);
            $table->foreignId('parent_evaluation_id')->nullable()->constrained('call_evaluations')->nullOnDelete();
            $table->boolean('audio_available')->default(false);
            $table->text('general_feedback')->nullable();
            $table->text('improvement_suggestions')->nullable();
            $table->timestamp('evaluated_at');
            $table->timestamps();

            $table->index(['organization_id', 'branch_id', 'evaluated_at'], 'ce_org_branch_date_idx');
            $table->index(['employee_id', 'evaluated_at'], 'ce_emp_date_idx');
            $table->index(['call_id', 'is_re_evaluation'], 'ce_call_reeval_idx');
        });

        Schema::create('call_evaluation_scores', function (Blueprint $table) {
            $table->id();
            $table->foreignId('evaluation_id')->constrained('call_evaluations')->cascadeOnDelete();
            $table->foreignId('criterion_id')->nullable()->constrained('quality_scorecard_criteria')->nullOnDelete();
            $table->string('criterion_name', 150);
            $table->decimal('max_score', 6, 2);
            $table->decimal('weight', 5, 2);
            $table->decimal('assigned_score', 6, 2);
            $table->text('remarks')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('call_evaluation_scores');
        Schema::dropIfExists('call_evaluations');
    }
};
