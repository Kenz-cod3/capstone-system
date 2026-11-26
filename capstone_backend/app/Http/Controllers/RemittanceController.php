<?php

namespace App\Http\Controllers;

use App\Models\Remittance;
use App\Models\Shift;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class RemittanceController extends Controller
{
    // Cashier = restaurant drawer, staff = inn drawer
    private function departmentFor($user): string
    {
        return strtolower($user->role) === 'cashier' ? 'restaurant' : 'inn';
    }

    // ADMIN: GET /remittances/summary
    public function summary(Request $request)
    {
        abort_unless(strtolower(Auth::user()->role) === 'admin', 403);

        $request->validate(['department' => 'nullable|in:inn,restaurant']);

        $rows = Remittance::query()
            ->when(
                $request->filled('department'),
                fn($q) =>
                $q->whereHas('shift', fn($s) => $s->where('department', $request->department))
            )
            ->selectRaw(
                'status,
                 COUNT(*) as count,
                 COALESCE(SUM(remit_amount), 0) as remitted,
                 COALESCE(SUM(received_amount), 0) as received'
            )
            ->groupBy('status')
            ->get()
            ->keyBy('status');

        $get = fn(string $s, string $f) => (float) ($rows[$s]->$f ?? 0);

        return response()->json([
            'pending' => [
                'count'  => (int) ($rows['pending']->count ?? 0),
                'amount' => $get('pending', 'remitted'),
            ],
            'received' => [
                'count'  => (int) ($rows['received']->count ?? 0),
                'amount' => $get('received', 'received'),
            ],
            'discrepancy' => [
                'count'  => (int) ($rows['discrepancy']->count ?? 0),
                // net difference: received minus what staff declared
                'amount' => round($get('discrepancy', 'received') - $get('discrepancy', 'remitted'), 2),
            ],
            'total_received' => round($get('received', 'received') + $get('discrepancy', 'received'), 2),
        ]);
    }

    /** How much cash SHOULD be in the drawer since the last remittance (or since shift start). */
    private function breakdown(Shift $shift): array
    {
        $isRestaurant = $shift->department === 'restaurant';

        $last  = Remittance::where('shift_id', $shift->id)->latest('id')->first();
        $since = $last?->created_at;
        $base  = $last ? (float) $last->float_kept : (float) $shift->starting_cash;

        $bookingCash = 0;
        $cashRefunds = 0;
        $orderCash   = 0;

        if ($isRestaurant) {
            $orderCash = DB::table('order_payments')
                ->where('shift_id', $shift->id)
                ->where('payment_method', 'cash')
                ->where('payment_status', 'paid')
                ->when($since, fn($q) => $q->where('payment_date', '>', $since))
                ->selectRaw('COALESCE(SUM(amount - COALESCE(change_amount, 0)), 0) as total')
                ->value('total');
        } else {
            $bookingCash = DB::table('booking_payments')
                ->where('shift_id', $shift->id)
                ->where('payment_method', 'cash')
                ->where('payment_status', 'paid')
                ->when($since, fn($q) => $q->where('payment_date', '>', $since))
                ->sum('amount');

            $cashRefunds = DB::table('booking_payments')
                ->where('shift_id', $shift->id)
                ->where('payment_method', 'cash')
                ->where('payment_status', 'refunded')
                ->when($since, fn($q) => $q->where('payment_date', '>', $since))
                ->sum('amount');
        }

        $payIn = DB::table('cash_transactions')
            ->where('shift_id', $shift->id)->where('type', 'pay_in')
            ->when($since, fn($q) => $q->where('created_at', '>', $since))
            ->sum('amount');

        $payOut = DB::table('cash_transactions')
            ->where('shift_id', $shift->id)->where('type', 'pay_out')
            ->when($since, fn($q) => $q->where('created_at', '>', $since))
            ->sum('amount');

        $expected = $base + $bookingCash - $cashRefunds + $orderCash + $payIn - $payOut;

        return [
            'department'    => $shift->department,
            'starting_cash' => $base, // opening ng remit na ito (float_kept ng huli, o starting cash)
            'booking_cash'  => (float) $bookingCash,
            'order_cash'    => (float) $orderCash,
            'cash_refunds'  => (float) $cashRefunds,
            'pay_in'        => (float) $payIn,
            'pay_out'       => (float) $payOut,
            'expected_cash' => round((float) $expected, 2),
        ];
    }

    private function currentShift(): ?Shift
    {
        return Shift::where('opened_by', Auth::id())
            ->where('department', $this->departmentFor(Auth::user()))
            ->whereNull('closed_at')
            ->latest('opened_at')
            ->first();
    }

    // STAFF / CASHIER: GET /remittances/preview
    public function preview()
    {
        $shift = $this->currentShift();
        if (!$shift) return response()->json(['message' => 'No open shift.'], 404);

        return response()->json([
            'shift_id'     => $shift->id,
            'shift_number' => $shift->shift_number,
            ...$this->breakdown($shift),
        ]);
    }

    // STAFF / CASHIER: POST /remittances
    public function store(Request $request)
    {
        $data = $request->validate([
            'counted_cash'  => 'required|numeric|min:0',
            'remit_amount'  => 'required|numeric|min:0|lte:counted_cash',
            'staff_remarks' => 'nullable|string|max:255',
        ]);

        $shift = $this->currentShift();
        if (!$shift) return response()->json(['message' => 'No open shift.'], 404);

        $expected = $this->breakdown($shift)['expected_cash'];
        $variance = round($data['counted_cash'] - $expected, 2);

        // Real-world rule: any shortage/overage must be explained
        if (abs($variance) > 0 && blank($data['staff_remarks'] ?? null)) {
            return response()->json([
                'message' => 'Your count is off by ₱' . number_format(abs($variance), 2) . '. Please add a remark.',
            ], 422);
        }

        $remittance = Remittance::create([
            'shift_id'      => $shift->id,
            'staff_id'      => Auth::id(),
            'expected_cash' => $expected,
            'counted_cash'  => $data['counted_cash'],
            'variance'      => $variance,
            'remit_amount'  => $data['remit_amount'],
            'float_kept'    => round($data['counted_cash'] - $data['remit_amount'], 2),
            'staff_remarks' => $data['staff_remarks'] ?? null,
        ]);

        // TODO: notify admins here with your existing Notification + NotificationCreated event

        return response()->json($remittance->load('staff'), 201);
    }

    // ADMIN: GET /remittances?status=pending&search=kenneth&department=restaurant
    // STAFF / CASHIER: sees their own department only (add ?mine=1 for own records only)
    public function index(Request $request)
    {
        $user = Auth::user();
        $role = strtolower($user->role);

        abort_unless(in_array($role, ['admin', 'staff', 'cashier']), 403);

        $q = Remittance::with([
            'staff:id,first_name,last_name',
            'shift:id,shift_number,department',
            'receiver:id,first_name,last_name',
        ])->latest();

        // Staff/cashier only see their own department; admin can filter with ?department=
        if ($role !== 'admin') {
            $dept = $this->departmentFor($user);
            $q->whereHas('shift', fn($s) => $s->where('department', $dept));
        } elseif ($request->filled('department')) {
            $q->whereHas('shift', fn($s) => $s->where('department', $request->department));
        }

        // Pass ?mine=1 to get only the logged-in user's own records.
        if ($request->boolean('mine')) {
            $q->where('staff_id', $user->id);
        }

        if ($request->filled('status')) {
            $q->where('status', $request->status);
        }

        // Search by staff name or shift number
        if ($request->filled('search')) {
            $term = '%' . trim($request->search) . '%';

            $q->where(function ($w) use ($term) {
                $w->whereHas('staff', function ($s) use ($term) {
                    $s->whereRaw("CONCAT(first_name, ' ', last_name) LIKE ?", [$term]);
                })->orWhereHas('shift', function ($s) use ($term) {
                    $s->where('shift_number', 'like', $term);
                });
            });
        }

        $paginated = $q->paginate($request->integer('per_page', 20));

        $paginated->getCollection()->transform(function ($r) use ($user) {
            $r->is_mine = (int) $r->staff_id === (int) $user->id;
            return $r;
        });

        return response()->json($paginated);
    }

    // ADMIN: PUT /remittances/{remittance}/receive
    public function receive(Request $request, Remittance $remittance)
    {
        abort_unless(strtolower(Auth::user()->role) === 'admin', 403);

        $data = $request->validate([
            'received_amount' => 'required|numeric|min:0',
            'admin_remarks'   => 'nullable|string|max:255',
        ]);

        if ($remittance->status !== 'pending') {
            return response()->json(['message' => 'Already processed.'], 422);
        }

        $matches = round($data['received_amount'], 2) === round((float) $remittance->remit_amount, 2);

        if (!$matches && blank($data['admin_remarks'] ?? null)) {
            return response()->json(['message' => 'Amount differs from what staff declared. Please add a remark.'], 422);
        }

        $remittance->update([
            'status'          => $matches ? 'received' : 'discrepancy',
            'received_amount' => $data['received_amount'],
            'admin_remarks'   => $data['admin_remarks'] ?? null,
            'received_by'     => Auth::id(),
            'received_at'     => now(),
        ]);

        return response()->json($remittance->fresh(['staff', 'receiver']));
    }
}
