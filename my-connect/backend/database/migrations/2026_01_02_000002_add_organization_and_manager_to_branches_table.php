<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('branches', function (Blueprint $table) {
            $table->foreignId('organization_id')
                ->nullable()
                ->after('id')
                ->constrained('organizations')
                ->nullOnDelete();

            $table->foreignId('branch_manager_id')
                ->nullable()
                ->after('organization_id')
                ->constrained('users')
                ->nullOnDelete();

            // Replace global code unique with per-organization unique
            $table->dropUnique('branches_code_unique');
            $table->unique(['organization_id', 'code'], 'branches_org_code_unique');
            $table->index(['organization_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::table('branches', function (Blueprint $table) {
            $table->dropIndex(['organization_id', 'status']);
            $table->dropUnique('branches_org_code_unique');
            $table->unique('code', 'branches_code_unique');
            $table->dropConstrainedForeignId('branch_manager_id');
            $table->dropConstrainedForeignId('organization_id');
        });
    }
};
