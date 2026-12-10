<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('leads', function (Blueprint $table) {
            $table->id();
            $table->string('lead_code', 50)->unique();
            $table->foreignId('organization_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('customer_id')->constrained('customers')->cascadeOnDelete();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('title', 200);
            $table->enum('source', [
                'website',
                'social_media',
                'advertisement',
                'referral',
                'walk_in',
                'manual_entry',
                'other',
            ])->default('manual_entry');
            $table->string('product_interest', 150)->nullable();
            $table->text('description')->nullable();
            $table->enum('priority', ['low', 'medium', 'high', 'urgent'])->default('medium');
            $table->enum('status', [
                'new',
                'assigned',
                'contacted',
                'interested',
                'not_interested',
                'follow_up',
                'converted',
                'lost',
            ])->default('new');
            $table->timestamp('next_follow_up_at')->nullable();
            $table->timestamp('assigned_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['organization_id', 'branch_id', 'status'], 'leads_org_branch_status_idx');
            $table->index(['assigned_to', 'status'], 'leads_assignee_status_idx');
            $table->index(['customer_id'], 'leads_customer_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('leads');
    }
};
