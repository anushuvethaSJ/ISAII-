<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->foreignId('organization_id')
                ->nullable()
                ->after('id')
                ->constrained('organizations')
                ->nullOnDelete();

            $table->string('designation', 100)->nullable()->after('employee_code');
            $table->date('joining_date')->nullable()->after('designation');
            $table->boolean('must_change_password')->default(false)->after('password');

            $table->index(['organization_id', 'branch_id', 'role'], 'users_org_branch_role_idx');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropIndex('users_org_branch_role_idx');
            $table->dropColumn(['designation', 'joining_date', 'must_change_password']);
            $table->dropConstrainedForeignId('organization_id');
        });
    }
};
