<?php

namespace App\Services;

use App\Models\BookingPayment;
use App\Models\Booking;
use App\Models\CashTransaction;
use App\Models\RoomIncident;
use App\Models\Shift;
use Illuminate\Support\Facades\Log;

class DamagePaymentService
{
    public static function record(
        RoomIncident $incident,
        string $method,
        ?int $receivedBy = null,
        ?string $reference = null
    ): ?BookingPayment {

        // Walang booking, walang mapagtatalian ng payment
        if (!$incident->booking_id) {
            Log::warning('DamagePaymentService: incident has no booking', [
                'incident_id' => $incident->id,
            ]);

            return null;
        }

        // Iwas double row kung na-record na
        $existing = BookingPayment::where('incident_id', $incident->id)
            ->where('payment_status', 'paid')
            ->first();

        if ($existing) {
            return $existing;
        }

        // Receipt number (kapareho ng BookingPaymentController)
        $last = BookingPayment::whereNotNull('receipt_number')
            ->latest('id')
            ->first();

        $next = $last ? ((int) substr($last->receipt_number, -6)) + 1 : 1;

        $receiptNumber = 'OR-' . date('Y') . '-' . str_pad($next, 6, '0', STR_PAD_LEFT);

        // Cash lang ang may shift
        $shift = null;

        if ($method === 'cash' && $receivedBy) {
            $shift = Shift::where('opened_by', $receivedBy)
                ->whereNull('closed_at')
                ->latest('opened_at')
                ->first();
        }

        $payment = BookingPayment::create([
            'booking_id'      => $incident->booking_id,
            'incident_id'     => $incident->id,
            'shift_id'        => $shift?->id,
            'receipt_number'  => $receiptNumber,
            'amount'          => $incident->damage_cost,
            'payment_method'  => $method,
            'payment_status'  => 'paid',
            'gcash_reference' => $method === 'gcash' ? $reference : null,
            'bank_reference'  => $method === 'qrph' ? $reference : null,
            'received_by'     => $receivedBy,
            'payment_date'    => now(),
        ]);

        // I-update ang expected cash ng shift
        if ($shift) {
            $cashPaid = BookingPayment::where('shift_id', $shift->id)
                ->where('payment_status', 'paid')
                ->where('payment_method', 'cash')
                ->sum('amount');

            $refunds = BookingPayment::where('shift_id', $shift->id)
                ->where('payment_status', 'refunded')
                ->where('payment_method', 'cash')
                ->sum('amount');

            $payIn = CashTransaction::where('shift_id', $shift->id)
                ->where('type', 'pay_in')
                ->sum('amount');

            $payOut = CashTransaction::where('shift_id', $shift->id)
                ->where('type', 'pay_out')
                ->sum('amount');

            $shift->update([
                'expected_cash' => $shift->starting_cash + $cashPaid - $refunds + $payIn - $payOut,
            ]);
        }

        return $payment;
    }

    // Kapag fully paid na ang booking (rooms + damage fee), settled na ang mga na-charge na damage
    public static function settleChargedForBooking(Booking $booking): void
    {
        $damageFee = (float) $booking->damage_fee;

        if ($damageFee <= 0) {
            return;
        }

        $paid = (float) BookingPayment::where('booking_id', $booking->id)
            ->where('payment_status', 'paid')
            ->whereNull('incident_id')
            ->sum('amount');

        if ($paid < (float) $booking->total_price + $damageFee) {
            return;
        }

        RoomIncident::where('charged_booking_id', $booking->id)
            ->whereNull('settled_at')
            ->update([
                'settled_at'     => now(),
                'payment_status' => 'paid',
                'settled_via'    => 'booking',
            ]);
    }
}