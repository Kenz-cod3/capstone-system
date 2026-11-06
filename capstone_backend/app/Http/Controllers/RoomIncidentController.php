<?php

namespace App\Http\Controllers;

use App\Events\DashboardUpdated;
use App\Events\NotificationCreated;
use App\Models\BookedRoom;
use App\Models\Notification;
use App\Models\Room;
use App\Models\RoomIncident;
use App\Models\User;
use App\Services\MailService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class RoomIncidentController extends Controller
{
    /*
    |--------------------------------------------------------------------------
    | GET ALL INCIDENTS WITH PAGINATION
    |--------------------------------------------------------------------------
    */

    public function index(Request $request)
    {
        $perPage = (int) ($request->per_page ?? 10);

        if ($perPage < 1) $perPage = 1;
        if ($perPage > 100) $perPage = 100;

        $reports = RoomIncident::with([
            'room',
            'cleaner',
            'resolvedBy',
            'booking.user',
            'booking.walkInGuest'
        ])
            ->latest()
            ->paginate($perPage);

        // Alamin kung aling reports ang na-notify na ang guest
        // (para "Resend" ang ipakita ng button sa frontend)
        $notified = Notification::whereIn('room_incident_id', $reports->pluck('id'))
            ->get(['room_incident_id', 'user_id'])
            ->groupBy('room_incident_id');

        $reports->getCollection()->transform(function ($r) use ($notified) {
            $guestUserId = $r->booking?->user_id;

            $r->setAttribute(
                'guest_notified',
                (bool) ($guestUserId
                    && $notified->get($r->id, collect())->contains('user_id', $guestUserId))
            );

            return $r;
        });

        return response()->json([
            'data' => $reports->getCollection(),
            'current_page' => $reports->currentPage(),
            'last_page' => $reports->lastPage(),
            'per_page' => $reports->perPage(),
            'total' => $reports->total(),
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | GUEST DAMAGE HISTORY
    | Gamitin sa check-in para makita kung may unsettled damage ang guest.
    | Params: walk_in_guest_id  OR  user_id
    |--------------------------------------------------------------------------
    */

    public function guestHistory(Request $request)
    {
        $request->validate([
            'walk_in_guest_id' => 'nullable|exists:walk_in_guests,id',
            'user_id'          => 'nullable|exists:users,id',
        ]);

        if (!$request->walk_in_guest_id && !$request->user_id) {
            return response()->json([]);
        }

        $incidents = RoomIncident::with([
            'room:id,room_number',
            'booking:id,booking_reference',
        ])
            ->where('report_type', 'damaged')
            ->whereNull('settled_at')
            ->whereHas('booking', function ($q) use ($request) {
                if ($request->walk_in_guest_id) {
                    $q->where('walk_in_guest_id', $request->walk_in_guest_id);
                } else {
                    $q->where('user_id', $request->user_id);
                }
            })
            ->latest('reported_at')
            ->get();

        return response()->json($incidents);
    }

    /*
    |--------------------------------------------------------------------------
    | GET SINGLE REPORT
    |--------------------------------------------------------------------------
    */

    public function show($id)
    {
        $report = RoomIncident::with([
            'room',
            'cleaner',
            'resolvedBy',
            'booking.user',
            'booking.walkInGuest'
        ])->findOrFail($id);

        return response()->json($report);
    }

    /*
    |--------------------------------------------------------------------------
    | CREATE REPORT
    |--------------------------------------------------------------------------
    */

    public function store(Request $request)
    {
        $validated = $request->validate([
            'room_id'     => 'required|exists:rooms,id',
            'booking_id'  => 'nullable|exists:bookings,id',
            'report_type' => 'required|in:damaged,lost,found',
            'note'        => 'required|string',
            'damage_cost' => 'nullable|numeric|min:0',
            'photos.*'    => 'nullable|image|max:2048'
        ]);

        $photos = [];

        if ($request->hasFile('photos')) {
            foreach ($request->file('photos') as $photo) {
                $photos[] = $photo->store('damage_reports', 'public');
            }
        }

        // Kung walang booking_id na ipinadala, kunin ang huling checked-out
        // na booking ng room (ito ang itatali sa guest).
        $bookedRoom = BookedRoom::with('booking')
            ->where('room_id', $validated['room_id'])
            ->where('status', 'checked_out')
            ->orderByDesc('id')
            ->first();

        $activeBooking = $bookedRoom?->booking;

        $report = RoomIncident::create([
            'room_id'     => $validated['room_id'],
            'cleaner_id'  => $request->user()?->id,
            'booking_id'  => $validated['booking_id'] ?? $activeBooking?->id,
            'report_type' => $validated['report_type'],
            'status'      => 'pending',
            'note'        => $validated['note'],
            'damage_cost' => $validated['damage_cost'] ?? null,
            'photos'      => $photos,
            'reported_at' => now(),
        ]);

        if ($validated['report_type'] === 'damaged') {
            Room::where('id', $validated['room_id'])
                ->update([
                    'status'     => 'maintenance',
                    'has_damage' => true,
                ]);

            event(new DashboardUpdated());
        }

        // AUTO: notify admin & staff (in-app + email) sa bawat bagong report.
        // Ang guest ay manual lang (notifyGuest endpoint).
        $this->notifyStaffAndAdmins($report);

        return response()->json([
            'message' => 'Report created successfully',
            'data'    => $report->load(['room', 'booking.user', 'booking.walkInGuest']),
        ], 201);
    }

    /*
    |--------------------------------------------------------------------------
    | NOTIFY GUEST (manual, staff / admin) - email + in-app
    | Body (lahat optional):
    |   damage_cost : numeric  -> isi-save muna bago mag-send
    |   message     : string   -> custom note mula sa front desk
    |   resend      : boolean  -> true para payagan ulit kahit na-notify na
    |--------------------------------------------------------------------------
    */

    public function notifyGuest(Request $request, $id)
    {
        $validated = $request->validate([
            'damage_cost' => 'nullable|numeric|min:0|max:99999999.99',
            'message'     => 'nullable|string|max:1000',
            'resend'      => 'nullable|boolean',
        ]);

        $report = RoomIncident::with(['room', 'booking.user'])->findOrFail($id);

        if ($report->report_type === 'lost') {
            return response()->json([
                'message' => 'Lost reports do not notify guests.'
            ], 422);
        }

        if (!$report->booking?->user) {
            return response()->json([
                'message' => 'Walk-in guest or no linked account. Cannot send email.'
            ], 422);
        }

        // I-save muna ang fee para pareho ang nasa email at sa table
        if ($report->report_type === 'damaged' && array_key_exists('damage_cost', $validated)) {
            $report->update(['damage_cost' => $validated['damage_cost']]);
        }

        // Na-notify na ba ang guest? (gamit ang notifications table)
        $alreadyNotified = $report->notifications()
            ->where('user_id', $report->booking->user_id)
            ->exists();

        if ($alreadyNotified && !$request->boolean('resend')) {
            return response()->json([
                'message' => 'Guest was already notified.'
            ], 409);
        }

        if (!$this->notifyGuestByEmail($report, $validated['message'] ?? null)) {
            return response()->json([
                'message' => 'Failed to send notification. Try again.'
            ], 500);
        }

        return response()->json([
            'message' => 'Guest notified by email and in-app.',
            'data'    => $report->fresh(['room', 'booking.user', 'booking.walkInGuest']),
        ]);
    }

    /**
     * Guest: in-app + email. True kung at least isa ang pumasok.
     */
    private function notifyGuestByEmail(RoomIncident $report, ?string $extraMessage = null): bool
    {
        if (!in_array($report->report_type, ['damaged', 'found'], true)) {
            return false;
        }

        $report->loadMissing(['room', 'booking.user']);

        $booking = $report->booking;
        $guest   = $booking?->user;

        // Walk-in (walang user account) o walang booking
        if (!$booking || !$guest) {
            return false;
        }

        $roomNumber = $report->room->room_number ?? $report->room_id;

        if ($report->report_type === 'damaged') {
            $title   = 'Room Damage Reported';
            $message = "A damage was reported in Room {$roomNumber} during your stay"
                . " (Booking: {$booking->booking_reference}). Details: {$report->note}";

            if ($report->damage_cost) {
                $message .= ' Estimated damage cost: ₱' . number_format($report->damage_cost, 2) . '.';
            }

            if ($extraMessage) {
                $message .= " Note from the front desk: {$extraMessage}";
            }

            $message .= ' Please contact the front desk for more information.';
        } else {
            $title   = 'Item Found in Your Room';
            $message = "An item was found in Room {$roomNumber} after your stay"
                . " (Booking: {$booking->booking_reference}). Details: {$report->note}"
                . ' Please contact the front desk to claim it.';

            if ($extraMessage) {
                $message .= " Note from the front desk: {$extraMessage}";
            }
        }

        $inApp = $this->pushNotification($report, $guest, $title, $message);
        $email = $this->pushEmail($report, $guest, $booking->booking_reference, $title, $message);

        return $inApp || $email;
    }

    /**
     * AUTO: Admin + Staff (in-app + email).
     */
    private function notifyStaffAndAdmins(RoomIncident $report): void
    {
        $report->loadMissing(['room', 'booking']);

        $recipients = User::whereIn('role', ['admin', 'staff'])
            ->where('id', '!=', $report->cleaner_id) // huwag i-notify ang nag-report
            ->get();

        if ($recipients->isEmpty()) {
            return;
        }

        $roomNumber = $report->room->room_number ?? $report->room_id;
        $reference  = $report->booking?->booking_reference;

        $typeLabel = match ($report->report_type) {
            'damaged' => 'Damage',
            'lost'    => 'Lost Item',
            'found'   => 'Found Item',
            default   => 'Incident',
        };

        $title   = "New {$typeLabel} Report - Room {$roomNumber}";
        $message = "A {$report->report_type} report was filed for Room {$roomNumber}"
            . ($reference ? " (Booking: {$reference})" : '')
            . ". Details: {$report->note}";

        if ($report->report_type === 'damaged' && $report->damage_cost) {
            $message .= ' Estimated cost: ₱' . number_format($report->damage_cost, 2) . '.';
        }

        foreach ($recipients as $user) {
            $this->pushNotification($report, $user, $title, $message);
            $this->pushEmail($report, $user, $reference ?? 'N/A', $title, $message);
        }
    }

    /**
     * In-app notification + realtime broadcast.
     */
    private function pushNotification(RoomIncident $report, User $user, string $title, string $message): bool
    {
        try {
            $notification = Notification::create([
                'user_id'          => $user->id,
                'title'            => $title,
                'message'          => $message,
                'booking_id'       => $report->booking_id,
                'room_incident_id' => $report->id,
                'is_read'          => false,
            ]);
        } catch (\Throwable $e) {
            Log::error('Failed to create in-app notification.', [
                'incident_id' => $report->id,
                'user_id'     => $user->id,
                'error'       => $e->getMessage(),
            ]);

            return false;
        }

        // Hiwalay para kahit mag-fail ang broadcast, saved pa rin ang notif
        try {
            broadcast(new NotificationCreated($notification));
        } catch (\Throwable $e) {
            Log::warning('Broadcast failed for incident notification.', [
                'notification_id' => $notification->id,
                'error'           => $e->getMessage(),
            ]);
        }

        return true;
    }

    /**
     * Email.
     */
    private function pushEmail(RoomIncident $report, User $user, string $reference, string $title, string $message): bool
    {
        if (!$user->email) {
            return false;
        }

        try {
            MailService::sendNotificationEmail(
                $user->email,
                $user->first_name,
                $reference,
                $title,
                $message
            );

            return true;
        } catch (\Throwable $e) {
            Log::error('Failed to email about room incident.', [
                'incident_id' => $report->id,
                'user_id'     => $user->id,
                'error'       => $e->getMessage(),
            ]);

            return false;
        }
    }

    /*
    |--------------------------------------------------------------------------
    | SET DAMAGE COST (admin / staff)
    |--------------------------------------------------------------------------
    */

    public function setCost(Request $request, $id)
    {
        $validated = $request->validate([
            'damage_cost' => 'nullable|numeric|min:0|max:99999999.99',
        ]);

        $report = RoomIncident::findOrFail($id);

        $report->update([
            'damage_cost' => $validated['damage_cost'] ?? null,
        ]);

        return response()->json([
            'message' => 'Damage cost updated',
            'data'    => $report,
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | MARK GUEST DAMAGE AS SETTLED (nabayaran na)
    |--------------------------------------------------------------------------
    */

    public function settle(Request $request, $id)
    {
        $report = RoomIncident::findOrFail($id);

        $report->update(['settled_at' => now()]);

        return response()->json([
            'message' => 'Damage marked as settled',
            'data'    => $report,
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | UPDATE REPORT STATUS
    |--------------------------------------------------------------------------
    */

    public function updateStatus(Request $request, $id)
    {
        $validated = $request->validate([
            'status' => 'required|in:pending,repairing,resolved'
        ]);

        $report = RoomIncident::findOrFail($id);

        $report->update([
            'status'      => $validated['status'],
            'resolved_by' => $validated['status'] === 'resolved'
                ? $request->user()?->id
                : null,
            'resolved_at' => $validated['status'] === 'resolved'
                ? now()
                : null,
        ]);

        if ($validated['status'] === 'resolved') {

            $remainingDamages = RoomIncident::where('room_id', $report->room_id)
                ->where('report_type', 'damaged')
                ->whereIn('status', ['pending', 'repairing'])
                ->where('id', '!=', $report->id)
                ->count();

            $room = Room::find($report->room_id);

            if ($room) {
                if ($remainingDamages > 0) {
                    $room->update([
                        'status'     => Room::STATUS_MAINTENANCE,
                        'has_damage' => true,
                    ]);
                } else {
                    $room->update([
                        'status'     => Room::STATUS_AVAILABLE,
                        'has_damage' => false,
                    ]);
                }

                event(new DashboardUpdated());
            }
        }

        return response()->json([
            'message' => 'Status updated successfully',
            'data'    => $report,
        ]);
    }
}