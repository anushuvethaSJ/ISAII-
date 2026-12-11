<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('employee_targets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('organization_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('employee_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->date('period_start');
            $table->date('period_end');
            $table->unsignedInteger('target_calls')->default(0);
            $table->unsignedInteger('target_conversions')->default(0);
            $table->timestamps();

            $table->index(['organization_id', 'branch_id', 'period_start', 'period_end'], 'targets_org_branch_period_idx');
            $table->index(['employee_id', 'period_start', 'period_end'], 'targets_emp_period_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('employee_targets');
    }
};
