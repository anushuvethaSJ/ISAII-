<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('evaluation_disputes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('organization_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('evaluation_id')->constrained('call_evaluations')->cascadeOnDelete();
            $table->foreignId('employee_id')->constrained('users')->cascadeOnDelete();
            $table->text('reason');
            $table->enum('status', ['pending', 'accepted', 'rejected', 'resolved'])->default('pending');
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->text('resolution_comments')->nullable();
            $table->timestamp('resolved_at')->nullable();
            $table->timestamps();

            $table->index(['organization_id', 'branch_id', 'status'], 'ed_org_branch_status_idx');
            $table->index(['employee_id', 'status'], 'ed_emp_status_idx');
        });

        Schema::create('coaching_sessions', function (Blueprint $table) {
            $table->id();
            $table->string('coaching_code', 50)->unique();
            $table->foreignId('organization_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('employee_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('assigned_by')->constrained('users')->cascadeOnDelete();
            $table->foreignId('evaluation_id')->nullable()->constrained('call_evaluations')->nullOnDelete();
            $table->foreignId('task_id')->nullable()->constrained('tasks')->nullOnDelete();
            $table->string('title', 200);
            $table->text('improvement_areas');
            $table->text('coaching_goals');
            $table->text('notes')->nullable();
            $table->text('employee_response')->nullable();
            $table->timestamp('acknowledged_at')->nullable();
            $table->timestamp('due_at');
            $table->enum('status', ['scheduled', 'in_progress', 'completed', 'cancelled'])->default('scheduled');
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            $table->index(['organization_id', 'branch_id', 'status'], 'cs_org_branch_status_idx');
            $table->index(['employee_id', 'status'], 'cs_emp_status_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('coaching_sessions');
        Schema::dropIfExists('evaluation_disputes');
    }
};
