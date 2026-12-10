<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('calls', function (Blueprint $table) {
            $table->string('provider_recording_id', 150)->nullable()->after('provider_call_sid');
            $table->enum('recording_status', [
                'pending',
                'processing',
                'available',
                'failed',
                'not_available',
            ])->default('pending')->after('recording_url');
            $table->string('recording_storage_path', 500)->nullable()->after('recording_status');
            $table->string('recording_mime_type', 80)->nullable()->after('recording_storage_path');
            $table->unsignedBigInteger('recording_size_bytes')->nullable()->after('recording_mime_type');
            $table->unsignedInteger('recording_duration_seconds')->nullable()->after('recording_size_bytes');
            $table->string('recording_error', 500)->nullable()->after('recording_duration_seconds');
            $table->timestamp('disposition_at')->nullable()->after('notes');

            $table->index(['recording_status', 'created_at'], 'calls_recording_status_idx');
        });
    }

    public function down(): void
    {
        Schema::table('calls', function (Blueprint $table) {
            $table->dropIndex('calls_recording_status_idx');
            $table->dropColumn([
                'provider_recording_id',
                'recording_status',
                'recording_storage_path',
                'recording_mime_type',
                'recording_size_bytes',
                'recording_duration_seconds',
                'recording_error',
                'disposition_at',
            ]);
        });
    }
};
