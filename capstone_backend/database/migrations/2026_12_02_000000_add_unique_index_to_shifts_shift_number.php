<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Fix any existing duplicates first so the unique index can be added.
        $duplicates = DB::table('shifts')
            ->select('shift_number', DB::raw('COUNT(*) as total'))
            ->whereNotNull('shift_number')
            ->groupBy('shift_number')
            ->having('total', '>', 1)
            ->get();

        foreach ($duplicates as $duplicate) {
            $ids = DB::table('shifts')
                ->where('shift_number', $duplicate->shift_number)
                ->orderBy('id')
                ->pluck('id');

            // Keep the first record as-is, rename the rest.
            $ids->shift();

            foreach ($ids as $id) {
                DB::table('shifts')->where('id', $id)->update([
                    'shift_number' => $duplicate->shift_number . '-' . $id,
                ]);
            }
        }

        Schema::table('shifts', function (Blueprint $table) {
            $table->unique('shift_number');
        });
    }

    public function down(): void
    {
        Schema::table('shifts', function (Blueprint $table) {
            $table->dropUnique(['shift_number']);
        });
    }
};
