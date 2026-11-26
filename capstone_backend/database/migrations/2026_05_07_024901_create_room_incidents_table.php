<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('room_incidents', function (Blueprint $table) {
            $table->id();

            // ROOM
            $table->foreignId('room_id')
                ->constrained('rooms')
                ->cascadeOnDelete();

            // CLEANER / STAFF WHO REPORTED
            $table->foreignId('cleaner_id')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            // STAFF WHO RESOLVED
            $table->foreignId('resolved_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();

            // OPTIONAL BOOKING REFERENCE
            $table->foreignId('booking_id')
                ->nullable()
                ->constrained('bookings')
                ->nullOnDelete();

            /*
             * damaged = broken item
             * lost    = missing item
             * found   = found item
             */
            $table->enum('report_type', [
                'damaged',
                'lost',
                'found',
            ]);

            /*
             * pending   = newly reported
             * repairing = under repair
             * resolved  = fixed/completed
             */
            $table->enum('status', [
                'pending',
                'repairing',
                'resolved',
            ])->default('pending');

            // DETAILS
            $table->text('note');

            // PRICE OF THE DAMAGE (reference lang para sa staff)
            $table->decimal('damage_cost', 10, 2)->nullable();

            // kapag may value, bayad/settled na ang damage ng guest
            $table->timestamp('settled_at')->nullable();

            // E-PAYMENT (QR Ph)
            $table->string('payment_intent_id')->nullable()->index();
            $table->string('payment_status')->nullable();      // pending | paid
            $table->string('settled_via')->nullable();         // cash | qrph
            $table->unsignedBigInteger('qr_requested_by')->nullable(); // staff na nag-generate ng QR

            // PHOTO EVIDENCE (multiple photos supported via JSON)
            $table->json('photos')->nullable();

            // DATES
            $table->timestamp('reported_at')->nullable();
            $table->timestamp('resolved_at')->nullable();

            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('room_incidents');
    }
};
