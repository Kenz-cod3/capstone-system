<?php

namespace App\Http\Controllers;

use App\Events\DashboardUpdated;
use App\Models\CashTransaction;
use App\Models\Shift;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class CashTransactionController extends Controller
{
    /**
     * How much cash SHOULD be in the drawer for this shift.
     * Same formula as RemittanceController::breakdown() so Cash Collections
     * ("Should Have") and the Remittance screen always agree.
     *
     *   starting cash
     *   + cash booking payments (paid)      [inn only]
     *   - cash refunds                      [inn only]
     *   + cash order payments (net of change) [restaurant only]
     *   + pay in
     *   - pay out
     */
    private function expectedCashFor(Shift $shift): float
    {
        $bookingCash = 0;
        $cashRefunds = 0;
        $orderCash   = 0;

        if ($shift->department === 'restaurant') {
            $orderCash = DB::table('order_payments')
                ->where('shift_id', $shift->id)
                ->where('payment_method', 'cash')
                ->where('payment_status', 'paid')
                ->selectRaw('COALESCE(SUM(amount - COALESCE(change_amount, 0)), 0) as total')
                ->value('total');
        } else {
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
        }

        $payIn = CashTransaction::where('shift_id', $shift->id)
            ->where('type', 'pay_in')
            ->sum('amount');

        $payOut = CashTransaction::where('shift_id', $shift->id)
            ->where('type', 'pay_out')
            ->sum('amount');

        $expected = (float) $shift->starting_cash
            + (float) $bookingCash
            - (float) $cashRefunds
            + (float) $orderCash
            + (float) $payIn
            - (float) $payOut;

        return round($expected, 2);
    }

    /** Recalculate and save shifts.expected_cash. */
    private function syncExpectedCash(Shift $shift): void
    {
        $shift->update([
            'expected_cash' => $this->expectedCashFor($shift),
        ]);
    }

    // GET ALL
    // Optional filters (all backend-side):
    //   ?type=pay_in|pay_out        ?category_id=3        ?shift_id=12
    //   ?date_from=2026-11-01       ?date_to=2026-11-30   (inclusive, YYYY-MM-DD)
    //   ?search=text                (description, staff name or category name)
    //   ?page=1&per_page=10         (max 100)
    //
    // With per_page  -> Laravel paginator + "summary" (totals of ALL filtered rows)
    // Without per_page -> the old plain array (so other pages keep working)
    public function index(Request $request)
    {
        $request->validate([
            'date_from' => 'nullable|date',
            'date_to'   => 'nullable|date',
        ]);

        $q = CashTransaction::with([
            'category',
            'user:id,first_name,last_name,role',
        ])
            ->whereHas('user', function ($u) {
                $u->where('role', 'staff');
            });

        if ($request->filled('type') && in_array($request->type, ['pay_in', 'pay_out'])) {
            $q->where('type', $request->type);
        }

        if ($request->filled('category_id')) {
            $q->where('category_id', $request->integer('category_id'));
        }

        if ($request->filled('shift_id')) {
            $q->where('shift_id', $request->integer('shift_id'));
        }

        if ($request->filled('date_from')) {
            $q->whereDate('created_at', '>=', $request->date_from);
        }

        if ($request->filled('date_to')) {
            $q->whereDate('created_at', '<=', $request->date_to);
        }

        if ($request->filled('search')) {
            $term = '%' . trim($request->search) . '%';

            $q->where(function ($w) use ($term) {
                $w->where('description', 'like', $term)
                    ->orWhereHas('user', function ($u) use ($term) {
                        $u->whereRaw("CONCAT(first_name, ' ', last_name) LIKE ?", [$term]);
                    })
                    ->orWhereHas('category', function ($c) use ($term) {
                        $c->where('name', 'like', $term);
                    });
            });
        }

        if (!$request->filled('per_page')) {
            return $q->latest()->get();
        }

        // Totals across ALL filtered rows (not just the current page)
        $sums = (clone $q)
            ->toBase()
            ->selectRaw(
                "COALESCE(SUM(CASE WHEN type = 'pay_in'  THEN amount ELSE 0 END), 0) AS total_deposits,
                 COALESCE(SUM(CASE WHEN type = 'pay_out' THEN amount ELSE 0 END), 0) AS total_expenses,
                 COUNT(CASE WHEN type = 'pay_in'  THEN 1 END) AS deposit_count,
                 COUNT(CASE WHEN type = 'pay_out' THEN 1 END) AS expense_count"
            )
            ->first();

        $perPage = min(max($request->integer('per_page'), 1), 100);

        $paginated = $q->latest()->paginate($perPage);

        return response()->json(array_merge($paginated->toArray(), [
            'summary' => [
                'total_deposits' => (float) $sums->total_deposits,
                'total_expenses' => (float) $sums->total_expenses,
                'deposit_count'  => (int) $sums->deposit_count,
                'expense_count'  => (int) $sums->expense_count,
            ],
        ]));
    }

    // STORE
    public function store(Request $request)
    {
        $request->validate([
            'type' => 'required|in:pay_in,pay_out',
            'amount' => 'required|numeric|min:1',
            'category_id' => 'required|exists:cash_categories,id',
            'recorded_by' => 'nullable|exists:users,id',
            'description' => 'nullable|string|max:255',
        ]);

        // AUTO SHIFT
        $shift = Shift::where('opened_by', Auth::id())
            ->whereNull('closed_at')
            ->first();

        if (!$shift) {
            return response()->json([
                'message' => 'Please open shift first'
            ], 400);
        }

        $transaction = CashTransaction::create([
            'shift_id' => $shift->id,
            'type' => $request->type,
            'amount' => $request->amount,
            'category_id' => $request->category_id,
            'description' => $request->description ?? 'Manual entry',
            'recorded_by' => $request->recorded_by ?? Auth::id(),
        ]);

        // UPDATE expected_cash IN REAL TIME
        $this->syncExpectedCash($shift);

        // REALTIME DASHBOARD UPDATE
        broadcast(new DashboardUpdated())->toOthers();

        return response()->json([
            'message' => 'Transaction added',
            'data' => $transaction->load([
                'category',
                'user:id,first_name,last_name,role'
            ])
        ], 201);
    }

    // UPDATE
    public function update(Request $request, $id)
    {
        $request->validate([
            'type' => 'required|in:pay_in,pay_out',
            'amount' => 'required|numeric|min:1',
            'category_id' => 'required|exists:cash_categories,id',
            'recorded_by' => 'nullable|exists:users,id',
            'description' => 'nullable|string|max:255',
        ]);

        $transaction = CashTransaction::findOrFail($id);

        $transaction->update([
            'type' => $request->type,
            'amount' => $request->amount,
            'category_id' => $request->category_id,
            'recorded_by' => $request->recorded_by ?? $transaction->recorded_by,
            'description' => $request->description ?? $transaction->description,
        ]);

        // RECALCULATE expected_cash AFTER UPDATE
        $this->syncExpectedCash(Shift::findOrFail($transaction->shift_id));

        // REALTIME DASHBOARD UPDATE
        broadcast(new DashboardUpdated())->toOthers();

        return response()->json([
            'message' => 'Transaction updated',
            'data' => $transaction->load([
                'category',
                'user:id,first_name,last_name,role'
            ])
        ]);
    }

    // DELETE
    public function destroy($id)
    {
        $transaction = CashTransaction::findOrFail($id);
        $shiftId = $transaction->shift_id;

        $transaction->delete();

        // RECALCULATE expected_cash AFTER DELETE
        $this->syncExpectedCash(Shift::findOrFail($shiftId));

        // REALTIME DASHBOARD UPDATE
        broadcast(new DashboardUpdated())->toOthers();

        return response()->json([
            'message' => 'Transaction deleted'
        ]);
    }

    // TOTAL EXPENSES (FOR DASHBOARD)
    public function totalExpenses()
    {
        $total = CashTransaction::where('type', 'pay_out')
            ->sum('amount');

        return response()->json([
            'total_expenses' => $total
        ]);
    }
}