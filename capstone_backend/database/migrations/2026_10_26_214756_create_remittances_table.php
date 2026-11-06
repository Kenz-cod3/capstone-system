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
        Schema::create('remittances', function (Blueprint $table) {
            $table->id();
            $table->foreignId('shift_id')->unique()->constrained('shifts');
            $table->foreignId('staff_id')->constrained('users');

            // what the system computed vs. what the staff actually counted
            $table->decimal('expected_cash', 10, 2);
            $table->decimal('counted_cash', 10, 2);
            $table->decimal('variance', 10, 2);        // counted - expected

            $table->decimal('remit_amount', 10, 2);    // cash handed to admin
            $table->decimal('float_kept', 10, 2);      // stays in drawer -> next starting_cash
            $table->string('staff_remarks')->nullable();

            // admin side
            $table->enum('status', ['pending', 'received', 'discrepancy'])->default('pending');
            $table->foreignId('received_by')->nullable()->constrained('users');
            $table->decimal('received_amount', 10, 2)->nullable();
            $table->string('admin_remarks')->nullable();
            $table->timestamp('received_at')->nullable();

            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('remittances');
    }
};
