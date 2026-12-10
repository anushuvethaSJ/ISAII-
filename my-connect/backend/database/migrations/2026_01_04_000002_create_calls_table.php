<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('calls', function (Blueprint $table) {
            $table->id();
            $table->string('call_code', 50)->unique();
            $table->enum('provider', ['exotel', 'plivo'])->default('exotel');
            $table->string('provider_call_sid', 150)->nullable()->index();
            $table->enum('direction', ['outbound', 'inbound'])->default('outbound');
            $table->string('virtual_number', 30)->nullable();
            $table->foreignId('organization_id')->nullable()->constrained('organizations')->nullOnDelete();
            $table->foreignId('branch_id')->nullable()->constrained('branches')->nullOnDelete();
            $table->foreignId('employee_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->foreignId('lead_id')->nullable()->constrained('leads')->nullOnDelete();
            $table->string('agent_phone', 30)->nullable();
            $table->string('customer_phone', 30);
            $table->enum('status', [
                'initiated',
                'ringing',
                'in_progress',
                'completed',
                'missed',
                'busy',
                'failed',
                'no_answer',
            ])->default('initiated');
            $table->unsignedInteger('duration_seconds')->default(0);
            $table->string('recording_url', 500)->nullable();
            $table->string('disposition', 100)->nullable();
            $table->text('notes')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('ended_at')->nullable();
            $table->json('raw_webhook_payload')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['organization_id', 'branch_id', 'status'], 'calls_org_branch_status_idx');
            $table->index(['employee_id', 'created_at'], 'calls_employee_created_idx');
            $table->index(['lead_id', 'created_at'], 'calls_lead_created_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('calls');
    }
};
