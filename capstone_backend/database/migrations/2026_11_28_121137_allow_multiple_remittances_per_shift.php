
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Create normal index first to preserve foreign key support.
        Schema::table('remittances', function (Blueprint $table) {
            $table->index('shift_id', 'remittances_shift_id_index');
        });

        // Remove unique constraint to allow multiple remittances per shift.
        Schema::table('remittances', function (Blueprint $table) {
            $table->dropUnique('remittances_shift_id_unique');
        });
    }

    public function down(): void
    {
        // Do not restore unique constraint because multiple records
        // may already exist for the same shift.
    }
};
