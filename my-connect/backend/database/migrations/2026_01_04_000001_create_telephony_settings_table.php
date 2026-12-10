<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('telephony_settings', function (Blueprint $table) {
            $table->id();
            $table->enum('provider', ['exotel', 'plivo'])->default('exotel');
            $table->string('incoming_virtual_number', 30)->nullable();
            $table->string('outgoing_virtual_number', 30)->nullable();
            $table->boolean('is_active')->default(true);
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('telephony_settings');
    }
};
