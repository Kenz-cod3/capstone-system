<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('shifts', function (Blueprint $table) {
            $table->id();
            $table->string('shift_number')->nullable();

            $table->foreignId('opened_by')->constrained('users');

            // Aling drawer ang shift: inn (booking) o restaurant
            $table->enum('department', ['inn', 'restaurant'])->default('inn');

            $table->decimal('starting_cash', 10, 2);

            $table->decimal('expected_cash', 10, 2)->nullable();
            $table->decimal('closed_cash', 10, 2)->nullable();

            $table->timestamp('opened_at')->useCurrent();
            $table->timestamp('closed_at')->nullable();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('shifts');
    }
};