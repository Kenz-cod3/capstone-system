<?php

namespace App\Http\Controllers;

use App\Events\DashboardUpdated;
use App\Events\NotificationCreated;
use App\Models\BookedRoom;
use App\Models\Notification;
use App\Models\BookingPayment;
use App\Models\Room;
use App\Models\RoomIncident;
use App\Models\User;
use App\Services\MailService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use App\Models\PaymentLog;
use App\Services\DamagePaymentService;

class RoomIncidentController extends Controller
{
    /*
    |--------------------------------------------------------------------------
    | GUARDS
    |--------------------------------------------------------------------------
    */

    // Staff / admin / cashier lang (damage management)
    private function staffOnly(Request $request): void
    {
        if (!in_array($request->user()?->role, ['admin', 'staff', 'cashier'], true)) {
            abort(403, 'Forbidden');
        }
    }

    // Housekeeper + staff / admin / cashier (gamit ng housekeeper app)
    private function incidentAccess(Request $request): void
    {
        if (!in_array($request->user()?->role, ['admin', 'staff', 'cashier', 'housekeeper'], true)) {
            abort(403, 'Forbidden');
        }
    }

    // Staff/admin/cashier OR the guest who owns the booking of this incident
    private function staffOrOwner(Request $request, RoomIncident $incident): void
    {
        $user = $request->user();

        if (in_array($user?->role, ['admin', 'staff', 'cashier'], true)) {
            return;
        }

        if ($user && $incident->booking && (int) $incident->booking->user_id === (int) $user->id) {
            return;
        }

        abort(403, 'Forbidden');
    }

    /*
    |--------------------------------------------------------------------------
    | GET ALL INCIDENTS WITH PAGINATION
    |--------------------------------------------------------------------------
    */

    public function index(Request $request)
    {
        $this->incidentAccess($request);

        $perPage = (int) ($request->per_page ?? 10);

        if ($perPage < 1) $perPage = 1;
        if ($perPage > 100) $perPage = 100;

        $status = $request->query('status');
        $type   = $request->query('type');
        $search = trim((string) $request->query('search', ''));

        $reports = RoomIncident::with([
            'room',
            'cleaner',
            'resolvedBy',
            'booking.user',
            'booking.walkInGuest',
            'payment.receiver:id,first_name,last_name',
        ])
            ->when(
                in_array($status, ['pending', 'repairing', 'resolved'], true),
                fn($q) => $q->where('status', $status)
            )
            ->when(
                in_array($type, ['damaged', 'lost', 'found'], true),
                fn($q) => $q->where('report_type', $type)
            )
            ->when($search !== '', function ($q) use ($search) {
                $like = '%' . str_replace(['\\', '%', '_'], ['\\\\', '\%', '\_'], $search) . '%';

                $q->where(function ($w) use ($like) {
                    $w->where('note', 'like', $like)
                        ->orWhereHas('room', fn($r) => $r->where('room_number', 'like', $like))
                        ->orWhereHas('cleaner', fn($c) =>
                        $c->whereRaw("CONCAT(first_name, ' ', last_name) like ?", [$like]))
                        ->orWhereHas('booking', function ($b) use ($like) {
                            $b->where('booking_reference', 'like', $like)
                                ->orWhereHas('user', fn($u) =>
                                $u->whereRaw("CONCAT(first_name, ' ', last_name) like ?", [$like]))
                                ->orWhereHas('walkInGuest', fn($g) =>
                                $g->whereRaw("CONCAT(first_name, ' ', last_name) like ?", [$like]));
                        });
                });
            })
            ->latest()
            ->paginate($perPage);

        // Alamin kung aling reports ang na-notify na ang guest
        // (para "Resend" ang ipakita ng button sa frontend)
        $notified = Notification::whereIn('room_incident_id', $reports->pluck('id'))
            ->get(['room_incident_id', 'user_id'])
            ->groupBy('room_incident_id');

        // Bayad na kasama sa booking (settled_via = 'booking'): walang row na may incident_id,
        // kaya kunin ang payment ng charged booking
        $chargedPayments = BookingPayment::with('receiver:id,first_name,last_name')
            ->whereIn('booking_id', $reports->pluck('charged_booking_id')->filter())
            ->where('payment_status', 'paid')
            ->whereNull('incident_id')
            ->orderBy('id')
            ->get()
            ->groupBy('booking_id');

        $reports->getCollection()->transform(function ($r) use ($notified, $chargedPayments) {
            $guestUserId = $r->booking?->user_id;

            $r->setAttribute(
                'guest_notified',
                (bool) ($guestUserId
                    && $notified->get($r->id, collect())->contains('user_id', $guestUserId))
            );

            if (!$r->payment && $r->charged_booking_id) {
                $r->setRelation(
                    'payment',
                    $chargedPayments->get($r->charged_booking_id)?->first()
                );
            }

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
    | GUEST DAMAGE HISTORY (staff / admin)
    | Gamitin sa check-in para makita kung may unsettled damage ang guest.
    | Params: walk_in_guest_id  OR  user_id
    |--------------------------------------------------------------------------
    */

    public function guestHistory(Request $request)
    {
        $this->staffOnly($request);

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
    | MY UNSETTLED DAMAGES (guest, auth user lang)
    |--------------------------------------------------------------------------
    */

    public function myUnsettled(Request $request)
    {
        $incidents = RoomIncident::with([
            'room:id,room_number',
            'booking:id,booking_reference',
        ])
            ->where('report_type', 'damaged')
            ->whereNull('settled_at')
            ->whereHas('booking', fn($q) => $q->where('user_id', $request->user()->id))
            ->latest('reported_at')
            ->get(['id', 'room_id', 'booking_id', 'charged_booking_id', 'note', 'damage_cost', 'photos', 'reported_at'])
            ->map(function ($incident) {
                $photos = $incident->photos;

                if (is_string($photos)) {
                    $photos = json_decode($photos, true) ?: [];
                }

                $incident->setAttribute(
                    'photo_urls',
                    collect($photos ?? [])
                        ->filter()
                        ->map(fn($path) => asset('storage/' . $path))
                        ->values()
                );

                return $incident;
            });

        return response()->json($incidents);
    }

    /*
    |--------------------------------------------------------------------------
    | GET SINGLE REPORT
    |--------------------------------------------------------------------------
    */

    public function show(Request $request, $id)
    {
        $this->incidentAccess($request);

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
        $this->incidentAccess($request);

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
            ->whereNull('archived_at')
            ->whereNull('deleted_at')
            ->whereNotNull('check_out_time')
            ->orderByDesc('check_out_time')
            ->orderByDesc('id')
            ->first();

        $activeBooking = $bookedRoom?->booking;

        // Cleaning log na kinabibilangan ng report: yung bukas pa lang.
        // Kung housekeeper ang nag-report at wala pang bukas, gagawa muna.
        $cleaningLog = \App\Models\CleaningLog::where('room_id', $validated['room_id'])
            ->whereNull('completed_at')
            ->latest('id')
            ->first();

        // Kung wala nang bukas na log (nag-report pagkatapos mag-Complete),
        // i-link sa pinakahuling natapos na log ng housekeeper na ito sa room na ito.
        if (!$cleaningLog && $request->user()?->role === 'housekeeper') {
            $cleaningLog = \App\Models\CleaningLog::where('room_id', $validated['room_id'])
                ->where('housekeeper_id', $request->user()->id)
                ->whereNotNull('completed_at')
                ->where('completed_at', '>=', now()->subHours(2))
                ->latest('completed_at')
                ->first();
        }

        $report = RoomIncident::create([
            'cleaning_log_id' => $cleaningLog?->id,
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
        $this->staffOnly($request);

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

        // May live QR pa → bawal baguhin ang presyo
        if (
            $report->report_type === 'damaged'
            && array_key_exists('damage_cost', $validated)
            && $report->payment_status === 'pending'
            && !$report->settled_at
            && $report->updated_at?->gt(now()->subMinutes(31))
            && (float) $validated['damage_cost'] !== (float) $report->damage_cost
        ) {
            return response()->json([
                'message' => 'May pending QR payment pa. Hintayin muna itong mag-expire bago baguhin ang presyo.'
            ], 409);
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

        $this->pushIncidentFee($report->fresh());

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

            $message .= ' This fee will be added automatically to your next booking payment.';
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
     * Expo push sa guest: trigger ng auto-switch papunta sa pay screen
     */
    private function pushIncidentFee(RoomIncident $report): void
    {
        $report->loadMissing(['room', 'booking.user']);

        $guest = $report->booking?->user;

        if (
            !$guest
            || !$guest->expo_push_token
            || $report->report_type !== 'damaged'
            || $report->settled_at
            || (float) $report->damage_cost <= 0
        ) {
            return;
        }

        try {
            Http::post('https://exp.host/--/api/v2/push/send', [
                'to'        => $guest->expo_push_token,
                'title'     => 'Damage fee reported',
                'body'      => 'A damage fee of ₱' . number_format($report->damage_cost, 2)
                    . ' will be added to your next booking payment.',
                'sound'     => 'default',
                'channelId' => 'bookings',
                'data'      => [
                    'type'        => 'damage_fee_info',
                    'incident_id' => $report->id,
                ],
            ]);
        } catch (\Throwable $e) {
            Log::error('Failed to send incident fee push.', [
                'incident_id' => $report->id,
                'error'       => $e->getMessage(),
            ]);
        }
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
     * Damage fee na-bayaran online (QR Ph): in-app + email sa admin/staff/cashier at sa guest.
     */
    private function notifyDamageFeePaid(RoomIncident $incident, float $amount, string $reference): void
    {
        try {
            $incident->loadMissing(['room', 'booking.user']);

            $roomNumber = $incident->room->room_number ?? $incident->room_id;
            $bookingRef = $incident->booking?->booking_reference;
            $amountText = '₱' . number_format($amount, 2);

            // Staff / admin / cashier
            $title   = "Damage Fee Paid - Room {$roomNumber}";
            $message = "Damage fee of {$amountText} for Room {$roomNumber}"
                . ($bookingRef ? " (Booking: {$bookingRef})" : '')
                . " was paid online via QR Ph. Reference: {$reference}.";

            $recipients = User::whereIn('role', ['admin', 'staff', 'cashier'])->get();

            foreach ($recipients as $user) {
                $this->pushNotification($incident, $user, $title, $message);
                $this->pushEmail($incident, $user, $bookingRef ?? 'N/A', $title, $message);
            }

            // Guest (kung may account)
            $guest = $incident->booking?->user;

            if ($guest) {
                $guestTitle   = 'Damage Fee Payment Received';
                $guestMessage = "We received your payment of {$amountText} for the damage reported in Room {$roomNumber}"
                    . ($bookingRef ? " (Booking: {$bookingRef})" : '')
                    . '. Thank you!';

                $this->pushNotification($incident, $guest, $guestTitle, $guestMessage);
                $this->pushEmail($incident, $guest, $bookingRef ?? 'N/A', $guestTitle, $guestMessage);
            }
        } catch (\Throwable $e) {
            // Huwag hayaang mag-fail ang webhook dahil lang sa notif
            Log::error('Failed to send damage fee paid notifications.', [
                'incident_id' => $incident->id,
                'error'       => $e->getMessage(),
            ]);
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
        $this->staffOnly($request);

        $validated = $request->validate([
            'damage_cost' => 'nullable|numeric|min:0|max:99999999.99',
        ]);

        $report = RoomIncident::findOrFail($id);

        // May live QR pa (30 min) → hindi puwedeng baguhin ang presyo
        if (
            $report->payment_status === 'pending'
            && !$report->settled_at
            && $report->updated_at?->gt(now()->subMinutes(31))
        ) {
            return response()->json([
                'message' => 'May pending QR payment pa. Hintayin muna itong mag-expire bago baguhin ang presyo.'
            ], 409);
        }

        $report->update([
            'damage_cost' => $validated['damage_cost'] ?? null,
        ]);

        $this->pushIncidentFee($report->fresh());

        return response()->json([
            'message' => 'Damage cost updated',
            'data'    => $report,
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | MARK GUEST DAMAGE AS SETTLED (nabayaran na) - admin / staff
    |--------------------------------------------------------------------------
    */

    public function settle(Request $request, $id)
    {
        $this->staffOnly($request);
        $alreadySettled = false;

        $report = DB::transaction(function () use ($id, $request, &$alreadySettled) {
            $report = RoomIncident::lockForUpdate()->findOrFail($id);

            if ($report->settled_at) {
                $alreadySettled = true;
                return $report;
            }

            if ((float) $report->damage_cost <= 0) {
                abort(422, 'Set the damage cost first.');
            }
            $report->update([
                'settled_at'  => now(),
                'settled_via' => 'cash',
            ]);

            // Gagawa ng booking_payments row (lalabas sa Payment Logs + shift cash)
            DamagePaymentService::record($report, 'cash', $request->user()?->id);

            return $report;
        });

        if ($alreadySettled) {
            return response()->json([
                'message' => 'Damage was already settled.',
                'data'    => $report,
            ]);
        }

        return response()->json([
            'message' => 'Damage marked as settled',
            'data'    => $report,
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | GENERATE QR PH PARA SA DAMAGE FEE (admin / staff)
    |--------------------------------------------------------------------------
    */

    public function payQr(Request $request, $id)
    {
        $incident = RoomIncident::with(['room:id,room_number', 'booking'])->findOrFail($id);

        $this->staffOrOwner($request, $incident);

        if ($incident->report_type !== 'damaged' || $incident->settled_at) {
            return response()->json(['message' => 'Nothing to pay.'], 409);
        }

        if ($incident->charged_booking_id) {
            return response()->json([
                'message' => 'This damage fee is already included in a booking. Pay it with that booking.'
            ], 409);
        }

        if (!$incident->booking_id) {
            return response()->json([
                'message' => 'This incident has no linked booking, so it cannot be paid yet.'
            ], 422);
        }

        $amount = (float) $incident->damage_cost;

        if ($amount <= 0) {
            return response()->json(['message' => 'Set the damage cost first.'], 422);
        }

        $base = 'https://api.paymongo.com/v1';

        // 1) Payment intent
        $intentRes = Http::withBasicAuth(config('services.paymongo.secret_key'), '')
            ->post("{$base}/payment_intents", [
                'data' => ['attributes' => [
                    'amount'                 => (int) round($amount * 100),
                    'currency'               => 'PHP',
                    'payment_method_allowed' => ['qrph'],
                    'description'            => 'Damage fee - Room ' . ($incident->room?->room_number ?? $incident->room_id),
                    'metadata'               => [
                        'incident_id'    => (string) $incident->id,
                        'payment_method' => 'qrph',
                        'source'         => 'damage_fee',
                    ],
                ]],
            ]);

        if ($intentRes->failed()) {
            Log::error('Damage QR: intent failed', $intentRes->json() ?? []);

            return response()->json([
                'message' => 'Failed to create payment intent',
                'error'   => $intentRes->json(),
            ], $intentRes->status());
        }

        $intentId  = $intentRes->json('data.id');
        $clientKey = $intentRes->json('data.attributes.client_key');

        // 2) QRPH payment method
        $methodRes = Http::withBasicAuth(config('services.paymongo.public_key'), '')
            ->post("{$base}/payment_methods", [
                'data' => ['attributes' => [
                    'type'           => 'qrph',
                    'expiry_seconds' => 1800,
                ]],
            ]);

        if ($methodRes->failed()) {
            Log::error('Damage QR: method failed', $methodRes->json() ?? []);

            return response()->json([
                'message' => 'Failed to create QRPH method',
                'error'   => $methodRes->json(),
            ], $methodRes->status());
        }

        // 3) Attach
        $attachRes = Http::withBasicAuth(config('services.paymongo.public_key'), '')
            ->post("{$base}/payment_intents/{$intentId}/attach", [
                'data' => ['attributes' => [
                    'payment_method' => $methodRes->json('data.id'),
                    'client_key'     => $clientKey,
                ]],
            ]);

        if ($attachRes->failed()) {
            Log::error('Damage QR: attach failed', $attachRes->json() ?? []);

            return response()->json([
                'message' => 'Failed to generate QRPH',
                'error'   => $attachRes->json(),
            ], $attachRes->status());
        }

        $qrImage = $attachRes->json('data.attributes.next_action.code.image_url');

        if (!$qrImage) {
            return response()->json(['message' => 'PayMongo did not return a QR code'], 422);
        }

        $isStaff = in_array($request->user()?->role, ['admin', 'staff', 'cashier'], true);

        $incident->update([
            'payment_intent_id' => $intentId,
            'payment_status'    => 'pending',
            'qr_requested_by'   => $isStaff
                ? $request->user()->id
                : null,
        ]);

        return response()->json([
            'message'           => 'QRPH generated',
            'payment_intent_id' => $intentId,
            'client_key'        => $clientKey,
            'amount'            => $amount,
            'qr_image_url'      => $qrImage,
            'test_url'          => $attachRes->json('data.attributes.next_action.code.test_url'),
            'expiry_seconds'    => 1800,
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | PAYMENT STATUS (READ-ONLY, para sa polling)
    | Webhook lang ang nagmamarka ng paid.
    |--------------------------------------------------------------------------
    */

    public function paymentStatus(Request $request, $id)
    {
        $incident = RoomIncident::with('booking')->findOrFail($id);

        $this->staffOrOwner($request, $incident);

        return response()->json([
            'paid'           => !is_null($incident->settled_at),
            'payment_status' => $incident->payment_status,
        ]);
    }

    /*
    |--------------------------------------------------------------------------
    | WEBHOOK (damage fee lang)
    | Tinatawag ng PayMongoController kapag metadata.source = 'damage_fee'.
    | Hindi na ito nagve-verify ng signature (ginagawa na ng PayMongoController).
    |--------------------------------------------------------------------------
    */

    public function damageFeeWebhook(Request $request)
    {
        $payload   = $request->all();
        $eventType = data_get($payload, 'data.attributes.type');

        if (!in_array($eventType, ['payment.paid', 'checkout_session.payment.paid'])) {
            return response()->json(['message' => 'Event ignored'], 200);
        }

        $payment    = data_get($payload, 'data.attributes.data');
        $incidentId = data_get($payment, 'attributes.metadata.incident_id');
        $reference  = data_get($payment, 'id');                       // pay_...
        $centavos   = (int) data_get($payment, 'attributes.amount');

        if (!$incidentId || !$reference || !$centavos) {
            Log::warning('Damage QR webhook: missing data', $payload);
            return response()->json(['message' => 'Missing data'], 200);
        }

        $incident = RoomIncident::find($incidentId);

        if (!$incident) {
            Log::warning('Damage QR webhook: incident not found', ['incident_id' => $incidentId]);
            return response()->json(['message' => 'Incident not found'], 200);
        }

        // Dobleng delivery ng parehong QR payment → tahimik na ignore
        if ($incident->settled_at && $incident->settled_via === 'qrph') {
            return response()->json(['message' => 'Already processed'], 200);
        }

        // Cash na ang nauna: may bayad na dobleng pumasok, i-reconcile manually
        if ($incident->settled_at) {
            Log::channel('paymongo')->warning('⚠️ Damage fee paid via QR but already settled', [
                'incident_id' => $incident->id,
                'reference'   => $reference,
                'amount'      => $centavos / 100,
            ]);

            return response()->json(['message' => 'Already settled'], 200);
        }

        // Dapat tugma ang binayad sa presyo
        $expected = (int) round(((float) $incident->damage_cost) * 100);

        if ($centavos !== $expected) {
            Log::channel('paymongo')->error('❌ Damage fee amount mismatch', [
                'incident_id' => $incident->id,
                'expected'    => $expected / 100,
                'paid'        => $centavos / 100,
                'reference'   => $reference,
            ]);

            return response()->json(['message' => 'Amount mismatch'], 200);
        }

        // Payment Logs page (idempotent)
        PaymentLog::firstOrCreate(
            ['payment_id' => $reference],
            [
                'event'       => $eventType,
                'intent_id'   => data_get($payment, 'attributes.payment_intent_id'),
                'booking_id'  => $incident->booking_id,
                'amount'      => $centavos / 100,
                'fee'         => ((int) data_get($payment, 'attributes.fee', 0)) / 100,
                'net_amount'  => ((int) data_get($payment, 'attributes.net_amount', 0)) / 100,
                'method'      => data_get($payment, 'attributes.source.type', 'qrph'),
                'description' => data_get($payment, 'attributes.description')
                    ?? "Damage fee - Room {$incident->room_id}",
                'status'      => 'paid',
                'paid_at'     => data_get($payment, 'attributes.paid_at')
                    ? \Carbon\Carbon::createFromTimestamp(
                        data_get($payment, 'attributes.paid_at'),
                        config('app.timezone')
                    )
                    : now(),
            ]
        );

        $justSettled = false;

        DB::transaction(function () use ($incident, $reference, &$justSettled) {
            $locked = RoomIncident::lockForUpdate()->find($incident->id);

            // May naunang request na nag-settle habang naghihintay sa lock
            if (!$locked || $locked->settled_at) {
                return;
            }

            $locked->update([
                'settled_at'     => now(),
                'payment_status' => 'paid',
                'settled_via'    => 'qrph',
            ]);

            // Receiver: staff lang kung staff mismo ang nag-generate ng QR.
            // Kung guest ang nag-generate/nagbayad, walang receiver (null).
            $receiverId = null;

            if ($locked->qr_requested_by) {
                $receiverId = User::whereIn('role', ['admin', 'staff', 'cashier'])
                    ->where('id', $locked->qr_requested_by)
                    ->value('id');
            }

            DamagePaymentService::record(
                $locked,
                'qrph',
                $receiverId,
                $reference
            );

            $justSettled = true;
        });

        // Notify lang kung ang webhook na ito mismo ang nag-settle (iwas double notif)
        if ($justSettled) {
            $this->notifyDamageFeePaid($incident, $centavos / 100, $reference);
        }

        Cache::flush();
        event(new DashboardUpdated());

        Log::channel('paymongo')->info('💾 Damage fee paid via QR Ph', [
            'incident_id' => $incident->id,
            'reference'   => $reference,
            'amount'      => $centavos / 100,
        ]);

        return response()->json(['message' => 'Damage fee payment recorded'], 200);
    }

    /*
    |--------------------------------------------------------------------------
    | UPDATE REPORT STATUS
    |--------------------------------------------------------------------------
    */

    public function updateStatus(Request $request, $id)
    {
        $this->incidentAccess($request);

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
