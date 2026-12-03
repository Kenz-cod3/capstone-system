<?php

namespace Database\Seeders;

use App\Models\Booking;
use App\Models\Room;
use App\Models\RoomIncident;
use App\Models\User;
use App\Models\WalkInGuest;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

/**
 * Sample data para ma-test ang walk-in damage carry-over:
 *  - Guest      : Maria Labo (walk-in)
 *  - Reporter   : Crim Densada (housekeeper)
 *  - Report     : damaged room, unsettled (para lumabas sa banner)
 *
 * Run: php artisan db:seed --class=WalkInDamageSampleSeeder
 */
class WalkInDamageSampleSeeder extends Seeder
{
    public function run(): void
    {
        // Reporter — existing housekeeper kung meron na.
        $reporter = User::where('first_name', 'Crim')
            ->where('last_name', 'Densada')
            ->first();

        if (! $reporter) {
            $reporter = User::create([
                'first_name' => 'Crim',
                'middle_name' => null,
                'last_name' => 'Densada',
                'email' => 'housekeeper@gmail.com',
                'password' => Hash::make('123456'),
                'role' => 'housekeeper',
                'is_active' => true,
            ]);
        }

        // Walk-in guest — existing Maria Labo kung meron na.
        $guest = WalkInGuest::where('first_name', 'Maria')
            ->where('last_name', 'Labo')
            ->first();

        if (! $guest) {
            $guest = WalkInGuest::create([
                'created_by' => $reporter->id,
                'first_name' => 'Maria',
                'middle_name' => 'Kang',
                'last_name' => 'Labo',
                'contact_number' => '09123456789',
                'address' => 'Sample Address',
            ]);
        }

        // Gamitin ang pinakahuling walk-in booking ng guest. Kung wala,
        // gumawa ng simpleng checked-out booking para may mapag-linkan.
        $booking = Booking::where('walk_in_guest_id', $guest->id)
            ->latest('id')
            ->first();

        if (! $booking) {
            $booking = Booking::create([
                'walk_in_guest_id' => $guest->id,
                'created_by' => $reporter->id,
                'booking_type' => 'walk_in',
                'booking_reference' => 'BOOK-SAMPLE-' . strtoupper(uniqid()),
                'total_price' => 1000,
                'damage_fee' => 0,
            ]);
        }

        // Room na may damage. Room 03 ang ginamit sa latest booking ni Maria
        // Labo at maintenance na ito, kaya safe gamitin.
        $room = Room::where('id', 3)->first()
            ?? Room::where('status', 'maintenance')->first()
            ?? Room::firstOrFail();

        // Idempotent: isang sample report lang; i-reset sa unsettled kapag
        // ni-run ulit para laging makita sa banner.
        $incident = RoomIncident::firstOrNew([
            'booking_id' => $booking->id,
            'room_id' => $room->id,
            'report_type' => 'damaged',
            'note' => 'Sample damage report: broken bathroom mirror.',
        ]);

        $incident->fill([
            'cleaner_id' => $reporter->id,
            'status' => 'pending',
            'damage_cost' => 500,
            'photos' => [],
            'reported_at' => now(),
            'settled_at' => null,
            'settled_via' => null,
            'payment_status' => null,
            'payment_intent_id' => null,
            'charged_booking_id' => null,
        ])->save();

        $room->update([
            'status' => 'maintenance',
            'has_damage' => true,
        ]);

        $this->command?->info(
            'Sample damage report ready: ' .
            "{$reporter->first_name} {$reporter->last_name} reported " .
            "₱" . number_format((float) $incident->damage_cost, 2) .
            " damage for {$guest->first_name} {$guest->last_name} " .
            "(Room {$room->room_number}, incident #{$incident->id})."
        );
    }
}
