<?php

namespace App\Http\Controllers;

use App\Events\DashboardUpdated;
use App\Models\Shift;
use App\Models\CashTransaction;
use App\Models\Remittance;
use App\Models\OrderPayment;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class ShiftController extends Controller
{
    // Starting cash for the next shift = cash na naiwan sa drawer pagka-close.
    // Kasama na rito ang float_kept at lahat ng galaw pagkatapos ng huling remit.
    private function nextStartingCash(Shift $shift): float
    {
        return (float) $shift->closed_cash;
    }

    // Cashier = restaurant drawer, staff = inn (booking) drawer
    private function departmentFor($user): string
    {
        return strtolower($user->role) === 'cashier' ? 'restaurant' : 'inn';
    }

    // Unique shift number. Keeps the readable SHIFT-YYYYMMDD-HHMMSS format
    // and only appends -2, -3, ... if a shift was already opened within the
    // same second (e.g. close then immediately open again).
    private function generateShiftNumber(): string
    {
        $base = 'SHIFT-' . now()->format('Ymd-His');
        $number = $base;
        $suffix = 1;

        while (Shift::where('shift_number', $number)->exists()) {
            $suffix++;
            $number = $base . '-' . $suffix;
        }

        return $number;
    }

    // Cash na dapat nasa drawer ngayon: base (float_kept ng huling remit o starting cash)
    // + mga galaw pagkatapos ng remit na iyon
    private function drawerCash(Shift $shift): float
    {
        $last  = Remittance::where('shift_id', $shift->id)->latest('id')->first();
        $since = $last?->created_at;
        $base  = $last ? (float) $last->float_kept : (float) $shift->starting_cash;

        $tx = fn(string $type) => (float) CashTransaction::where('shift_id', $shift->id)
            ->where('type', $type)
            ->when($since, fn($q) => $q->where('created_at', '>', $since))
            ->sum('amount');

        if ($shift->department === 'restaurant') {
            $cash = (float) OrderPayment::where('shift_id', $shift->id)
                ->where('payment_status', 'paid')
                ->where('payment_method', 'cash')
                ->when($since, fn($q) => $q->where('payment_date', '>', $since))
                ->selectRaw('COALESCE(SUM(amount - COALESCE(change_amount, 0)), 0) as total')
                ->value('total');
        } else {
            $booking = fn(string $status) => (float) \App\Models\BookingPayment::where('shift_id', $shift->id)
                ->where('payment_status', $status)
                ->where('payment_method', 'cash')
                ->when($since, fn($q) => $q->where('payment_date', '>', $since))
                ->sum('amount');

            $cash = $booking('paid') - $booking('refunded');
        }

        return round($base + $cash + $tx('pay_in') - $tx('pay_out'), 2);
    }

    // Open shift
    public function open(Request $request)
    {
        $request->validate([
            'starting_cash' => 'required|numeric|min:0'
        ]);

        $userId = Auth::id();
        $department = $this->departmentFor(Auth::user());

        // Check if ANY staff has an open shift (sa parehong department lang)
        $activeShift = Shift::with('openedBy:id,first_name,last_name')
            ->where('department', $department)
            ->whereNull('closed_at')
            ->latest('opened_at')
            ->first();

        if ($activeShift) {
            if ($activeShift->opened_by === $userId) {
                return response()->json([
                    'message' => 'You already have an open shift'
                ], 400);
            }

            return response()->json([
                'message' => 'Another staff already has an open shift',
                'active_shift' => [
                    'shift_number' => $activeShift->shift_number,
                    'staff_name' => trim(
                        optional($activeShift->openedBy)->first_name . ' ' .
                            optional($activeShift->openedBy)->last_name
                    ),
                    'opened_at' => $activeShift->opened_at,
                ],
            ], 409);
        }

        // Shared cash drawer ng department: last closed shift ng ANYONE sa department na ito
        $lastShift = Shift::where('department', $department)
            ->whereNotNull('closed_at')
            ->latest('closed_at')
            ->first();

        $startingCash = $lastShift
            ? $this->nextStartingCash($lastShift)
            : $request->starting_cash;

        // Create the shift record
        $shift = Shift::create([
            'shift_number' => $this->generateShiftNumber(),
            'opened_by' => $userId,
            'department' => $department,
            'starting_cash' => $startingCash,
            'expected_cash' => $startingCash,
            'opened_at' => now(),
        ]);

        broadcast(new DashboardUpdated())->toOthers();

        return response()->json([
            'message' => 'Shift opened successfully',
            'data' => $shift
        ]);
    }

    // Close shift
    public function close(Request $request, $id)
    {
        $request->validate([
            'closed_cash' => 'required|numeric|min:0'
        ]);

        $shift = Shift::findOrFail($id);

        // Only the staff who opened the shift can close it
        if ($shift->opened_by !== Auth::id()) {
            return response()->json([
                'message' => 'Unauthorized'
            ], 403);
        }

        // Check if shift is already closed
        if ($shift->closed_at !== null) {
            return response()->json([
                'message' => 'Shift is already closed'
            ], 400);
        }

        // Expected = laman ng drawer ngayon (pagkatapos ng lahat ng remit)
        $expected = $this->drawerCash($shift);

        // Get the actual cash counted by staff
        $actualCash = (float) $request->closed_cash;

        // Update the shift
        $shift->update([
            'expected_cash' => $expected,
            'closed_cash' => $actualCash,
            'closed_at' => now()
        ]);

        broadcast(new DashboardUpdated())->toOthers();

        // Calculate difference
        $difference = $actualCash - $expected;

        return response()->json([
            'message' => 'Shift closed successfully',
            'expected_cash' => $expected,
            'actual_cash' => $actualCash,
            'difference' => $difference
        ]);
    }

    // Get current active shift
    public function current()
    {
        $user = Auth::user();

        // Staff (inn) at cashier (restaurant) lang ang may shift
        if (!in_array(strtolower($user->role), ['staff', 'cashier'], true)) {
            return response()->json([
                'message' => 'No shift access'
            ], 403);
        }

        $department = $this->departmentFor($user);

        // Get active shift
        $shift = Shift::where('opened_by', $user->id)
            ->whereNull('closed_at')
            ->latest('opened_at')
            ->first();

        if (!$shift) {

            $lastShift = Shift::with('openedBy:id,first_name,last_name')
                ->where('department', $department)
                ->whereNotNull('closed_at')
                ->latest('closed_at')
                ->first();

            $activeShift = Shift::with('openedBy:id,first_name,last_name')
                ->where('department', $department)
                ->whereNull('closed_at')
                ->where('opened_by', '!=', $user->id)
                ->latest('opened_at')
                ->first();

            // 200 (not 404): "no shift" is a normal state, not an error
            return response()->json([
                'has_shift' => false,
                'message' => 'No active shift',

                'active_shift' => $activeShift ? [
                    'shift_number' => $activeShift->shift_number,
                    'staff_name' => trim(
                        optional($activeShift->openedBy)->first_name . ' ' .
                            optional($activeShift->openedBy)->last_name
                    ),
                    'opened_at' => $activeShift->opened_at,
                ] : null,

                'previous_shift' => $lastShift ? [
                    'shift_number' => $lastShift->shift_number,
                    'staff_name' => trim(
                        optional($lastShift->openedBy)->first_name . ' ' .
                            optional($lastShift->openedBy)->last_name
                    ),
                    'closed_at' => $lastShift->closed_at,
                    'closed_cash' => $lastShift->closed_cash,
                    'next_starting_cash' => $this->nextStartingCash($lastShift),
                ] : null,
            ]);
        }

        // Count payments handled (bookings para sa inn, orders para sa restaurant)
        $bookingCount = $shift->department === 'restaurant'
            ? OrderPayment::where('shift_id', $shift->id)
            ->where('user_id', $user->id)
            ->where('payment_status', 'paid')
            ->distinct()
            ->count('order_id')
            : \App\Models\BookingPayment::where('shift_id', $shift->id)
            ->where('received_by', $user->id)
            ->where('payment_status', 'paid')
            ->count();

        $remittance = Remittance::where('shift_id', $shift->id)->latest('id')->first();

        return response()->json([
            'has_shift' => true,
            'drawer_cash' => $this->drawerCash($shift),
            'id' => $shift->id,
            'department' => $shift->department,
            'shift_number' => $shift->shift_number,
            'opened_at' => $shift->opened_at,
            'starting_cash' => $shift->starting_cash,
            'expected_cash' => $shift->expected_cash,
            'handled_bookings' => $bookingCount,
            'remitted' => (bool) $remittance,
            'remittance' => $remittance ? [
                'counted_cash' => (float) $remittance->counted_cash,
                'remit_amount' => (float) $remittance->remit_amount,
                'float_kept'   => (float) $remittance->float_kept,
            ] : null,
        ]);
    }

    // Get all shift records
    //
    // GET /shifts?page=1&per_page=10&status=active|closed&search=kenneth&department=inn|restaurant
    //
    //  - status     : "active" = still open (closed_at is null), "closed" = already closed.
    //                 Omit (or send anything else) to get both.
    //  - search     : staff name (first + last) or shift number.
    //  - per_page   : default 10, min 1, max 100.
    //  - department : default "inn".
    //
    // Response is the plain Laravel paginator
    // (current_page, data, total, per_page, last_page, ...).
    public function index(Request $request)
    {
        $user = Auth::user();

        // Only admin can view all shifts
        if (strtolower($user->role) !== 'admin') {
            return response()->json([
                'message' => 'Unauthorized'
            ], 403);
        }

        $q = Shift::with([
            'openedBy:id,first_name,last_name,role'
        ])
            ->where('department', $request->query('department', 'inn'))
            ->whereHas('openedBy', function ($u) {
                $u->whereIn('role', ['staff', 'cashier']);
            });

        // STATUS FILTER
        if ($request->query('status') === 'active') {
            $q->whereNull('closed_at');
        } elseif ($request->query('status') === 'closed') {
            $q->whereNotNull('closed_at');
        }

        // SEARCH (staff name or shift number)
        if ($request->filled('search')) {
            $term = '%' . trim($request->query('search')) . '%';

            // Wrapped in one group so the OR never escapes the other filters
            $q->where(function ($w) use ($term) {
                $w->where('shift_number', 'like', $term)
                    ->orWhereHas('openedBy', function ($u) use ($term) {
                        $u->whereRaw("CONCAT(first_name, ' ', last_name) LIKE ?", [$term]);
                    });
            });
        }

        // PAGINATION (page comes from ?page automatically)
        $perPage = min(max((int) $request->query('per_page', 10), 1), 100);

        $shifts = $q
            ->latest('opened_at')
            ->paginate($perPage);

        $shifts->getCollection()->transform(function ($shift) {

            if ($shift->department === 'restaurant') {
                $orderPaid = OrderPayment::where('shift_id', $shift->id)
                    ->where('payment_status', 'paid');

                $payments = (clone $orderPaid)
                    ->selectRaw('COALESCE(SUM(amount - COALESCE(change_amount, 0)), 0) as total')
                    ->value('total');

                $bookings = (clone $orderPaid)->count();
            } else {
                // Get payments handled by staff
                $payments = \App\Models\BookingPayment::where(
                    'shift_id',
                    $shift->id
                )
                    ->where('received_by', $shift->opened_by)
                    ->where('payment_status', 'paid')
                    ->sum('amount');

                // Count bookings handled
                $bookings = \App\Models\BookingPayment::where(
                    'shift_id',
                    $shift->id
                )
                    ->where('received_by', $shift->opened_by)
                    ->where('payment_status', 'paid')
                    ->count();
            }

            return [
                'id' => $shift->id,
                'shift_number' => $shift->shift_number,
                'staff_name' =>
                optional($shift->openedBy)->first_name
                    . ' '
                    . optional($shift->openedBy)->last_name,
                'opened_at' => $shift->opened_at,
                'closed_at' => $shift->closed_at,
                'payments_handled' => $payments,
                'starting_cash' => $shift->starting_cash,
                'expected_cash' => $shift->expected_cash,
                'closed_cash' => $shift->closed_cash,
                'handled_bookings' => $bookings,
                'status' => $shift->closed_at ? 'closed' : 'open',
            ];
        });

        return response()->json($shifts);
    }

    // Handled summary (bookings + payments received).
    // Any staff can view their own summary OR a coworker's.
    //
    // GET /staff/handled-summary?period=today&page=1&per_page=10&staff_id=5
    //
    //  - staff_id : optional. Defaults to the logged-in staff.
    //  - Response also returns `staff` (whose summary this is), `viewer_id`
    //    (the logged-in staff) and `staffs` (all staff, for the dropdown).
    public function handledSummary(Request $request)
    {
        $user = Auth::user();

        if (strtolower($user->role) !== 'staff') {
            return response()->json([
                'message' => 'Unauthorized'
            ], 403);
        }

        // All staff accounts (for the "handled by" selector)
        $staffs = \App\Models\User::where('role', 'staff')
            ->orderBy('first_name')
            ->orderBy('last_name')
            ->get(['id', 'first_name', 'last_name', 'profile_image'])
            ->map(fn($s) => [
                'id'   => $s->id,
                'name' => trim($s->first_name . ' ' . $s->last_name),
                'avatar' => $s->profile_image
                    ? (str_starts_with($s->profile_image, 'http')
                        ? $s->profile_image
                        : asset('storage/' . $s->profile_image))
                    : null,
            ])
            ->values();

        // Whose summary are we looking at? (default = me)
        $staffId = (int) $request->query('staff_id', $user->id);
        $target  = $staffs->firstWhere('id', $staffId);

        if (!$target) {
            return response()->json([
                'message' => 'Staff not found'
            ], 404);
        }

        $period = $request->query('period', 'today');

        // Only payments received by the SELECTED staff
        $base = \App\Models\BookingPayment::where('received_by', $target['id']);

        switch ($period) {
            case 'shift':
                $currentShift = Shift::where('opened_by', $target['id'])
                    ->whereNull('closed_at')
                    ->latest('opened_at')
                    ->first();

                $base->where('shift_id', $currentShift?->id ?? 0);
                break;

            case 'today':
                $base->whereDate('payment_date', today());
                break;

            case 'week':
                $base->whereBetween('payment_date', [
                    now()->startOfWeek(),
                    now()->endOfWeek(),
                ]);
                break;

            case 'month':
                $base->whereBetween('payment_date', [
                    now()->startOfMonth(),
                    now()->endOfMonth(),
                ]);
                break;

            default:
                $period = 'all';
                break;
        }

        // Paid payments only
        $paid = (clone $base)->where('payment_status', 'paid');

        // Unique bookings handled
        $bookingsHandled = (clone $paid)
            ->distinct()
            ->count('booking_id');

        // Count + total per payment method
        $byMethod = (clone $paid)
            ->select(
                'payment_method',
                DB::raw('COUNT(*) as count'),
                DB::raw('SUM(amount) as total')
            )
            ->groupBy('payment_method')
            ->get()
            ->keyBy('payment_method');

        $method = function (string $key) use ($byMethod) {
            return [
                'count' => (int) ($byMethod[$key]->count ?? 0),
                'total' => (float) ($byMethod[$key]->total ?? 0),
            ];
        };

        $cash  = $method('cash');
        $gcash = $method('gcash');
        $bank  = $method('bank');
        $qrph  = $method('qrph');

        $online = [
            'count' => $gcash['count'] + $bank['count'] + $qrph['count'],
            'total' => $gcash['total'] + $bank['total'] + $qrph['total'],
            'gcash' => $gcash,
            'bank'  => $bank,
            'qrph'  => $qrph,
        ];

        // Refunds processed by the selected staff
        $refunds = (clone $base)
            ->where('payment_status', 'refunded')
            ->select(
                DB::raw('COUNT(*) as count'),
                DB::raw('COALESCE(SUM(amount), 0) as total')
            )
            ->first();

        // Recent payments
        $perPage = min(max((int) $request->query('per_page', 10), 1), 100);

        $recentPaginator = (clone $paid)
            ->with('booking:id,booking_reference')
            ->orderByDesc('payment_date')
            ->paginate($perPage);

        $recent = $recentPaginator->getCollection()
            ->map(function ($p) {
                return [
                    'id' => $p->id,
                    'receipt_number' => $p->receipt_number,
                    'booking_reference' => optional($p->booking)->booking_reference,
                    'amount' => (float) $p->amount,
                    'payment_method' => $p->payment_method,
                    'payment_date' => $p->payment_date,
                ];
            });

        return response()->json([
            'period' => $period,
            'staff' => $target,
            'viewer_id' => $user->id,
            'staffs' => $staffs,
            'bookings_handled' => $bookingsHandled,
            'total_collected' => $cash['total'] + $online['total'],
            'payments_count' => $cash['count'] + $online['count'],
            'cash' => $cash,
            'online' => $online,
            'refunds' => [
                'count' => (int) ($refunds->count ?? 0),
                'total' => (float) ($refunds->total ?? 0),
            ],
            'recent' => $recent->values(),
            'pagination' => [
                'current_page' => $recentPaginator->currentPage(),
                'last_page' => $recentPaginator->lastPage(),
                'per_page' => $recentPaginator->perPage(),
                'total' => $recentPaginator->total(),
                'from' => $recentPaginator->firstItem(),
                'to' => $recentPaginator->lastItem(),
            ],
        ]);
    }
    
    // Get one shift
    public function show($id)
    {
        $shift = Shift::with('transactions')
            ->findOrFail($id);

        return response()->json($shift);
    }
}
