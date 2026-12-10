<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('customers', function (Blueprint $table) {
            $table->id();
            $table->string('customer_code', 50)->unique();
            $table->foreignId('organization_id')->constrained('organizations')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches')->cascadeOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('name', 150);
            $table->string('phone', 25);
            $table->string('alternate_phone', 25)->nullable();
            $table->string('email', 191)->nullable();
            $table->text('address')->nullable();
            $table->string('city', 100)->nullable();
            $table->string('state', 100)->nullable();
            $table->string('pincode', 20)->nullable();
            $table->enum('status', ['active', 'inactive'])->default('active');
            $table->timestamps();
            $table->softDeletes();

            $table->index(['organization_id', 'branch_id', 'status'], 'customers_org_branch_status_idx');
            $table->index(['organization_id', 'phone'], 'customers_org_phone_idx');
            $table->index(['organization_id', 'alternate_phone'], 'customers_org_alt_phone_idx');
            $table->index(['organization_id', 'email'], 'customers_org_email_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('customers');
    }
};
