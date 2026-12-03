<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            $table->decimal('damage_fee', 10, 2)->default(0)->after('total_price');
        });

        Schema::table('room_incidents', function (Blueprint $table) {
            $table->foreignId('charged_booking_id')
                ->nullable()
                ->after('booking_id')
                ->constrained('bookings')
                ->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('room_incidents', function (Blueprint $table) {
            $table->dropConstrainedForeignId('charged_booking_id');
        });

        Schema::table('bookings', function (Blueprint $table) {
            $table->dropColumn('damage_fee');
        });
    }
};