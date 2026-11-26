<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Models\Room;
use App\Models\Booking;
use App\Models\BookingPayment;
use App\Models\CashTransaction;
use App\Models\WalkInGuest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;
use Illuminate\Support\Facades\Auth;
use App\Models\Remittance;
use App\Models\Shift;
use App\Models\BookingHistory;
use App\Models\RoomIncident;

class DashboardController extends Controller
{
    /**
     * Get basic dashboard stats (fast endpoint)
     */
    public function stats()
    {
        $user = Auth::user();
        $isStaff = $user->role === 'staff';
        $currentYear = Carbon::now()->year;

        // GUESTS
        // Staff: unique guests ng active bookings
        // Admin: lahat ng guests (registered + walk-in)
        $totalGuests = $isStaff
            ? $this->activeGuestCount()
            : User::where('role', 'guest')->count() + WalkInGuest::count();

        // ROOMS — single query
        $roomCounts = Room::whereNull('deleted_at')
            ->selectRaw('status, COUNT(*) as count')
            ->groupBy('status')
            ->pluck('count', 'status');

        $occupied    = $roomCounts['occupied']    ?? 0;
        $available   = $roomCounts['available']   ?? 0;
        $reserved    = $roomCounts['reserved']    ?? 0;
        $maintenance = $roomCounts['maintenance'] ?? 0;
        $ongoing     = $roomCounts['ongoing']     ?? 0;
        $preparing   = $roomCounts['preparing']   ?? 0;

        $totalActiveRooms = $occupied + $available + $ongoing + $preparing;
        $currentOccupancyRate = $totalActiveRooms > 0
            ? round(($occupied / $totalActiveRooms) * 100, 2)
            : 0;

        // BOOKINGS - using booked_rooms status
        $activeBookings = $isStaff
            ? $this->activeBookingsQuery()->count()
            : Booking::whereNull('deleted_at')->count();

        // REVENUE & EXPENSES
        // Staff: shift-based (shift_id), hindi na timestamp window
        // Admin: year revenue, lahat ng pay_out
        if ($isStaff) {
            $staffData     = $this->staffTotals();
            $totalRevenue  = $staffData['revenue'];
            $totalExpenses = $staffData['expenses'];
        } else {
            $paid = BookingPayment::where('payment_status', 'paid')
                ->whereYear('payment_date', $currentYear)
                ->sum('amount');

            $refunded = BookingPayment::where('payment_status', 'refunded')
                ->whereYear('payment_date', $currentYear)
                ->sum('amount');

            $totalRevenue = $paid - $refunded;

            $totalExpenses = CashTransaction::where('type', 'pay_out')
                ->whereYear('created_at', $currentYear)
                ->sum('amount');
        }

        // WEEK
        $startOfThisWeek = Carbon::now()->startOfWeek();
        $endOfThisWeek   = Carbon::now()->endOfWeek();
        $startOfLastWeek = Carbon::now()->subWeek()->startOfWeek();
        $endOfLastWeek   = Carbon::now()->subWeek()->endOfWeek();

        $thisWeekRevenue = BookingPayment::where('payment_status', 'paid')
            ->whereBetween('payment_date', [$startOfThisWeek, $endOfThisWeek])
            ->sum('amount');

        $lastWeekPaid = BookingPayment::where('payment_status', 'paid')
            ->whereBetween('payment_date', [$startOfLastWeek, $endOfLastWeek])
            ->sum('amount');

        $lastWeekRefunded = BookingPayment::where('payment_status', 'refunded')
            ->whereBetween('payment_date', [$startOfLastWeek, $endOfLastWeek])
            ->sum('amount');

        $lastWeekRevenue = $lastWeekPaid - $lastWeekRefunded;

        // Admin: idagdag ang na-remit na cash ng Restaurant sa revenue
        // (wala ito sa BookingPayment). Sasama ito sa Total Profit sa baba.
        if (!$isStaff) {
            $totalRevenue += $this->restaurantIncome();
            $thisWeekRevenue += $this->restaurantBetween($startOfThisWeek, $endOfThisWeek);
            $lastWeekRevenue += $this->restaurantBetween($startOfLastWeek, $endOfLastWeek);
        }

        // Week-over-week for both staff and admin
        $revenueChange = $lastWeekRevenue > 0 ? min((($thisWeekRevenue - $lastWeekRevenue) / $lastWeekRevenue) * 100, 100) : ($thisWeekRevenue > 0 ? 100 : 0);

        $thisWeekExpenses = CashTransaction::where('type', 'pay_out')->whereBetween('created_at', [$startOfThisWeek, $endOfThisWeek])->sum('amount');
        $lastWeekExpenses = CashTransaction::where('type', 'pay_out')->whereBetween('created_at', [$startOfLastWeek, $endOfLastWeek])->sum('amount');

        $expensesChange = $lastWeekExpenses > 0 ? min((($thisWeekExpenses - $lastWeekExpenses) / $lastWeekExpenses) * 100, 100) : ($thisWeekExpenses > 0 ? 100 : 0);

        $totalProfit    = $totalRevenue - $totalExpenses;
        $thisWeekProfit = $thisWeekRevenue - $thisWeekExpenses;
        $lastWeekProfit = $lastWeekRevenue - $lastWeekExpenses;

        $profitChange = $lastWeekProfit != 0 ? min((($thisWeekProfit - $lastWeekProfit) / abs($lastWeekProfit)) * 100, 100) : ($thisWeekProfit > 0 ? 100 : 0);

        // RECENT BOOKINGS
        $recentBookings = Booking::with([
            'user',
            'walkInGuest',
            'bookedRooms.room',
            'latestPayment',
        ])
            ->latest()
            ->limit(8)
            ->get();

        // Booking status = status ng active room, kung wala (lahat tapos na) yung una
        $recentBookings->each(function ($booking) {
            $rooms = $booking->bookedRooms->whereNull('archived_at');

            $active = $rooms->first(
                fn($br) => !in_array($br->status, ['checked_out', 'cancelled', 'refunded'], true)
            );

            $booking->booking_status =
                ($active ?? $rooms->first() ?? $booking->bookedRooms->first())?->status
                ?? 'pending';
        });

        // Total na na-refund per booking (para makita pa rin sa Recent Bookings)
        $refundedByBooking = BookingPayment::where('payment_status', 'refunded')
            ->whereIn('booking_id', $recentBookings->pluck('id'))
            ->selectRaw('booking_id, SUM(amount) as total')
            ->groupBy('booking_id')
            ->pluck('total', 'booking_id');

        $recentBookings->each(function ($booking) use ($refundedByBooking) {
            // Orihinal na total: kasama pa rin ang refunded/cancelled rooms
            $booking->display_total = (float) $booking->bookedRooms
                ->whereNull('archived_at')
                ->sum('subtotal');

            $booking->refunded_amount = (float) ($refundedByBooking[$booking->id] ?? 0);
        });

        // RECENT ACTIVITY (new, confirmed, check-in, check-out, etc.)
        $recentActivity = BookingHistory::with([
            'user',
            'booking.user',
            'booking.walkInGuest',
            'booking.bookedRooms.room',
        ])
            ->whereIn('new_status', [
                'pending',
                'confirmed',
                'checked_in',
                'checked_out',
                'cancelled',
                'refunded',
            ])
            ->orderByDesc('changed_at')
            ->limit(10)
            ->get()
            ->map(function ($h) {
                $booking = $h->booking;

                $guest = trim(
                    ($booking?->walkInGuest?->first_name ?? '') . ' ' .
                        ($booking?->walkInGuest?->last_name ?? '')
                );

                if (!$guest) {
                    $guest = trim(
                        ($booking?->user?->first_name ?? '') . ' ' .
                            ($booking?->user?->last_name ?? '')
                    );
                }

                $rooms = $booking?->bookedRooms
                    ?->map(fn($br) => $br->room?->room_number)
                    ->filter()
                    ->unique()
                    ->implode(', ');

                return [
                    'id'         => $h->id,
                    'booking_id' => $h->booking_id,
                    'reference'  => $booking?->booking_reference,
                    'old_status' => $h->old_status,
                    'new_status' => $h->new_status,
                    'note'       => $h->change_note,
                    'guest'      => $guest ?: 'Unnamed Guest',
                    'rooms'      => $rooms ?: '-',
                    'staff'      => $h->user
                        ? trim($h->user->first_name . ' ' . $h->user->last_name)
                        : null,
                    'changed_at' => $h->changed_at,
                ];
            });

        // OCCUPANCY STATUS
        $occupancyStatus = 'normal';
        $occupancyAlert  = null;
        if ($currentOccupancyRate >= 90) {
            $occupancyStatus = 'critical';
            $occupancyAlert  = 'High occupancy! Only ' . ($totalActiveRooms - $occupied) . ' rooms left.';
        } elseif ($currentOccupancyRate >= 75) {
            $occupancyStatus = 'high';
            $occupancyAlert  = 'Occupancy is above 75%. Consider additional staff scheduling.';
        } elseif ($currentOccupancyRate <= 20 && $currentOccupancyRate > 0) {
            $occupancyStatus = 'low';
            $occupancyAlert  = 'Low occupancy. Consider running promotions or discounts.';
        } elseif ($currentOccupancyRate == 0) {
            $occupancyStatus = 'empty';
            $occupancyAlert  = 'No rooms currently occupied.';
        }

        return response()->json([
            'stats' => [
                'guests'          => $totalGuests,
                'rooms'           => $totalActiveRooms,
                'bookings'        => $activeBookings,
                'revenue'         => $totalRevenue,
                'expenses'        => $totalExpenses,
                'profit'          => $totalProfit,
                'revenue_change'  => round($revenueChange, 1),
                'expenses_change' => round($expensesChange, 1),
                'profit_change'   => round($profitChange, 1),
                'shift_scope'     => $staffData['scope'] ?? null,
                'remittances'     => $isStaff ? null : $this->remittanceStats(),
                'shift_number'    => $staffData['shift_number'] ?? null,
                // cashOnDrawer() already handles the "no open shift" case
                'cash_on_drawer'  => ($isStaff && !$this->currentShift())
                    ? 0
                    : $this->cashOnDrawer(),
            ],
            'recentBookings' => $recentBookings,
            'recentActivity' => $this->recentActivityFeed($recentActivity),
            'occupancy'      => $currentOccupancyRate,
            'occupancyMetrics' => [
                'current' => $currentOccupancyRate,
                'status'  => $occupancyStatus,
                'alert'   => $occupancyAlert,
            ],
            'roomStatus' => [
                ['name' => 'Available',   'value' => $available,   'color' => '#2e7d64'],
                ['name' => 'Reserved',    'value' => $reserved,    'color' => '#fbbf24'],
                ['name' => 'Occupied',    'value' => $occupied,    'color' => '#3b82f6'],
                ['name' => 'Maintenance', 'value' => $maintenance, 'color' => '#ef4444'],
                ['name' => 'Preparing',   'value' => $preparing,   'color' => '#8b5cf6'],
                ['name' => 'Ongoing',     'value' => $ongoing,     'color' => '#f59e0b'],
            ],
        ])->header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    }

    /**
     * Get daily financial data for an arbitrary date range (custom range picker)
     */
    public function financialRange(Request $request)
    {
        $request->validate([
            'from' => 'required|date',
            'to'   => 'required|date|after_or_equal:from',
        ]);

        $from = Carbon::parse($request->from)->startOfDay();
        $to   = Carbon::parse($request->to)->endOfDay();

        $dailyPaidRaw = BookingPayment::where('payment_status', 'paid')
            ->whereBetween('payment_date', [$from, $to])
            ->selectRaw('DATE(payment_date) as date, SUM(amount) as total')
            ->groupBy('date')
            ->pluck('total', 'date');

        $dailyRefundRaw = BookingPayment::where('payment_status', 'refunded')
            ->whereBetween('payment_date', [$from, $to])
            ->selectRaw('DATE(payment_date) as date, SUM(amount) as total')
            ->groupBy('date')
            ->pluck('total', 'date');

        $dailyExpensesRaw = CashTransaction::where('type', 'pay_out')
            ->whereBetween('created_at', [$from, $to])
            ->selectRaw('DATE(created_at) as date, SUM(amount) as total')
            ->groupBy('date')
            ->pluck('total', 'date');

        $dailyRestaurantRaw = Auth::user()->role === 'staff'
            ? collect()
            : $this->restaurantDaily($from, $to);

        $result = [];
        $cursor = $from->copy();
        while ($cursor->lte($to)) {
            $dateStr = $cursor->toDateString();
            $rev = ($dailyPaidRaw[$dateStr] ?? 0) - ($dailyRefundRaw[$dateStr] ?? 0)
                + (float) ($dailyRestaurantRaw[$dateStr] ?? 0);
            $exp = $dailyExpensesRaw[$dateStr] ?? 0;

            $result[] = [
                'name'     => $cursor->format('M d'),
                'date'     => $dateStr,
                'revenue'  => $rev,
                'expenses' => $exp,
                'profit'   => $rev - $exp,
            ];
            $cursor->addDay();
        }

        return response()->json(['financialRangeTrend' => $result]);
    }

    /**
     * Daily occupancy for an arbitrary date range (custom range picker)
     */
    public function occupancyRange(Request $request)
    {
        $request->validate([
            'from' => 'required|date',
            'to'   => 'required|date|after_or_equal:from',
        ]);

        $from = Carbon::parse($request->from)->startOfDay();
        $to   = Carbon::parse($request->to)->startOfDay();

        $out = [];
        foreach ($this->occupancyByDate($from, $to) as $date => $occ) {
            $out[] = [
                'day'       => Carbon::parse($date)->format('M d, Y'),
                'occupancy' => $occ,
                'fullDate'  => $date,
            ];
        }

        return response()->json(['occupancyRangeTrend' => $out]);
    }

    /**
     * Get full dashboard with charts and trends (slower endpoint)
     */
    public function index()
    {
        $user = Auth::user();
        $isStaff = $user->role === 'staff';

        $currentYear = Carbon::now()->year;
        $lastYear = $currentYear - 1;

        // GUESTS
        $totalGuests = $isStaff
            ? $this->activeGuestCount()
            : User::where('role', 'guest')->count() + WalkInGuest::count();

        // ROOMS
        $roomCounts = Room::whereNull('deleted_at')
            ->selectRaw('status, COUNT(*) as count')
            ->groupBy('status')
            ->pluck('count', 'status');

        $occupied    = $roomCounts['occupied']    ?? 0;
        $available   = $roomCounts['available']   ?? 0;
        $maintenance = $roomCounts['maintenance'] ?? 0;
        $ongoing     = $roomCounts['ongoing']     ?? 0;
        $preparing   = $roomCounts['preparing']   ?? 0;

        $totalActiveRooms = $occupied + $available + $ongoing + $preparing;
        $currentOccupancyRate = $totalActiveRooms > 0
            ? round(($occupied / $totalActiveRooms) * 100, 2)
            : 0;

        // BOOKINGS - using booked_rooms status
        $activeBookings = $isStaff
            ? $this->activeBookingsQuery()->count()
            : Booking::whereNull('deleted_at')->count();

        // REVENUE & EXPENSES
        if ($isStaff) {
            $staffData     = $this->staffTotals();
            $totalRevenue  = $staffData['revenue'];
            $totalExpenses = $staffData['expenses'];
        } else {
            $paid = BookingPayment::where('payment_status', 'paid')
                ->whereYear('payment_date', $currentYear)
                ->sum('amount');

            $refunded = BookingPayment::where('payment_status', 'refunded')
                ->whereYear('payment_date', $currentYear)
                ->sum('amount');

            $totalRevenue = $paid - $refunded;

            $totalExpenses = CashTransaction::where('type', 'pay_out')
                ->whereYear('created_at', $currentYear)
                ->sum('amount');
        }

        // WEEK
        $startOfThisWeek = Carbon::now()->startOfWeek();
        $endOfThisWeek   = Carbon::now()->endOfWeek();
        $startOfLastWeek = Carbon::now()->subWeek()->startOfWeek();
        $endOfLastWeek   = Carbon::now()->subWeek()->endOfWeek();

        $thisWeekPaid = BookingPayment::where('payment_status', 'paid')
            ->whereBetween('payment_date', [$startOfThisWeek, $endOfThisWeek])
            ->sum('amount');

        $thisWeekRefunded = BookingPayment::where('payment_status', 'refunded')
            ->whereBetween('payment_date', [$startOfThisWeek, $endOfThisWeek])
            ->sum('amount');

        $thisWeekRevenue = $thisWeekPaid - $thisWeekRefunded;

        $lastWeekPaid = BookingPayment::where('payment_status', 'paid')
            ->whereBetween('payment_date', [$startOfLastWeek, $endOfLastWeek])
            ->sum('amount');

        $lastWeekRefunded = BookingPayment::where('payment_status', 'refunded')
            ->whereBetween('payment_date', [$startOfLastWeek, $endOfLastWeek])
            ->sum('amount');

        $lastWeekRevenue = $lastWeekPaid - $lastWeekRefunded;

        // Admin: idagdag ang Restaurant income (wala ito sa BookingPayment)
        if (!$isStaff) {
            $totalRevenue += $this->restaurantIncome();
        }

        $revenueChange = $lastWeekRevenue > 0
            ? min(
                (($thisWeekRevenue - $lastWeekRevenue) / $lastWeekRevenue) * 100,
                100
            )
            : ($thisWeekRevenue > 0 ? 100 : 0);

        $thisWeekExpenses = CashTransaction::where('type', 'pay_out')->whereBetween('created_at', [$startOfThisWeek, $endOfThisWeek])->sum('amount');
        $lastWeekExpenses = CashTransaction::where('type', 'pay_out')->whereBetween('created_at', [$startOfLastWeek, $endOfLastWeek])->sum('amount');

        $expensesChange = $lastWeekExpenses > 0 ? min((($thisWeekExpenses - $lastWeekExpenses) / $lastWeekExpenses) * 100, 100) : ($thisWeekExpenses > 0 ? 100 : 0);

        $totalProfit    = $totalRevenue - $totalExpenses;
        $thisWeekProfit = $thisWeekRevenue - $thisWeekExpenses;
        $lastWeekProfit = $lastWeekRevenue - $lastWeekExpenses;

        $profitChange = $lastWeekProfit != 0
            ? min(
                (($thisWeekProfit - $lastWeekProfit) / abs($lastWeekProfit)) * 100,
                100
            )
            : ($thisWeekProfit > 0 ? 100 : 0);

        // RECENT BOOKINGS
        $recentBookings = Booking::with([
            'user',
            'walkInGuest',
            'bookedRooms.room',
            'latestPayment',
        ])
            ->latest()
            ->limit(5)
            ->get();

        $recentBookings->each(function ($booking) {
            $booking->booking_status =
                $booking->bookedRooms->first()?->status ?? 'pending';
        });

        // OCCUPANCY TREND - accurate per-day computation
        $occByDate = $this->occupancyByDate(
            Carbon::today()->startOfYear(),
            Carbon::today()->endOfYear()
        );
        $getOccupancyForDate = fn($dateString) => $occByDate[$dateString] ?? 0;

        // LAST 7 DAYS
        $trend = [];
        for ($i = 6; $i >= 0; $i--) {
            $date    = Carbon::today()->subDays($i);
            $trend[] = [
                'day'       => $date->format('M d, Y'),
                'occupancy' => $getOccupancyForDate($date->toDateString()),
                'fullDate'  => $date->toDateString(),
            ];
        }

        // LAST 30 DAYS
        $thirtyDayTrend = [];
        for ($i = 29; $i >= 0; $i--) {
            $date             = Carbon::today()->subDays($i);
            $thirtyDayTrend[] = [
                'day'       => $date->format('M d, Y'),
                'occupancy' => $getOccupancyForDate($date->toDateString()),
                'fullDate'  => $date->toDateString(),
            ];
        }

        // THIS MONTH
        $thisMonthTrend = [];
        $currentDate    = Carbon::today()->startOfMonth()->copy();
        $endOfMonth     = Carbon::today()->endOfMonth();
        while ($currentDate->lte($endOfMonth)) {
            $thisMonthTrend[] = [
                'day'       => $currentDate->format('M d, Y'),
                'occupancy' => $getOccupancyForDate($currentDate->toDateString()),
                'fullDate'  => $currentDate->toDateString(),
            ];
            $currentDate->addDay();
        }

        // THIS YEAR
        $thisYearTrend = [];
        for ($month = 1; $month <= 12; $month++) {
            $monthStart = Carbon::create($currentYear, $month, 1)->startOfMonth();
            $monthEnd   = Carbon::create($currentYear, $month, 1)->endOfMonth();

            if ($monthStart->gt(Carbon::today())) {
                $thisYearTrend[] = [
                    'day'       => $monthStart->format('M Y'),
                    'occupancy' => 0,
                    'fullDate'  => $monthStart->toDateString(),
                ];
                continue;
            }

            $totalOcc  = 0;
            $daysCount = 0;
            $iter      = $monthStart->copy();
            while ($iter->lte($monthEnd) && $iter->lte(Carbon::today())) {
                $totalOcc += $getOccupancyForDate($iter->toDateString());
                $daysCount++;
                $iter->addDay();
            }

            $thisYearTrend[] = [
                'day'       => $monthStart->format('M Y'),
                'occupancy' => $daysCount > 0 ? round($totalOcc / $daysCount, 2) : 0,
                'fullDate'  => $monthStart->toDateString(),
            ];
        }

        // FINANCIAL TREND — bulk queries
        $thirtyDaysAgo = Carbon::today()->subDays(29)->startOfDay();

        $dailyPaidRaw = BookingPayment::where('payment_status', 'paid')
            ->where('payment_date', '>=', $thirtyDaysAgo)
            ->selectRaw('DATE(payment_date) as date, SUM(amount) as total')
            ->groupBy('date')
            ->pluck('total', 'date');

        $dailyRefundRaw = BookingPayment::where('payment_status', 'refunded')
            ->where('payment_date', '>=', $thirtyDaysAgo)
            ->selectRaw('DATE(payment_date) as date, SUM(amount) as total')
            ->groupBy('date')
            ->pluck('total', 'date');

        $dailyExpensesRaw = CashTransaction::where('type', 'pay_out')
            ->where('created_at', '>=', $thirtyDaysAgo)
            ->selectRaw('DATE(created_at) as date, SUM(amount) as total')
            ->groupBy('date')
            ->pluck('total', 'date');

        $dailyRestaurantRaw = $isStaff ? collect() : $this->restaurantDaily($thirtyDaysAgo);

        $financialTrend = [];
        for ($i = 29; $i >= 0; $i--) {
            $date    = Carbon::today()->subDays($i);
            $dateStr = $date->toDateString();
            $rev = ($dailyPaidRaw[$dateStr] ?? 0)
                - ($dailyRefundRaw[$dateStr] ?? 0)
                + (float) ($dailyRestaurantRaw[$dateStr] ?? 0);
            $exp = $dailyExpensesRaw[$dateStr] ?? 0;
            $financialTrend[] = [
                'name'     => $date->format('M d'),
                'date'     => $dateStr,
                'revenue'  => $rev,
                'expenses' => $exp,
                'profit'   => $rev - $exp,
            ];
        }

        // YEARLY TREND
        $yearlyPaidRaw = BookingPayment::where('payment_status', 'paid')
            ->whereYear('payment_date', $currentYear)
            ->selectRaw('MONTH(payment_date) as month, SUM(amount) as total')
            ->groupBy('month')
            ->pluck('total', 'month');

        $yearlyRefundRaw = BookingPayment::where('payment_status', 'refunded')
            ->whereYear('payment_date', $currentYear)
            ->selectRaw('MONTH(payment_date) as month, SUM(amount) as total')
            ->groupBy('month')
            ->pluck('total', 'month');

        $yearlyExpensesRaw = CashTransaction::where('type', 'pay_out')
            ->whereYear('created_at', $currentYear)
            ->selectRaw('MONTH(created_at) as month, SUM(amount) as total')
            ->groupBy('month')->pluck('total', 'month');

        $yearlyRestaurantRaw = $isStaff ? collect() : $this->restaurantMonthly($currentYear);

        $yearlyTrend = [];
        for ($m = 1; $m <= 12; $m++) {
            $rev = ($yearlyPaidRaw[$m] ?? 0)
                - ($yearlyRefundRaw[$m] ?? 0)
                + (float) ($yearlyRestaurantRaw[$m] ?? 0);
            $exp = $yearlyExpensesRaw[$m] ?? 0;
            $yearlyTrend[] = [
                'name'     => Carbon::create()->month($m)->format('M'),
                'date'     => Carbon::create($currentYear, $m, 1)->toDateString(),
                'revenue'  => $rev,
                'expenses' => $exp,
                'profit'   => $rev - $exp,
            ];
        }

        // LAST YEAR TREND
        $lastYearPaidRaw = BookingPayment::where('payment_status', 'paid')
            ->whereYear('payment_date', $lastYear)
            ->selectRaw('MONTH(payment_date) as month, SUM(amount) as total')
            ->groupBy('month')
            ->pluck('total', 'month');

        $lastYearRefundRaw = BookingPayment::where('payment_status', 'refunded')
            ->whereYear('payment_date', $lastYear)
            ->selectRaw('MONTH(payment_date) as month, SUM(amount) as total')
            ->groupBy('month')
            ->pluck('total', 'month');

        $lastYearExpensesRaw = CashTransaction::where('type', 'pay_out')
            ->whereYear('created_at', $lastYear)
            ->selectRaw('MONTH(created_at) as month, SUM(amount) as total')
            ->groupBy('month')->pluck('total', 'month');

        $lastYearRestaurantRaw = $isStaff ? collect() : $this->restaurantMonthly($lastYear);

        $lastYearTrend = [];
        for ($m = 1; $m <= 12; $m++) {
            $rev = ($lastYearPaidRaw[$m] ?? 0)
                - ($lastYearRefundRaw[$m] ?? 0)
                + (float) ($lastYearRestaurantRaw[$m] ?? 0);
            $exp = $lastYearExpensesRaw[$m] ?? 0;
            $lastYearTrend[] = [
                'name'     => Carbon::create()->month($m)->format('M'),
                'date'     => Carbon::create($lastYear, $m, 1)->toDateString(),
                'revenue'  => $rev,
                'expenses' => $exp,
                'profit'   => $rev - $exp,
                'year'     => $lastYear,
            ];
        }

        // METRICS
        $peakOccupancy    = collect($thirtyDayTrend)->max('occupancy') ?? 0;
        $averageOccupancy = collect($thirtyDayTrend)->avg('occupancy') ?? 0;

        $occupancyStatus = 'normal';
        $occupancyAlert  = null;
        if ($currentOccupancyRate >= 90) {
            $occupancyStatus = 'critical';
            $occupancyAlert  = 'High occupancy! Only ' . ($totalActiveRooms - $occupied) . ' rooms left.';
        } elseif ($currentOccupancyRate >= 75) {
            $occupancyStatus = 'high';
            $occupancyAlert  = 'Occupancy is above 75%. Consider additional staff scheduling.';
        } elseif ($currentOccupancyRate <= 20 && $currentOccupancyRate > 0) {
            $occupancyStatus = 'low';
            $occupancyAlert  = 'Low occupancy. Consider running promotions or discounts.';
        } elseif ($currentOccupancyRate == 0) {
            $occupancyStatus = 'empty';
            $occupancyAlert  = 'No rooms currently occupied.';
        }

        return response()->json([
            'stats' => [
                'guests'          => $totalGuests,
                'rooms'           => $totalActiveRooms,
                'bookings'        => $activeBookings,
                'revenue'         => $totalRevenue,
                'expenses'        => $totalExpenses,
                'profit'          => $totalProfit,
                'revenue_change'  => round($revenueChange, 1),
                'expenses_change' => round($expensesChange, 1),
                'profit_change'   => round($profitChange, 1),
                'cash_on_drawer'  => ($isStaff && !$this->currentShift())
                    ? 0
                    : $this->cashOnDrawer(),
            ],
            'recentBookings'   => $recentBookings,
            'occupancy'        => $currentOccupancyRate,
            'occupancyMetrics' => [
                'current' => $currentOccupancyRate,
                'peak'    => $peakOccupancy,
                'average' => round($averageOccupancy, 2),
                'status'  => $occupancyStatus,
                'alert'   => $occupancyAlert,
            ],
            'roomStatus' => [
                ['name' => 'Available',   'value' => $available,   'color' => '#2e7d64'],
                ['name' => 'Occupied',    'value' => $occupied,    'color' => '#3b82f6'],
                ['name' => 'Maintenance', 'value' => $maintenance, 'color' => '#ef4444'],
                ['name' => 'Preparing',   'value' => $preparing,   'color' => '#8b5cf6'],
                ['name' => 'Ongoing',     'value' => $ongoing,     'color' => '#f59e0b'],
            ],
            'trend'          => $trend,
            'thirtyDayTrend' => $thirtyDayTrend,
            'thisMonthTrend' => $thisMonthTrend,
            'thisYearTrend'  => $thisYearTrend,
            'financialTrend' => $financialTrend,
            'yearlyTrend'    => $yearlyTrend,
            'lastYearTrend'  => $lastYearTrend,
        ])->header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    }

    /**
     * Restaurant income na idadagdag sa admin revenue (ngayong taon).
     * Lahat ng paid (cash + online), net of change. Hindi hinihintay ang remit,
     * kapareho ng rule ng Inn.
     */
    private function restaurantIncome(): float
    {
        $year = Carbon::now()->year;

        // Lahat ng paid (cash + online), net of change. Hindi na hinihintay ang remit.
        return round((float) DB::table('order_payments')
            ->where('payment_status', 'paid')
            ->whereYear('payment_date', $year)
            ->sum(DB::raw('amount - COALESCE(change_amount, 0)')), 2);
    }

    /**
     * Restaurant income per day (Y-m-d => total), net of change.
     * Bulk grouped query, so no N+1.
     */
    private function restaurantDaily(Carbon $from, ?Carbon $to = null)
    {
        return DB::table('order_payments')
            ->where('payment_status', 'paid')
            ->where('payment_date', '>=', $from)
            ->when($to, fn($q) => $q->where('payment_date', '<=', $to))
            ->selectRaw('DATE(payment_date) as date, SUM(amount - COALESCE(change_amount, 0)) as total')
            ->groupBy('date')
            ->pluck('total', 'date');
    }

    /**
     * Restaurant income per month of a year (1-12 => total), net of change.
     */
    private function restaurantMonthly(int $year)
    {
        return DB::table('order_payments')
            ->where('payment_status', 'paid')
            ->whereYear('payment_date', $year)
            ->selectRaw('MONTH(payment_date) as month, SUM(amount - COALESCE(change_amount, 0)) as total')
            ->groupBy('month')
            ->pluck('total', 'month');
    }

    /**
     * Restaurant income between two dates, net of change.
     */
    private function restaurantBetween(Carbon $from, Carbon $to): float
    {
        return round((float) DB::table('order_payments')
            ->where('payment_status', 'paid')
            ->whereBetween('payment_date', [$from, $to])
            ->sum(DB::raw('amount - COALESCE(change_amount, 0)')), 2);
    }

    /**
     * Remittance totals for the admin dashboard, split by department.
     * pending  = naka-remit na ng staff, hindi pa natatanggap ng admin
     * received = actual na natanggap ng admin (received + discrepancy)
     */
    private function remittanceStats(): array
    {
        $rows = Remittance::query()
            ->join('shifts', 'shifts.id', '=', 'remittances.shift_id')
            ->selectRaw(
                'shifts.department as department,
                 remittances.status as status,
                 COUNT(*) as count,
                 COALESCE(SUM(remittances.remit_amount), 0) as remitted,
                 COALESCE(SUM(remittances.received_amount), 0) as received'
            )
            ->groupBy('shifts.department', 'remittances.status')
            ->get();

        $build = function ($set) {
            $pending = $set->firstWhere('status', 'pending');

            return [
                'pending_count'   => (int) ($pending->count ?? 0),
                'pending_amount'  => (float) ($pending->remitted ?? 0),
                'received_amount' => round((float) $set->whereIn('status', ['received', 'discrepancy'])->sum('received'), 2),
                'discrepancy_count' => (int) ($set->firstWhere('status', 'discrepancy')->count ?? 0),
            ];
        };

        return [
            'all'        => $build($rows),
            'inn'        => $build($rows->where('department', 'inn')),
            'restaurant' => $build($rows->where('department', 'restaurant')),
        ];
    }

    /**
     * Recent Activity feed: booking history + shifts + payments + incidents
     * + remittances + cash in/out, pinakabago muna.
     */
    private function recentActivityFeed($bookingActivity)
    {
        $limit = 15;

        $fullName = fn($u) => $u ? trim($u->first_name . ' ' . $u->last_name) : null;
        $peso     = fn($n) => '₱' . number_format((float) $n, 2);

        $item = fn($key, $type, $title, $note, $guest, $rooms, $staff, $at) => [
            'id'         => $key,
            'key'        => $key,
            'type'       => $type,
            'title'      => $title,
            'booking_id' => null,
            'reference'  => null,
            'old_status' => null,
            'new_status' => $type,
            'note'       => $note,
            'guest'      => $guest,
            'rooms'      => $rooms,
            'staff'      => $staff,
            'changed_at' => $at,
        ];

        $statusTitles = [
            'pending'     => 'New booking',
            'confirmed'   => 'Booking confirmed',
            'checked_in'  => 'Guest checked in',
            'checked_out' => 'Guest checked out',
            'cancelled'   => 'Booking cancelled',
            'refunded'    => 'Booking refunded',
        ];

        // 1) Booking history (existing)
        $feed = collect($bookingActivity)->map(function ($a) use ($statusTitles) {
            $a['key']   = 'booking-' . $a['id'];
            $a['type']  = 'booking';
            $a['title'] = $statusTitles[$a['new_status']]
                ?? ucfirst(str_replace('_', ' ', $a['new_status']));

            return $a;
        });

        // 2) Shift opened
        $opened = Shift::with('openedBy:id,first_name,last_name')
            ->whereNotNull('opened_at')
            ->latest('opened_at')
            ->limit($limit)
            ->get()
            ->map(fn($s) => $item(
                "shift-open-{$s->id}",
                'shift_opened',
                'Shift opened',
                ($s->department === 'restaurant' ? 'Restaurant' : 'Inn')
                    . ' · Starting cash ' . $peso($s->starting_cash),
                $s->shift_number,
                null,
                $fullName($s->openedBy),
                $s->opened_at
            ));

        // 3) Shift closed
        $closed = Shift::with('openedBy:id,first_name,last_name')
            ->whereNotNull('closed_at')
            ->latest('closed_at')
            ->limit($limit)
            ->get()
            ->map(function ($s) use ($item, $fullName, $peso) {
                $diff = round((float) $s->closed_cash - (float) $s->expected_cash, 2);

                $note = ($s->department === 'restaurant' ? 'Restaurant' : 'Inn')
                    . ' · Closed with ' . $peso($s->closed_cash)
                    . ($diff != 0
                        ? ' (' . ($diff > 0 ? 'over ' : 'short ') . $peso(abs($diff)) . ')'
                        : ' (balanced)');

                return $item(
                    "shift-close-{$s->id}",
                    'shift_closed',
                    'Shift closed',
                    $note,
                    $s->shift_number,
                    null,
                    $fullName($s->openedBy),
                    $s->closed_at
                );
            });

        // 4) Payments + refunds
        $payments = BookingPayment::with([
            'booking:id,booking_reference,user_id,walk_in_guest_id',
            'booking.user:id,first_name,last_name',
            'booking.walkInGuest:id,first_name,last_name',
        ])
            ->whereIn('payment_status', ['paid', 'refunded'])
            ->whereNotNull('payment_date')
            ->latest('payment_date')
            ->limit($limit)
            ->get();

        $receivers = User::whereIn('id', $payments->pluck('received_by')->filter()->unique())
            ->get(['id', 'first_name', 'last_name'])
            ->keyBy('id');

        $paymentItems = $payments->map(function ($p) use ($item, $fullName, $peso, $receivers) {
            $booking = $p->booking;
            $guest   = $fullName($booking?->walkInGuest) ?: $fullName($booking?->user);
            $refund  = $p->payment_status === 'refunded';

            return $item(
                "payment-{$p->id}-{$p->payment_status}",
                $refund ? 'payment_refunded' : 'payment_received',
                $refund ? 'Payment refunded' : 'Payment received',
                $peso($p->amount) . ' via ' . strtoupper((string) $p->payment_method)
                    . ($booking?->booking_reference ? ' · ' . $booking->booking_reference : ''),
                $guest ?: null,
                null,
                $fullName($receivers[$p->received_by] ?? null),
                $p->payment_date
            );
        });

        // 5) Housekeeper / incident reports
        $incidents = RoomIncident::with([
            'room:id,room_number',
            'cleaner:id,first_name,last_name',
        ])
            ->latest('reported_at')
            ->limit($limit)
            ->get();

        $incidentItems = $incidents->map(function ($i) use ($item, $fullName) {
            $title = match ($i->report_type) {
                'damaged' => 'Damage reported',
                'lost'    => 'Lost item reported',
                'found'   => 'Item found',
                default   => 'Incident reported',
            };

            return $item(
                "incident-{$i->id}",
                'incident_' . $i->report_type,
                $title,
                \Illuminate\Support\Str::limit((string) $i->note, 60),
                null,
                $i->room?->room_number ? 'Room ' . $i->room->room_number : null,
                $fullName($i->cleaner),
                $i->reported_at ?? $i->created_at
            );
        });

        // 5b) Damage fee na-settle
        $settledItems = RoomIncident::with('room:id,room_number')
            ->whereNotNull('settled_at')
            ->latest('settled_at')
            ->limit($limit)
            ->get()
            ->map(fn($i) => $item(
                "incident-settled-{$i->id}",
                'damage_fee_paid',
                'Damage fee paid',
                $peso($i->damage_cost) . ' via ' . strtoupper((string) ($i->settled_via ?? 'cash')),
                null,
                $i->room?->room_number ? 'Room ' . $i->room->room_number : null,
                null,
                $i->settled_at
            ));

        // 6) Remittances
        $remittances = Remittance::with(['staff:id,first_name,last_name', 'shift:id,department'])
            ->latest('created_at')
            ->limit($limit)
            ->get()
            ->map(fn($r) => $item(
                "remit-{$r->id}",
                'remittance',
                'Cash remitted',
                ($r->shift?->department === 'restaurant' ? 'Restaurant' : 'Inn')
                    . ' · ' . $peso($r->remit_amount) . ' · ' . ucfirst((string) $r->status),
                null,
                null,
                $fullName($r->staff),
                $r->created_at
            ));

        // 7) Cash in / out
        $cashTx = CashTransaction::with([
            'category:id,name',
            'user:id,first_name,last_name',
        ])
            ->latest('created_at')
            ->limit($limit)
            ->get()
            ->map(fn($c) => $item(
                "cash-{$c->id}",
                $c->type,
                $c->type === 'pay_in' ? 'Cash in' : 'Cash out',
                $peso($c->amount) . ($c->category?->name ? ' · ' . $c->category->name : ''),
                null,
                null,
                $fullName($c->user),
                $c->created_at
            ));

        return $feed
            ->concat($opened)
            ->concat($closed)
            ->concat($paymentItems)
            ->concat($incidentItems)
            ->concat($settledItems)
            ->concat($remittances)
            ->concat($cashTx)
            ->filter(fn($i) => !empty($i['changed_at']))
            ->sortByDesc(fn($i) => Carbon::parse($i['changed_at'])->timestamp)
            ->take($limit)
            ->values();
    }

    /**
     * Active bookings = may kahit isang booked room na hindi pa tapos
     * (checked_out / cancelled / refunded).
     */
    private function activeBookingsQuery()
    {
        return Booking::whereNull('deleted_at')
            ->whereHas('bookedRooms', function ($q) {
                $q->whereNotIn('status', ['checked_out', 'cancelled', 'refunded']);
            });
    }

    /**
     * Unique guests ng active bookings (registered + walk-in).
     * NOTE: palitan ang 'user_id' / 'walk_in_guest_id' kung iba ang
     * column names sa bookings table mo.
     */
    private function activeGuestCount(): int
    {
        $registered = $this->activeBookingsQuery()
            ->whereNotNull('user_id')
            ->distinct()
            ->count('user_id');

        $walkIn = $this->activeBookingsQuery()
            ->whereNotNull('walk_in_guest_id')
            ->distinct()
            ->count('walk_in_guest_id');

        return $registered + $walkIn;
    }

    /**
     * The currently open (shared) shift, or null.
     */
    private function currentShift(): ?Shift
    {
        return Shift::where('department', 'inn')
            ->whereNull('closed_at')
            ->latest('opened_at')
            ->first();
    }

    /**
     * Staff totals for the open (shared) shift:
     * - rows of the current shift (shift_id)
     * - fallback: rows with no shift_id but dated after the shift opened
     * - if the shift was remitted, only rows AFTER the remittance
     * Revenue = paid - refunded, Expenses = pay_out.
     */
    private function staffTotals(): array
    {
        $shift      = $this->currentShift();
        $shiftScope = 'current';

        // No open shift: use the last closed inn shift instead of zeros
        if (!$shift) {
            $shift = Shift::where('department', 'inn')
                ->whereNotNull('closed_at')
                ->latest('closed_at')
                ->first();
            $shiftScope = $shift ? 'last_closed' : 'none';
        }

        if (!$shift) {
            return [
                'revenue' => 0.0,
                'expenses' => 0.0,
                'scope' => 'none',
                'shift_number' => null,
            ];
        }

        // No remittance cutoff: remitting moves cash, it does not undo revenue.
        // (cashOnDrawer() already handles remittance.)
        $scope = function ($query, string $dateCol) use ($shift) {
            return $query->where(function ($q) use ($shift, $dateCol) {
                $q->where('shift_id', $shift->id)
                    ->orWhere(function ($q2) use ($shift, $dateCol) {
                        $q2->whereNull('shift_id')
                            ->where($dateCol, '>=', $shift->opened_at)
                            ->when(
                                $shift->closed_at,
                                fn($q3) => $q3->where($dateCol, '<=', $shift->closed_at)
                            );
                    });
            });
        };

        $paid = $scope(
            BookingPayment::where('payment_status', 'paid'),
            'payment_date'
        )->sum('amount');

        $refunded = $scope(
            BookingPayment::where('payment_status', 'refunded'),
            'payment_date'
        )->sum('amount');

        $expenses = $scope(
            CashTransaction::where('type', 'pay_out'),
            'created_at'
        )->sum('amount');

        return [
            'revenue'      => (float) ($paid - $refunded),
            'expenses'     => (float) $expenses,
            'scope'        => $shiftScope,
            'shift_number' => $shift->shift_number,
        ];
    }

    /**
     * Cash currently in the (shared) drawer.
     * - Open shift: remitted ? float_kept : starting_cash, plus live cash movements
     *   (only those AFTER the remittance if there is one)
     * - No open shift: what the next shift will start with
     */
    private function cashOnDrawer(): float
    {
        $shift = $this->currentShift();

        // No open shift: float kept (or closed cash) of the last closed shift
        if (!$shift) {
            $last = Shift::whereNotNull('closed_at')
                ->latest('closed_at')
                ->first();

            if (!$last) {
                return 0.0;
            }

            return (float) $last->closed_cash;
        }

        $remittance = Remittance::where('shift_id', $shift->id)->latest('id')->first();

        $base  = $remittance
            ? (float) $remittance->float_kept
            : (float) $shift->starting_cash;
        $since = $remittance?->created_at;

        $cashTx = fn(string $type) => CashTransaction::where('shift_id', $shift->id)
            ->where('type', $type)
            ->when($since, fn($q) => $q->where('created_at', '>', $since))
            ->sum('amount');

        $cashPay = fn(string $status) => BookingPayment::where('shift_id', $shift->id)
            ->where('payment_method', 'cash')
            ->where('payment_status', $status)
            ->when($since, fn($q) => $q->where('payment_date', '>', $since))
            ->sum('amount');

        return round(
            $base
                + $cashPay('paid')
                + $cashTx('pay_in')
                - $cashTx('pay_out')
                - $cashPay('refunded'),
            2
        );
    }

    /**
     * Occupancy % per day (Y-m-d => percent), based on planned stay dates.
     */
    private function occupancyByDate(Carbon $from, Carbon $to): array
    {
        $from  = $from->copy()->startOfDay();
        $to    = $to->copy()->startOfDay();
        $today = Carbon::today();

        // Count only rooms that existed on each day
        $allRooms = Room::withTrashed()
            ->get(['id', 'status', 'created_at', 'deleted_at']);

        $roomsOnDate = function (string $dateKey) use ($allRooms) {
            $day = Carbon::parse($dateKey)->endOfDay();

            return $allRooms->filter(function ($room) use ($day) {
                if ($room->created_at && $room->created_at->gt($day)) {
                    return false; // wala pa ang room noon
                }
                if ($room->deleted_at && $room->deleted_at->lte($day)) {
                    return false; // tinanggal na
                }
                return $room->status !== 'maintenance';
            })->count();
        };

        $rows = \App\Models\BookedRoom::whereNull('archived_at')
            ->whereNull('deleted_at')
            ->whereIn('status', ['checked_in', 'checked_out'])
            ->whereDate('check_in_date', '<=', $to->toDateString())
            ->get(['room_id', 'status', 'stay_type', 'check_in_date', 'check_out_date']);

        $occupied = [];

        foreach ($rows as $br) {
            $start = Carbon::parse($br->check_in_date)->startOfDay();

            if ($br->stay_type === 'short_stay') {
                $end = $start->copy()->addDay();
            } elseif ($br->status === 'checked_out') {
                $end = Carbon::parse($br->check_out_date)->startOfDay();
            } else {
                $planned = Carbon::parse($br->check_out_date)->startOfDay();
                $end = $planned->gt($today) ? $planned : $today->copy()->addDay();
            }

            if ($end->lte($start)) {
                $end = $start->copy()->addDay();
            }

            $cursor = $start->copy();
            if ($cursor->lt($from)) $cursor = $from->copy();
            $last = $end->copy()->subDay();
            if ($last->gt($to)) $last = $to->copy();

            while ($cursor->lte($last)) {
                $occupied[$cursor->toDateString()][$br->room_id] = true;
                $cursor->addDay();
            }
        }

        $result = [];
        for ($d = $from->copy(); $d->lte($to); $d->addDay()) {
            $key   = $d->toDateString();
            $count = isset($occupied[$key]) ? count($occupied[$key]) : 0;
            $totalRooms = $roomsOnDate($key);
            $result[$key] = $totalRooms > 0
                ? round(min(($count / $totalRooms) * 100, 100), 2)
                : 0;
        }

        return $result;
    }
}
