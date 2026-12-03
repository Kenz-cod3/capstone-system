<?php

namespace App\Http\Controllers;

use App\Models\WalkInGuest;
use App\Models\Booking;
use App\Models\Room;
use App\Models\BookedRoom;
use App\Models\BookingAddOn;
use App\Models\AddOn;
use App\Models\BookingPayment;
use App\Models\Shift;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Carbon\Carbon;

use App\Events\DashboardUpdated;
use Illuminate\Support\Facades\Cache;

use App\Services\NotificationService;
use Illuminate\Support\Facades\Log;
use App\Models\StaffActivityLog;
use App\Models\RoomIncident;

class WalkInGuestController extends Controller
{
    private const BLOCKING_STATUSES = [
        'pending',
        'confirmed',
        'checked_in',
    ];

    /**
     * GET ALL WALK-IN GUESTS WITH THEIR BOOKINGS AND TOTAL SPENT
     */
    public function index(Request $request)
    {
        $query = WalkInGuest::query();

        if ($request->search) {
            $search = $request->search;

            $query->whereRaw("
                CONCAT(
                    first_name,
                    ' ',
                    COALESCE(middle_name, ''),
                    ' ',
                    last_name
                ) LIKE ?
            ", ["%{$search}%"])
                ->orWhere('contact_number', 'LIKE', "%{$search}%")
                ->orWhere('address', 'LIKE', "%{$search}%");
        }

        $guests = $query
            ->latest()
            ->paginate($request->per_page ?? 10);

        $guests->getCollection()->transform(function ($guest) {
            $bookings = Booking::where('walk_in_guest_id', $guest->id)->get();

            $guest->bookings_count = $bookings->count();
            $guest->total_spent = $bookings->sum('total_price');
            $guest->full_name = trim(
                $guest->first_name . ' ' .
                    ($guest->middle_name ? $guest->middle_name . ' ' : '') .
                    $guest->last_name
            );

            return $guest;
        });

        $totalRevenue = Booking::whereNotNull('walk_in_guest_id')->sum('total_price');

        return response()->json([
            'data' => $guests->items(),
            'current_page' => $guests->currentPage(),
            'last_page' => $guests->lastPage(),
            'per_page' => $guests->perPage(),
            'total' => $guests->total(),
            'total_revenue' => $totalRevenue,
        ]);
    }

    /**
     * GET GUEST DETAILS WITH BOOKINGS AND TOTAL SPENT
     */
    public function getGuestDetails($id)
    {
        $guest = WalkInGuest::findOrFail($id);

        $bookings = Booking::with([
            'walkInGuest',
            'bookedRooms' => function ($query) {
                $query->with([
                    'room.roomType',
                    'bookingAddOns.addOn'
                ]);
            },
            'payments'
        ])
            ->where('walk_in_guest_id', $id)
            ->orderBy('created_at', 'desc')
            ->get();

        $totalSpent = $bookings->sum('total_price');
        $firstVisit = $bookings->min('check_in_date');
        $lastVisit = $bookings->max('check_in_date');
        $averageSpent = $bookings->count() > 0
            ? $totalSpent / $bookings->count()
            : 0;

        $guestData = [
            'id' => $guest->id,
            'first_name' => $guest->first_name,
            'middle_name' => $guest->middle_name,
            'last_name' => $guest->last_name,
            'full_name' => trim(
                $guest->first_name . ' ' .
                    ($guest->middle_name ? $guest->middle_name . ' ' : '') .
                    $guest->last_name
            ),
            'contact_number' => $guest->contact_number,
            'address' => $guest->address,
            'created_at' => $guest->created_at,
            'updated_at' => $guest->updated_at,
            'bookings_count' => $bookings->count(),
            'total_spent' => $totalSpent,
        ];

        return response()->json([
            'guest' => $guestData,
            'bookings' => $bookings,
            'summary' => [
                'total_bookings' => $bookings->count(),
                'total_spent' => $totalSpent,
                'first_visit' => $firstVisit,
                'last_visit' => $lastVisit,
                'average_spent' => $averageSpent,
            ]
        ]);
    }

    /**
     * SEARCH EXISTING GUESTS
     */
    public function search(Request $request)
    {
        $query = $request->get('q');

        if (!$query || strlen(trim($query)) < 2) {
            return response()->json([]);
        }

        $guests = WalkInGuest::whereRaw("
            CONCAT(first_name, ' ', COALESCE(middle_name,''), ' ', last_name)
            LIKE ?
        ", ["%{$query}%"])
            ->orWhere('contact_number', 'LIKE', "%{$query}%")
            ->orderBy('first_name')
            ->limit(10)
            ->get();

        return response()->json($guests);
    }

    /**
     * CREATE NEW GUEST ONLY (NO BOOKING)
     */
    public function storeGuest(Request $request)
    {
        $validated = $request->validate([
            'first_name' => 'required|string|max:255',
            'middle_name' => 'nullable|string|max:255',
            'last_name' => 'required|string|max:255',
            'contact_number' => ['required', 'string', 'regex:/^09\\d{9}$/'],
            'address' => 'nullable|string|max:255',
        ]);

        $validated['created_by'] = Auth::id();

        $guest = WalkInGuest::create($validated);

        return response()->json($guest, 201);
    }

    /**
     * GET ALL ADD-ONS
     */
    public function getAddOns()
    {
        $addOns = AddOn::orderBy('add_on_name')->get();
        return response()->json($addOns);
    }

    /**
     * WALK-IN CHECK-IN WITH ADD-ONS SUPPORT
     *
     * Cash  -> BookedRoom checked_in, payment paid (unchanged behaviour).
     * QRPh  -> BookedRoom confirmed (reserved), payment pending.
     *          Room stays available until the PayMongo WEBHOOK confirms.
     */
    public function checkin(Request $request)
    {
        $validated = $request->validate([
            'guest_id' => 'required|exists:walk_in_guests,id',
            'bookings' => 'required|array|min:1',
            'bookings.*.room_id' => 'required|exists:rooms,id',
            'bookings.*.stay_type' => 'required|in:short_stay,overnight',
            'bookings.*.room_subtotal' => 'required|numeric|min:0',
            'bookings.*.check_in_date' => 'required|date',
            'bookings.*.check_out_date' => 'required|date|after_or_equal:bookings.*.check_in_date',
            'bookings.*.addons' => 'nullable|array',
            'bookings.*.addons.*.id' => 'exists:add_ons,id',
            'bookings.*.addons.*.quantity' => 'integer|min:1',
            'total_amount' => 'required|numeric|min:0',

            // Single payment method (cash or qrph) — unchanged behaviour.
            // Not required when a split "payments" array is sent instead.
            'payment_method' => 'required_without:payments|in:cash,qrph',

            // SPLIT PAYMENT: exactly cash + qrph, in either order.
            // The cash portion is paid immediately at the counter; the
            // qrph portion is generated as a QR right after this request
            // and only marks the booking checked-in once the webhook
            // confirms it.
            'payments' => 'nullable|array|min:2|max:2',
            'payments.*.payment_method' => 'required|in:cash,qrph',
            'payments.*.amount' => 'required|numeric|min:0.01',
        ]);

        DB::beginTransaction();

        try {

            $guest = WalkInGuest::findOrFail($validated['guest_id']);

            // UNSETTLED DAMAGE: awtomatikong isasama sa bagong walk-in
            // booking (kapareho ng online booking) — hindi na hinaharangan
            // ang check-in. Ang staff UI pa rin ang magpapakita ng banner.
            $unsettled = RoomIncident::with('room:id,room_number')
                ->where('report_type', 'damaged')
                ->whereNull('settled_at')
                ->whereNull('charged_booking_id')
                ->where('damage_cost', '>', 0)
                ->whereHas('booking', fn($q) => $q->where('walk_in_guest_id', $guest->id))
                ->lockForUpdate()
                ->get();

            $damageFee = (float) $unsettled->sum(
                fn($i) => (float) ($i->damage_cost ?? 0)
            );

            $paymentLegs = $validated['payments'] ?? null;
            $isSplit = false;
            $splitHasQrph = false;
            $qrphLegAmount = 0;

            if ($paymentLegs) {

                $legsTotal = round(array_sum(array_column($paymentLegs, 'amount')), 2);

                if ($legsTotal !== round($validated['total_amount'], 2)) {
                    DB::rollBack();

                    return response()->json([
                        'message' => 'Split payment amounts (₱' . number_format($legsTotal, 2) .
                            ') do not match the total amount (₱' . number_format($validated['total_amount'], 2) . ').'
                    ], 422);
                }

                $methods = array_column($paymentLegs, 'payment_method');

                if (count($methods) !== count(array_unique($methods))) {
                    DB::rollBack();

                    return response()->json([
                        'message' => 'Split payment cannot use the same method twice.'
                    ], 422);
                }

                $isSplit = count($paymentLegs) > 1;

                $qrphLeg = collect($paymentLegs)->firstWhere('payment_method', 'qrph');
                $splitHasQrph = (bool) $qrphLeg;
                $qrphLegAmount = $qrphLeg['amount'] ?? 0;

                // If the split includes a QRPh leg, the booking is NOT fully
                // paid immediately — the room stays 'confirmed' (reserved)
                // until that leg is confirmed by the webhook, same as a
                // pure QRPh walk-in.
                $isCash = !$splitHasQrph;
            } else {
                $isCash = $validated['payment_method'] === 'cash';
            }

            $roomStatus = $isCash ? 'checked_in' : 'confirmed';
            $paymentStatus = $isCash ? 'paid' : 'pending';

            $roomNumbers = [];
            $totalPrice = 0;

            $roomIds = collect($validated['bookings'])
                ->pluck('room_id')
                ->unique()
                ->values();

            $roomsToBook = Room::whereIn('id', $roomIds)
                ->with('roomType')
                ->get();

            if ($roomsToBook->count() !== $roomIds->count()) {
                DB::rollBack();

                return response()->json([
                    'message' => 'Some selected rooms do not exist.'
                ], 400);
            }

            $maintenance = $roomsToBook->firstWhere('status', 'maintenance');

            if ($maintenance) {
                DB::rollBack();

                return response()->json([
                    'message' => "Room {$maintenance->room_number} is under maintenance."
                ], 400);
            }

            // Overlapping ranges guard within payload
            $ranges = [];

            foreach ($validated['bookings'] as $bookingData) {

                [$in, $out] = $this->resolveRange(
                    $bookingData['check_in_date'],
                    $bookingData['check_out_date'],
                    $bookingData['stay_type']
                );

                $roomId = $bookingData['room_id'];

                foreach ($ranges[$roomId] ?? [] as $existing) {

                    if ($in->lt($existing[1]) && $out->gt($existing[0])) {

                        DB::rollBack();

                        $room = $roomsToBook->firstWhere('id', $roomId);

                        return response()->json([
                            'message' => 'Room ' . ($room->room_number ?? $roomId) .
                                ' is selected twice with overlapping dates.'
                        ], 422);
                    }
                }

                $ranges[$roomId][] = [$in, $out];
            }

            // Real conflict check against existing active bookings, row-locked
            foreach ($validated['bookings'] as $bookingData) {

                [$in, $out] = $this->resolveRange(
                    $bookingData['check_in_date'],
                    $bookingData['check_out_date'],
                    $bookingData['stay_type']
                );

                $conflict = $this->conflictQuery(
                    $bookingData['room_id'],
                    $in,
                    $out
                )
                    ->lockForUpdate()
                    ->exists();

                if ($conflict) {

                    DB::rollBack();

                    $room = $roomsToBook->firstWhere('id', $bookingData['room_id']);

                    return response()->json([
                        'message' => 'Room ' . ($room->room_number ?? $bookingData['room_id']) .
                            ' is already booked for the selected dates.'
                    ], 409);
                }
            }

            do {
                $reference = 'BOOK-' . strtoupper(Str::random(8));
            } while (Booking::where('booking_reference', $reference)->exists());

            // ---------------------------------------------------------
            // ADD-ON STOCK: check, then deduct. Rows are locked so two
            // check-ins can't take the same last stock.
            // ---------------------------------------------------------
            $requestedAddOns = [];

            foreach ($validated['bookings'] as $bookingData) {
                foreach ($bookingData['addons'] ?? [] as $addonData) {
                    $requestedAddOns[$addonData['id']] =
                        ($requestedAddOns[$addonData['id']] ?? 0) + (int) $addonData['quantity'];
                }
            }

            if (!empty($requestedAddOns)) {

                $lockedAddOns = AddOn::whereIn('id', array_keys($requestedAddOns))
                    ->lockForUpdate()
                    ->get()
                    ->keyBy('id');

                foreach ($requestedAddOns as $addOnId => $qty) {
                    $addOn = $lockedAddOns->get($addOnId);

                    if (!$addOn || $addOn->stock < $qty) {
                        DB::rollBack();

                        return response()->json([
                            'message' => 'Not enough stock for ' .
                                ($addOn?->add_on_name ?? 'add-on #' . $addOnId) .
                                '. Only ' . ($addOn?->stock ?? 0) . ' left.'
                        ], 422);
                    }
                }

                foreach ($requestedAddOns as $addOnId => $qty) {
                    $lockedAddOns->get($addOnId)->decrement('stock', $qty);
                }
            }

            foreach ($validated['bookings'] as $bookingData) {

                $roomSubtotal = $bookingData['room_subtotal'];
                $addOnsTotal = 0;

                if (!empty($bookingData['addons'])) {
                    foreach ($bookingData['addons'] as $addonData) {
                        $addOn = AddOn::findOrFail($addonData['id']);
                        $addOnsTotal += $addOn->price * $addonData['quantity'];
                    }
                }

                $totalPrice += $roomSubtotal + $addOnsTotal;
            }

            // Rooms + add-ons + previous damage fee ang babayaran.
            $amountDue = round($totalPrice + $damageFee, 2);

            if (round((float) $validated['total_amount'], 2) !== $amountDue) {
                DB::rollBack();

                return response()->json([
                    'message' => 'Total amount (₱' . number_format((float) $validated['total_amount'], 2) .
                        ') does not match the computed total (₱' . number_format($amountDue, 2) . ').'
                ], 422);
            }

            $booking = Booking::create([
                'walk_in_guest_id' => $guest->id,
                'created_by' => Auth::id(),
                'booking_type' => 'walk_in',
                'booking_reference' => $reference,
                'total_price' => $totalPrice,
                'damage_fee' => $damageFee,
            ]);

            // I-charge ang unsettled damage sa bagong booking para
            // mabayaran ito kasama ng rooms at ma-settle pag fully paid.
            if ($unsettled->isNotEmpty()) {
                RoomIncident::whereIn('id', $unsettled->pluck('id'))
                    ->whereNull('settled_at')
                    ->whereNull('charged_booking_id')
                    ->update(['charged_booking_id' => $booking->id]);
            }

            foreach ($validated['bookings'] as $bookingData) {

                $room = $roomsToBook->firstWhere('id', $bookingData['room_id']);

                $roomNumbers[] = $room->room_number;

                $expectedCheckoutAt = null;

                if ($bookingData['stay_type'] === 'short_stay') {
                    $shortStayHours = (int) ($room->roomType->short_stay_hours ?? 3);
                    $expectedCheckoutAt = now()->addHours($shortStayHours);
                } else {
                    $expectedCheckoutAt = Carbon::parse(
                        $bookingData['check_out_date']
                    )->setTimeFromTimeString(
                        $room->roomType->overnight_checkout_time ?? '11:00:00'
                    );
                }

                $bookedRoom = $booking->bookedRooms()->create([
                    'room_id' => $room->id,
                    'stay_type' => $bookingData['stay_type'],
                    'check_in_date' => $bookingData['check_in_date'],
                    'check_out_date' => $bookingData['check_out_date'],
                    'price_at_time_of_booking' => $room->roomType->base_price ?? 0,
                    'subtotal' => $bookingData['room_subtotal'],
                    'status' => $roomStatus,
                    'check_in_time' => $isCash ? now() : null,
                    'expected_checkout_at' => $expectedCheckoutAt,
                    'checkout_status' => 'ontime',
                ]);

                if (!empty($bookingData['addons'])) {
                    foreach ($bookingData['addons'] as $addonData) {
                        $addOn = AddOn::findOrFail($addonData['id']);

                        BookingAddOn::create([
                            'booked_room_id' => $bookedRoom->id,
                            'add_on_id' => $addOn->id,
                            'quantity' => $addonData['quantity'],
                            'subtotal' => $addOn->price * $addonData['quantity'],
                        ]);
                    }
                }

                // Only flip the physical room to occupied for cash.
                // QRPh holds the room via BookedRoom.status = 'confirmed';
                // Room.status flips when the PayMongo webhook confirms.
                if ($isCash) {
                    $room->update([
                        'status' => Room::STATUS_OCCUPIED,
                    ]);
                }
            }

            $shift = Shift::whereNull('closed_at')
                ->latest()
                ->first();

            $paymentsCreated = [];
            $splitGroupId = $isSplit ? (string) Str::uuid() : null;

            if ($paymentLegs) {

                // SPLIT PAYMENT — one BookingPayment row per leg, all
                // sharing the same split_group_id.
                foreach ($paymentLegs as $index => $leg) {

                    $legIsQrph = $leg['payment_method'] === 'qrph';

                    $lastPayment = BookingPayment::whereNotNull('receipt_number')
                        ->lockForUpdate()
                        ->latest('id')
                        ->first();

                    $nextNumber = 1;

                    if ($lastPayment && $lastPayment->receipt_number) {
                        $nextNumber = ((int) substr($lastPayment->receipt_number, -6)) + 1;
                    }

                    $receiptNumber = 'OR-' .
                        date('Y') .
                        '-' .
                        str_pad($nextNumber, 6, '0', STR_PAD_LEFT);

                    $paymentsCreated[] = BookingPayment::create([
                        'booking_id' => $booking->id,
                        'shift_id' => $shift?->id,
                        'receipt_number' => $receiptNumber,
                        'amount' => $leg['amount'],
                        'split_group_id' => $splitGroupId,
                        'split_sequence' => $index + 1,
                        'amount_due_at_split' => $amountDue,
                        'payment_method' => $leg['payment_method'],
                        // Cash leg is paid on the spot; the QRPh leg stays
                        // pending until the PayMongo webhook marks it paid.
                        'payment_status' => $legIsQrph ? 'pending' : 'paid',
                        'gcash_reference' => null,
                        'bank_reference' => null,
                        'is_split_payment' => $isSplit,
                        'received_by' => Auth::id(),
                        'payment_date' => $legIsQrph ? null : now(),
                    ]);
                }
            } else {

                // SINGLE PAYMENT METHOD (cash or qrph) — unchanged behaviour.
                $lastPayment = BookingPayment::whereNotNull('receipt_number')
                    ->lockForUpdate()
                    ->latest('id')
                    ->first();

                $nextNumber = 1;

                if ($lastPayment && $lastPayment->receipt_number) {
                    $nextNumber = ((int) substr($lastPayment->receipt_number, -6)) + 1;
                }

                $receiptNumber = 'OR-' .
                    date('Y') .
                    '-' .
                    str_pad($nextNumber, 6, '0', STR_PAD_LEFT);

                $paymentsCreated[] = BookingPayment::create([
                    'booking_id' => $booking->id,
                    'shift_id' => $shift?->id,
                    'receipt_number' => $receiptNumber,
                    'amount' => $amountDue,
                    'payment_method' => $validated['payment_method'],
                    'payment_status' => $paymentStatus,
                    'gcash_reference' => null,
                    'bank_reference' => null,
                    'received_by' => Auth::id(),
                    'payment_date' => $isCash ? now() : null,
                ]);
            }

            $payment = $paymentsCreated[0];

            if ($isCash) {
                // Fully paid na (rooms + damage fee) kaya settle na ang
                // mga na-charge na damage incidents.
                \App\Services\DamagePaymentService::settleChargedForBooking($booking);

                \App\Models\BookingHistory::create([
                    'booking_id'  => $booking->id,
                    'old_status'  => 'pending',
                    'new_status'  => 'checked_in',
                    'change_note' => 'Guest checked in by ' . trim(Auth::user()->first_name . ' ' . Auth::user()->last_name),
                    'changed_by'  => Auth::id(),
                    'changed_at'  => now(),
                ]);
            }

            DB::commit();

            Cache::flush();

            event(new DashboardUpdated());

            $allAddOns = [];

            foreach ($validated['bookings'] as $bookingData) {
                if (!empty($bookingData['addons'])) {
                    foreach ($bookingData['addons'] as $addon) {
                        $addonName = AddOn::find($addon['id'])->add_on_name ?? 'Unknown';
                        $allAddOns[] = $addonName . ' x' . $addon['quantity'];
                    }
                }
            }

            $addOnsMessage = '';

            if (!empty($allAddOns)) {
                $addOnsMessage = ' | Add-ons: ' . implode(', ', array_unique($allAddOns));
            }

            $activityVerb = $isCash ? 'Walk-in Check-In' : 'Walk-in Check-In (QR Ph pending)';

            StaffActivityLog::create([
                'user_id' => Auth::id(),
                'action' => $activityVerb,
                'details' =>
                'Guest: ' . $guest->first_name . ' ' . $guest->last_name .
                    ' | Rooms: ' . implode(', ', $roomNumbers) .
                    ' | Reference: ' . $reference,
                'ip_address' => request()->ip(),
                'total_amount' => $amountDue,
                'timestamp' => now(),
            ]);

            if ($isCash) {
                NotificationService::notifyAdmins(
                    'Walk-in Check-In',
                    'Walk-in: ' .
                        $guest->first_name . ' ' .
                        $guest->last_name .
                        ' checked in (Room ' .
                        implode(', ', $roomNumbers) .
                        ' | Booking: ' . $reference . ')' .
                        $addOnsMessage,
                    $booking->id
                );
            }

            $booking->load([
                'walkInGuest',
                'bookedRooms.room.roomType',
                'bookedRooms.bookingAddOns.addOn',
                'payments',
            ]);

            return response()->json([
                'message' => $isCash
                    ? 'Walk-in guest checked in successfully'
                    : 'Walk-in booking created. Awaiting QR Ph payment.',
                'booking' => $booking,
                'booking_id' => $booking->id,
                'booking_reference' => $reference,
                'payment_id' => $payment->id,
                'payment_ids' => collect($paymentsCreated)->pluck('id'),
                'qr_payment_id' => collect($paymentsCreated)
                    ->firstWhere('payment_method', 'qrph')
                    ?->id,
                'is_split_payment' => $isSplit,
                'requires_qr_confirmation' => $splitHasQrph,
                'qrph_amount' => $splitHasQrph ? $qrphLegAmount : null,
                'total_amount' => $amountDue,
                'damage_fee' => $damageFee,
                'rooms_total' => $totalPrice,
                'payment_status' => $paymentStatus,
            ], 201);
        } catch (\Exception $e) {

            DB::rollBack();

            Log::error('Walk-in check-in error: ' . $e->getMessage());
            Log::error($e->getTraceAsString());

            return response()->json([
                'message' => 'Failed to check in guest: ' . $e->getMessage()
            ], 500);
        }
    }

    /**
     * SWITCH A PENDING QR PAYMENT TO CASH
     *
     * Used when the guest initially chooses QR Ph
     * but decides to pay cash before the QR payment succeeds.
     */
    public function switchToCash($bookingId)
    {
        DB::beginTransaction();

        try {

            $booking = Booking::with([
                'bookedRooms',
                'payments',
            ])->findOrFail($bookingId);

            // ---------------------------------------------------------
            // 1. Find the latest pending QR payment
            // ---------------------------------------------------------
            $qrPayment = $booking->payments()
                ->where('payment_method', 'qrph')
                ->where('payment_status', 'pending')
                ->latest('id')
                ->first();

            if (!$qrPayment) {
                DB::rollBack();

                return response()->json([
                    'message' => 'No pending QR payment found for this booking.',
                ], 409);
            }

            // ---------------------------------------------------------
            // 2. SAFETY CHECK
            // Never allow changing the method if something
            // has already been paid.
            // ---------------------------------------------------------
            $alreadyPaid = $booking->payments()
                ->where('payment_status', 'paid')
                ->exists();

            if ($alreadyPaid) {
                DB::rollBack();

                return response()->json([
                    'message' =>
                    'This booking has already been paid and cannot be changed to Cash.',
                ], 409);
            }

            // ---------------------------------------------------------
            // 3. Mark the old QR payment as failed
            // ---------------------------------------------------------
            $qrPayment->update([
                'payment_status' => 'failed',
            ]);

            // ---------------------------------------------------------
            // 4. Get current open shift
            // ---------------------------------------------------------
            $shift = Shift::whereNull('closed_at')
                ->latest()
                ->first();

            // ---------------------------------------------------------
            // 5. Generate new receipt number
            // ---------------------------------------------------------
            $lastPayment = BookingPayment::whereNotNull('receipt_number')
                ->latest('id')
                ->first();

            $nextNumber = 1;

            if ($lastPayment && $lastPayment->receipt_number) {
                $nextNumber =
                    ((int) substr($lastPayment->receipt_number, -6)) + 1;
            }

            $receiptNumber =
                'OR-' .
                date('Y') .
                '-' .
                str_pad($nextNumber, 6, '0', STR_PAD_LEFT);

            // ---------------------------------------------------------
            // 6. Create the actual CASH payment
            // ---------------------------------------------------------
            $cashPayment = BookingPayment::create([
                'booking_id' => $booking->id,
                'shift_id' => $shift?->id,
                'receipt_number' => $receiptNumber,
                'amount' => (float) $booking->total_price + (float) $booking->damage_fee,
                'payment_method' => 'cash',
                'payment_status' => 'paid',
                'gcash_reference' => null,
                'bank_reference' => null,
                'received_by' => Auth::id(),
                'payment_date' => now(),
            ]);

            \App\Services\DamagePaymentService::settleChargedForBooking($booking);

            // ---------------------------------------------------------
            // 7. Check in the booked rooms
            // ---------------------------------------------------------
            foreach ($booking->bookedRooms as $bookedRoom) {

                if (in_array($bookedRoom->status, [
                    'pending',
                    'confirmed',
                ])) {

                    $bookedRoom->update([
                        'status' => 'checked_in',
                        'check_in_time' => now(),
                    ]);

                    Room::where('id', $bookedRoom->room_id)
                        ->update([
                            'status' => Room::STATUS_OCCUPIED,
                        ]);
                }
            }

            DB::commit();

            // ---------------------------------------------------------
            // 8. Refresh dashboard/room data
            // ---------------------------------------------------------
            Cache::flush();

            event(new DashboardUpdated());

            return response()->json([
                'message' =>
                'Payment method changed to Cash successfully.',

                'booking_id' => $booking->id,

                'payment_id' => $cashPayment->id,

                'payment_method' => 'cash',

                'payment_status' => 'paid',
            ], 200);
        } catch (\Exception $e) {

            DB::rollBack();

            Log::error(
                'Failed to switch QR payment to cash: ' .
                    $e->getMessage()
            );

            return response()->json([
                'message' => 'Failed to change payment method.',
                'error' => $e->getMessage(),
            ], 500);
        }
    }

    /**
     * CANCEL A PENDING QR PAYMENT (Back to payment options)
     * Only flips THIS payment row pending -> failed.
     * Does NOT cancel the booking, rooms, or create any payment.
     */
    public function cancelQr($paymentId)
    {
        DB::beginTransaction();

        try {
            $payment = BookingPayment::lockForUpdate()->findOrFail($paymentId);

            if ($payment->payment_method !== 'qrph') {
                DB::rollBack();
                return response()->json(['message' => 'This payment is not a QR Ph payment.'], 409);
            }

            if ($payment->payment_status !== 'pending') {
                DB::rollBack();
                return response()->json([
                    'message' => 'This QR payment is no longer pending (' . $payment->payment_status . ').',
                    'payment_status' => $payment->payment_status,
                ], 409);
            }

            $booking = Booking::find($payment->booking_id);

            if (!$booking || $booking->booking_type !== 'walk_in') {
                DB::rollBack();
                return response()->json(['message' => 'Not a walk-in booking payment.'], 409);
            }

            $payment->update(['payment_status' => 'failed']);

            DB::commit();

            Cache::flush();
            event(new DashboardUpdated());

            return response()->json([
                'message' => 'QR payment cancelled.',
                'payment_id' => $payment->id,
                'booking_id' => $payment->booking_id,
                'payment_status' => 'failed',
            ], 200);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('cancelQr failed: ' . $e->getMessage());

            return response()->json([
                'message' => 'Failed to cancel QR payment.',
                'error' => $e->getMessage(),
            ], 500);
        }
    }

    /**
     * CHANGE AN EXISTING (pending/failed) QR PAYMENT ROW TO CASH
     * Updates the SAME row. No BookingPayment::create().
     * Rooms are checked in only when every payment leg is paid.
     */
    public function changeToCash($paymentId)
    {
        DB::beginTransaction();

        try {
            $payment = BookingPayment::lockForUpdate()->findOrFail($paymentId);

            if (
                $payment->payment_method !== 'qrph' ||
                !in_array($payment->payment_status, ['pending', 'failed'])
            ) {
                DB::rollBack();
                return response()->json([
                    'message' => 'Only a pending or failed QR Ph payment can be changed to Cash.',
                ], 409);
            }

            $booking = Booking::with('bookedRooms')->findOrFail($payment->booking_id);

            if ($booking->booking_type !== 'walk_in') {
                DB::rollBack();
                return response()->json(['message' => 'Not a walk-in booking payment.'], 409);
            }

            $shift = Shift::whereNull('closed_at')->latest()->first();

            // Same row: qrph -> cash, pending/failed -> paid.
            // bank_reference is cleared so no old QR intent can match this row.
            $payment->update([
                'payment_method' => 'cash',
                'payment_status' => 'paid',
                'received_by' => Auth::id(),
                'payment_date' => now(),
                'shift_id' => $shift?->id,
                'bank_reference' => null,
            ]);

            // Booking is complete only when no leg is still pending/failed.
            $hasUnpaidLeg = $booking->payments()
                ->whereIn('payment_status', ['pending', 'failed'])
                ->exists();

            $checkedIn = false;

            if (!$hasUnpaidLeg) {
                foreach ($booking->bookedRooms as $bookedRoom) {
                    if (in_array($bookedRoom->status, ['pending', 'confirmed'])) {
                        $bookedRoom->update([
                            'status' => 'checked_in',
                            'check_in_time' => $bookedRoom->check_in_time ?? now(),
                        ]);

                        Room::where('id', $bookedRoom->room_id)
                            ->update(['status' => Room::STATUS_OCCUPIED]);
                    }
                }
                $checkedIn = true;
            }

            if ($checkedIn) {
                \App\Services\DamagePaymentService::settleChargedForBooking($booking);
            }

            DB::commit();

            Cache::flush();
            event(new DashboardUpdated());

            if ($checkedIn) {
                StaffActivityLog::create([
                    'user_id' => Auth::id(),
                    'action' => 'Walk-in Check-In (QR switched to Cash)',
                    'details' => 'Reference: ' . $booking->booking_reference,
                    'ip_address' => request()->ip(),
                    'total_amount' => $booking->total_price,
                    'timestamp' => now(),
                ]);

                \App\Models\BookingHistory::create([
                    'booking_id'  => $booking->id,
                    'old_status'  => 'confirmed',
                    'new_status'  => 'checked_in',
                    'change_note' => 'Guest checked in by ' . trim(Auth::user()->first_name . ' ' . Auth::user()->last_name),
                    'changed_by'  => Auth::id(),
                    'changed_at'  => now(),
                ]);

                NotificationService::notifyAdmins(
                    'Walk-in Check-In',
                    'Walk-in booking (Booking: ' . $booking->booking_reference . ') paid and checked in.',
                    $booking->id
                );
            }

            return response()->json([
                'message' => 'Payment changed to Cash.',
                'booking_id' => $booking->id,
                'payment_id' => $payment->id,
                'payment_ids' => $booking->payments()->orderBy('id')->pluck('id'),
                'payment_method' => 'cash',
                'payment_status' => 'paid',
                'checked_in' => $checkedIn,
            ], 200);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('changeToCash failed: ' . $e->getMessage());

            return response()->json([
                'message' => 'Failed to change payment to Cash.',
                'error' => $e->getMessage(),
            ], 500);
        }
    }

    /**
     * RE-SPLIT A PENDING/FAILED QR LEG INTO CASH + NEW QR
     * cash_amount + qrph_amount must equal the leg's current amount.
     * The QR row is reused (smaller amount); a new PAID cash row is created.
     */
    public function resplit(Request $request, $paymentId)
    {
        $validated = $request->validate([
            'cash_amount' => 'required|numeric|min:0.01',
            'qrph_amount' => 'required|numeric|min:0.01',
        ]);

        DB::beginTransaction();

        try {
            $payment = BookingPayment::lockForUpdate()->findOrFail($paymentId);

            if (
                $payment->payment_method !== 'qrph' ||
                !in_array($payment->payment_status, ['pending', 'failed'])
            ) {
                DB::rollBack();
                return response()->json([
                    'message' => 'Only a pending or failed QR Ph payment can be split.',
                ], 409);
            }

            $booking = Booking::findOrFail($payment->booking_id);

            if ($booking->booking_type !== 'walk_in') {
                DB::rollBack();
                return response()->json(['message' => 'Not a walk-in booking payment.'], 409);
            }

            $legAmount = round((float) $payment->amount, 2);
            $sum = round($validated['cash_amount'] + $validated['qrph_amount'], 2);

            if ($sum !== $legAmount) {
                DB::rollBack();
                return response()->json([
                    'message' => 'Cash + QR Ph (₱' . number_format($sum, 2) .
                        ') must equal the amount still to pay (₱' . number_format($legAmount, 2) . ').',
                ], 422);
            }

            $shift = Shift::whereNull('closed_at')->latest()->first();

            $groupId = $payment->split_group_id ?: (string) Str::uuid();
            $maxSeq = (int) BookingPayment::where('booking_id', $booking->id)->max('split_sequence');

            $lastPayment = BookingPayment::whereNotNull('receipt_number')
                ->lockForUpdate()
                ->latest('id')
                ->first();

            $nextNumber = $lastPayment && $lastPayment->receipt_number
                ? ((int) substr($lastPayment->receipt_number, -6)) + 1
                : 1;

            $receiptNumber = 'OR-' . date('Y') . '-' . str_pad($nextNumber, 6, '0', STR_PAD_LEFT);

            // New CASH leg (paid on the spot)
            BookingPayment::create([
                'booking_id' => $booking->id,
                'shift_id' => $shift?->id,
                'receipt_number' => $receiptNumber,
                'amount' => $validated['cash_amount'],
                'split_group_id' => $groupId,
                'split_sequence' => $maxSeq + 1,
                'amount_due_at_split' => (float) $booking->total_price + (float) $booking->damage_fee,
                'payment_method' => 'cash',
                'payment_status' => 'paid',
                'gcash_reference' => null,
                'bank_reference' => null,
                'is_split_payment' => true,
                'received_by' => Auth::id(),
                'payment_date' => now(),
            ]);

            // Same QR row, smaller amount, back to pending.
            // bank_reference cleared so the old intent can't match it.
            $payment->update([
                'amount' => $validated['qrph_amount'],
                'payment_status' => 'pending',
                'bank_reference' => null,
                'payment_date' => null,
                'split_group_id' => $groupId,
                'split_sequence' => $payment->split_sequence ?: $maxSeq + 2,
                'amount_due_at_split' => (float) $booking->total_price + (float) $booking->damage_fee,
                'is_split_payment' => true,
            ]);

            DB::commit();

            Cache::flush();
            event(new DashboardUpdated());

            return response()->json([
                'message' => 'Payment split. Generate the QR for the remaining amount.',
                'booking_id' => $booking->id,
                'qr_payment_id' => $payment->id,
                'qrph_amount' => (float) $validated['qrph_amount'],
                'payment_ids' => $booking->payments()
                    ->where('payment_status', '!=', 'failed')
                    ->orderBy('id')
                    ->pluck('id'),
            ], 200);
        } catch (\Exception $e) {
            DB::rollBack();
            Log::error('resplit failed: ' . $e->getMessage());

            return response()->json([
                'message' => 'Failed to split payment.',
                'error' => $e->getMessage(),
            ], 500);
        }
    }

    /**
     * WALK-IN QR PH PAYMENT STATUS (READ-ONLY)
     *
     * Ibinabalik lang nito kung ano ang nasa DATABASE. Walang write at
     * walang tawag sa PayMongo. Ang PayMongo WEBHOOK (PayMongoController)
     * lang ang puwedeng mag-flip ng payment sa 'paid' at ng rooms sa
     * 'checked_in'. Kapag hindi dumating ang webhook (hal. naka-off ang
     * ngrok), mananatiling pending ang payment.
     */
    public function paymentStatus($bookingId)
    {
        $booking = Booking::with(['bookedRooms', 'payments'])->findOrFail($bookingId);

        $payment = $booking->payments()
            ->where('payment_method', 'qrph')
            ->latest('id')
            ->first();

        $isPaid = $payment && $payment->payment_status === 'paid';

        $allCheckedIn = $booking->bookedRooms->isNotEmpty() &&
            $booking->bookedRooms->every(
                fn($br) => in_array($br->status, ['checked_in', 'checked_out'])
            );

        return response()->json([
            'paid' => $isPaid && $allCheckedIn,
            'payment_status' => $payment?->payment_status,
            'payment_id' => $payment?->id,
            'booking_id' => $booking->id,
        ]);
    }

    /**
     * CHECK-OUT
     */
    public function checkOut($bookingId)
    {
        DB::beginTransaction();

        try {

            $booking = Booking::with([
                'walkInGuest',
                'bookedRooms.room.roomType',
                'bookedRooms.bookingAddOns.addOn',
            ])->findOrFail($bookingId);

            $status = $booking->bookedRooms->first()->status ?? null;

            if ($status === 'checked_out') {
                DB::rollBack();

                return response()->json([
                    'message' => 'Booking is already checked out'
                ], 400);
            }

            foreach ($booking->bookedRooms as $bookedRoom) {

                $now = now();

                $isLate = false;
                $lateCheckoutFee = 0;
                $checkoutStatus = 'ontime';

                if (
                    $bookedRoom->expected_checkout_at &&
                    $now->greaterThan($bookedRoom->expected_checkout_at)
                ) {
                    $isLate = true;
                    $checkoutStatus = 'overdue';

                    $roomType = $bookedRoom->room?->roomType;

                    $lateCheckoutFee = (float) (
                        $roomType?->late_checkout_fee ?? 0
                    );

                    $bookedRoom->subtotal += $lateCheckoutFee;
                }

                $bookedRoom->update([
                    'status' => 'checked_out',
                    'check_out_time' => $now,
                    'is_late_checkout' => $isLate,
                    'late_checkout_fee' => $lateCheckoutFee,
                    'checkout_status' => $checkoutStatus,
                ]);

                Room::where('id', $bookedRoom->room_id)
                    ->update([
                        'status' => Room::STATUS_PREPARING,
                    ]);
            }

            DB::commit();

            Cache::flush();

            event(new DashboardUpdated());

            $name = $booking->walkInGuest
                ? $booking->walkInGuest->first_name . ' ' . $booking->walkInGuest->last_name
                : 'Walk-in Guest';

            $allAddOns = collect();

            foreach ($booking->bookedRooms as $bookedRoom) {
                foreach ($bookedRoom->bookingAddOns as $bookingAddOn) {
                    $allAddOns->push(
                        $bookingAddOn->addOn->add_on_name .
                            ' x' .
                            $bookingAddOn->quantity
                    );
                }
            }

            $addOnsInfo = '';

            if ($allAddOns->isNotEmpty()) {
                $addOnsInfo = ' | Add-ons: ' . $allAddOns->implode(', ');
            }

            \App\Models\BookingHistory::create([
                'booking_id'  => $booking->id,
                'old_status'  => 'checked_in',
                'new_status'  => 'checked_out',
                'change_note' => 'Guest checked out by ' . trim(Auth::user()->first_name . ' ' . Auth::user()->last_name),
                'changed_by'  => Auth::id(),
                'changed_at'  => now(),
            ]);

            StaffActivityLog::create([
                'user_id' => Auth::id(),
                'action' => 'Walk-in Check-Out',
                'details' =>
                'Guest: ' . $name .
                    ' | Reference: ' . $booking->booking_reference,
                'ip_address' => request()->ip(),
                'total_amount' => $booking->total_price,
                'timestamp' => now(),
            ]);

            $checkedOutRooms = $booking->bookedRooms
                ->map(fn($br) => $br->room?->room_number)
                ->filter()
                ->implode(', ');

            NotificationService::notifyAdmins(
                'Walk-in Check-Out',
                $name .
                    ' checked out (Room ' . $checkedOutRooms .
                    ' | Booking: ' .
                    $booking->booking_reference .
                    ')' .
                    $addOnsInfo,
                $booking->id
            );

            return response()->json([
                'message' => 'Guest checked out successfully',
                'booking' => $booking,
            ]);
        } catch (\Exception $e) {

            DB::rollBack();

            Log::error('Check-out error: ' . $e->getMessage());

            return response()->json([
                'message' => 'Failed to check out guest: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * GET BOOKING DETAILS
     */
    public function getBookingDetails($bookingId)
    {
        $booking = Booking::with([
            'walkInGuest',
            'bookedRooms.room.roomType',
            'bookedRooms.bookingAddOns.addOn',
        ])->findOrFail($bookingId);

        $roomSubtotal = $booking->bookedRooms->sum('subtotal');

        $addOnsTotal = $booking->bookedRooms->sum(function ($bookedRoom) {
            return $bookedRoom->bookingAddOns->sum('subtotal');
        });

        return response()->json([
            'booking' => $booking,
            'breakdown' => [
                'room_subtotal' => $roomSubtotal,
                'add_ons_total' => $addOnsTotal,
                'damage_fee' => (float) $booking->damage_fee,
                'total' => (float) $booking->total_price + (float) $booking->damage_fee,
            ]
        ]);
    }

    /**
     * PENDING WALK-IN PAYMENTS (for admin reconciliation)
     */
    public function pendingPayments()
    {
        $bookings = Booking::with([
            'walkInGuest',
            'payments',
            'bookedRooms.room',
        ])
            ->where('booking_type', 'walk_in')
            ->whereHas('payments', function ($q) {
                $q->where('payment_status', 'pending');
            })
            ->latest()
            ->get();

        return response()->json(['data' => $bookings]);
    }

    /**
     * DELETE WALK-IN GUEST
     */
    public function destroy($id)
    {
        $guest = WalkInGuest::findOrFail($id);
        $guest->delete();

        return response()->json([
            'message' => 'Walk-in guest deleted successfully'
        ]);
    }

    private function resolveRange($checkIn, $checkOut, ?string $stayType): array
    {
        $in = Carbon::parse($checkIn)->startOfDay();

        $out = $stayType === 'short_stay'
            ? $in->copy()->addDay()
            : Carbon::parse($checkOut ?? $in)->startOfDay();

        if ($out->lessThanOrEqualTo($in)) {
            $out = $in->copy()->addDay();
        }

        return [$in, $out];
    }

    private function conflictQuery($roomId, Carbon $in, Carbon $out, $excludeBookedRoomId = null)
    {
        $query = BookedRoom::where('room_id', $roomId)
            ->whereNull('archived_at')
            ->whereNull('deleted_at')
            ->whereIn('status', self::BLOCKING_STATUSES)
            ->whereDate('check_in_date', '<', $out->toDateString())
            ->whereRaw(
                "CASE
                    WHEN stay_type = 'short_stay'
                    THEN DATE_ADD(check_in_date, INTERVAL 1 DAY)
                    ELSE check_out_date
                 END > ?",
                [$in->toDateString()]
            );

        if ($excludeBookedRoomId) {
            $query->where('id', '!=', $excludeBookedRoomId);
        }

        return $query;
    }
}
