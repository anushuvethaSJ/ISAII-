<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('quality_scorecards', function (Blueprint $table) {
            $table->id();
            $table->foreignId('organization_id')->nullable()->constrained('organizations')->nullOnDelete();
            $table->string('name', 150);
            $table->text('description')->nullable();
            $table->unsignedInteger('version')->default(1);
            $table->decimal('passing_percentage', 5, 2)->default(70.00);
            $table->boolean('is_default')->default(false);
            $table->boolean('is_active')->default(true);
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['organization_id', 'is_active', 'is_default'], 'qs_org_active_default_idx');
        });

        Schema::create('quality_scorecard_criteria', function (Blueprint $table) {
            $table->id();
            $table->foreignId('scorecard_id')->constrained('quality_scorecards')->cascadeOnDelete();
            $table->unsignedInteger('sort_order')->default(1);
            $table->string('name', 150);
            $table->text('description')->nullable();
            $table->decimal('max_score', 6, 2)->default(10.00);
            $table->decimal('weight', 5, 2)->default(1.00);
            $table->timestamps();

            $table->index(['scorecard_id', 'sort_order'], 'qsc_scorecard_order_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('quality_scorecard_criteria');
        Schema::dropIfExists('quality_scorecards');
    }
};
