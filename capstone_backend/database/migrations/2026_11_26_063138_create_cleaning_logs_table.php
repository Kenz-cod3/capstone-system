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
        Schema::create('cleaning_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('room_id')->constrained('rooms')->cascadeOnDelete();
            $table->foreignId('booking_id')->nullable()->constrained('bookings')->nullOnDelete();
            $table->foreignId('housekeeper_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            $table->index(['housekeeper_id', 'completed_at']);
            $table->index(['room_id', 'completed_at']);
        });

        Schema::table('room_incidents', function (Blueprint $table) {
            $table->foreignId('cleaning_log_id')->nullable()->after('booking_id')
                ->constrained('cleaning_logs')->nullOnDelete();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('room_incidents', function (Blueprint $table) {
            $table->dropConstrainedForeignId('cleaning_log_id');
        });

        Schema::dropIfExists('cleaning_logs');
    }
};