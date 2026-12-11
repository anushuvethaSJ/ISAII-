<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->foreignId('team_leader_id')
                ->nullable()
                ->after('branch_id')
                ->constrained('users')
                ->nullOnDelete();

            $table->index(['branch_id', 'team_leader_id'], 'users_branch_tl_idx');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropIndex('users_branch_tl_idx');
            $table->dropConstrainedForeignId('team_leader_id');
        });
    }
};
