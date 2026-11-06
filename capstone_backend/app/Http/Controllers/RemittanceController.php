<?php

namespace App\Http\Controllers;

use App\Models\Remittance;
use App\Models\Shift;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class RemittanceController extends Controller
{
    // ADMIN: GET /remittances/summary
    public function summary()
    {
        abort_unless(Auth::user()->role === 'admin', 403);

        $rows = Remittance::selectRaw(
            'status,
         COUNT(*) as count,
         COALESCE(SUM(remit_amount), 0) as remitted,
         COALESCE(SUM(received_amount), 0) as received'
        )->groupBy('status')->get()->keyBy('status');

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

    /** How much cash SHOULD be in the drawer for this shift. */
    private function breakdown(Shift $shift): array
    {
        $until = $shift->closed_at ?? now();

        $bookingCash = DB::table('booking_payments')
            ->where('shift_id', $shift->id)
            ->where('payment_method', 'cash')
            ->where('payment_status', 'paid')
            ->sum('amount');

        $cashRefunds = DB::table('booking_payments')
            ->where('shift_id', $shift->id)
            ->where('payment_method', 'cash')
            ->where('payment_status', 'refunded')
            ->sum('amount');

        // order_payments has no shift_id, so match by cashier + time window.
        // CHECK: confirm that order_payments.user_id is the cashier, not the customer.
        $orderCash = DB::table('order_payments')
            ->where('user_id', $shift->opened_by)
            ->where('payment_method', 'cash')
            ->where('payment_status', 'paid')
            ->whereBetween('payment_date', [$shift->opened_at, $until])
            ->selectRaw('COALESCE(SUM(amount - change_amount), 0) as total')
            ->value('total');

        $payIn  = DB::table('cash_transactions')->where('shift_id', $shift->id)->where('type', 'pay_in')->sum('amount');
        $payOut = DB::table('cash_transactions')->where('shift_id', $shift->id)->where('type', 'pay_out')->sum('amount');

        $expected = $shift->starting_cash + $bookingCash - $cashRefunds + $orderCash + $payIn - $payOut;

        return [
            'starting_cash' => (float) $shift->starting_cash,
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
        return Shift::where('opened_by', Auth::id())->whereNull('closed_at')->latest('opened_at')->first();
    }

    // STAFF: GET /remittances/preview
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

    // STAFF: POST /remittances
    public function store(Request $request)
    {
        $data = $request->validate([
            'counted_cash'  => 'required|numeric|min:0',
            'remit_amount'  => 'required|numeric|min:0|lte:counted_cash',
            'staff_remarks' => 'nullable|string|max:255',
        ]);

        $shift = $this->currentShift();
        if (!$shift) return response()->json(['message' => 'No open shift.'], 404);

        if (Remittance::where('shift_id', $shift->id)->exists()) {
            return response()->json(['message' => 'This shift already has a remittance.'], 422);
        }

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

    // ADMIN: GET /remittances?status=pending&search=kenneth
    // STAFF: sees only their own
    public function index(Request $request)
    {
        $user = Auth::user();

        $q = Remittance::with(['staff:id,first_name,last_name', 'shift:id,shift_number', 'receiver:id,first_name,last_name'])
            ->latest();

        if ($user->role !== 'admin') {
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

        return response()->json($q->paginate($request->integer('per_page', 20)));
    }

    // ADMIN: PUT /remittances/{remittance}/receive
    public function receive(Request $request, Remittance $remittance)
    {
        abort_unless(Auth::user()->role === 'admin', 403);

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