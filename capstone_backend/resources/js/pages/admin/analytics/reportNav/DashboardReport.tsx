import { useEffect, useMemo, useState } from "react";
import {
    AlertTriangle,
    Banknote,
    BedDouble,
    Calendar,
    ChevronLeft,
    ChevronRight,
    CreditCard,
    Hotel,
    Percent,
    Receipt,
    UserCheck,
    Users,
    UserX,
} from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import {
    DEFAULT_SETTINGS,
    paginateRows,
    currency,
    currencyPlain,
    currencyCompact,
    dateFmt,
    fetchJson,
    DocumentSheet,
    DocumentTable,
    type ReportProps,
    type DashboardStats,
    type FinancialTrendPoint,
    type DashboardIndexResponse,
    type DocColumn,
} from "../Reports";

// ─── SHARED STYLE CONSTANTS (Same as CashManagement / Maintenance) ──────────────
const thCls =
    "whitespace-nowrap px-2 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500";
const tdCls = "px-2 py-2.5";

const TONE_CLS = {
    emerald: "bg-emerald-100 text-emerald-700",
    blue: "bg-blue-100 text-blue-700",
    amber: "bg-amber-100 text-amber-700",
    slate: "bg-slate-100 text-slate-700",
    red: "bg-red-100 text-red-700",
    orange: "bg-orange-100 text-orange-700",
    indigo: "bg-indigo-100 text-indigo-700",
} as const;

// ─── SMALL UI PIECES ────────────────────────────────────────────────────────────
function StatCard({
    icon,
    tone,
    label,
    value,
    sub,
    className = "",
}: {
    icon: React.ReactNode;
    tone: keyof typeof TONE_CLS;
    label: string;
    value: string | number;
    sub: string;
    className?: string;
}) {
    return (
        <div
            className={`flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}
        >
            <div
                className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${TONE_CLS[tone]}`}
            >
                {icon}
            </div>
            <div className="min-w-0">
                <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    {label}
                </p>
                <p className="truncate text-lg font-bold tabular-nums text-slate-900">
                    {value}
                </p>
                <p className="truncate text-[11px] text-slate-500">{sub}</p>
            </div>
        </div>
    );
}

// ─── MAIN COMPONENT ─────────────────────────────────────────────────────────────
export default function DashboardReport({
    start,
    end,
    searchQuery,
    isPrintPreview,
    includeGuestNames,
    settings = DEFAULT_SETTINGS,
    currentPreviewPage = 1,
    onPagesCountChange,
}: ReportProps) {
    const orientation = settings.orientation;
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState<DashboardStats | null>(null);
    const [trend, setTrend] = useState<FinancialTrendPoint[]>([]);
    const [recentBookings, setRecentBookings] = useState<any[]>([]);
    const [occupancy, setOccupancy] = useState(0);
    const [quickStats, setQuickStats] = useState<{
        check_ins_today: number;
        check_outs_today: number;
        pending_bookings: number;
        rooms_available: number;
    } | null>(null);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        const params = start && end ? `?start_date=${start}&end_date=${end}` : "";
        fetchJson<DashboardIndexResponse>(`/reports/dashboard${params}`)
            .then((data) => {
                if (cancelled) return;
                setStats(data.stats);
                setTrend(data.financialTrend || []);
                setRecentBookings(data.recentBookings || []);
                setOccupancy(data.occupancy || 0);
                setQuickStats((data as any).quickStats ?? null);
            })
            .catch((err) => console.error("Dashboard API error:", err))
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, [start, end]);

    // ─── DERIVED VALUES ──────────────────────────────────────────────────────────
    const initialLoading = loading && trend.length === 0;

    const filteredTrend = useMemo(() => {
        if (!searchQuery) return trend;
        const q = searchQuery.toLowerCase();
        return trend.filter(
            (t) => t.name.toLowerCase().includes(q) || t.date.includes(q),
        );
    }, [trend, searchQuery]);

    const chunks = useMemo(
        () => paginateRows(filteredTrend, orientation, settings.ending),
        [filteredTrend, orientation, settings.ending],
    );
    const totalPages = Math.max(1, chunks.length);

    useEffect(() => {
        if (isPrintPreview && onPagesCountChange) {
            onPagesCountChange(totalPages);
        }
    }, [isPrintPreview, totalPages, onPagesCountChange]);

    const occupancyRate = Math.min(occupancy, 100);

    const trendRevenue = filteredTrend.reduce((s, r) => s + r.revenue, 0);
    const trendExpenses = filteredTrend.reduce((s, r) => s + r.expenses, 0);
    const totalRevenue = stats?.revenue ?? trendRevenue;
    const totalExpenses = stats?.expenses ?? trendExpenses;
    const totalProfit = totalRevenue - totalExpenses;

    const checkInsToday = quickStats?.check_ins_today ?? 0;
    const checkOutsToday = quickStats?.check_outs_today ?? 0;
    const pendingBookings = quickStats?.pending_bookings ?? 0;
    const roomsAvailable = quickStats?.rooms_available ?? 0;

    const dateRangeText =
        start && end ? `${dateFmt(start)} – ${dateFmt(end)}` : "All dates";
    const periodLower =
        dateRangeText.toLowerCase() === "all dates" ? "all dates" : dateRangeText;

    const summary =
        `As of ${periodLower}, ` +
        `the property has ${stats?.guests ?? 0} registered guest${(stats?.guests ?? 0) === 1 ? "" : "s"} and ` +
        `${stats?.rooms ?? 0} room${(stats?.rooms ?? 0) === 1 ? "" : "s"} with an occupancy rate of ` +
        `${occupancyRate.toFixed(1)}%. Total revenue is ₱${currencyPlain(totalRevenue)} against expenses of ` +
        `₱${currencyPlain(totalExpenses)}, resulting in a net profit of ₱${currencyPlain(totalProfit)}. ` +
        `Today there are ${checkInsToday} check-in${checkInsToday === 1 ? "" : "s"} and ` +
        `${checkOutsToday} check-out${checkOutsToday === 1 ? "" : "s"} recorded, ` +
        `${pendingBookings} pending booking${pendingBookings === 1 ? "" : "s"}, and ${roomsAvailable} room${roomsAvailable === 1 ? "" : "s"} available.`;

    // ─── PRINT COLUMNS ───────────────────────────────────────────────────────────
    const columns: DocColumn<FinancialTrendPoint>[] = [
        { key: "no", label: "No.", weight: 1, render: (_r, i) => i + 1 },
        { key: "date", label: "Period", weight: 4, render: (r) => r.name },
        {
            key: "revenue",
            label: "Revenue",
            weight: 3,
            align: "right",
            render: (r) => `₱${currencyPlain(r.revenue)}`,
        },
        {
            key: "expenses",
            label: "Expenses",
            weight: 3,
            align: "right",
            render: (r) => `₱${currencyPlain(r.expenses)}`,
        },
        {
            key: "profit",
            label: "Profit",
            weight: 3,
            align: "right",
            render: (r) => `₱${currencyPlain(r.profit)}`,
        },
    ];

    // ─── PRINT PREVIEW ───────────────────────────────────────────────────────────
    if (isPrintPreview) {
        if (initialLoading) return <Skeleton className="h-64 w-full" />;

        let startIdx = 0;
        return (
            <div className="space-y-4 print:space-y-0">
                {chunks.map((chunk, idx) => {
                    const isCurrent = idx + 1 === currentPreviewPage;
                    const isLast = idx === chunks.length - 1;
                    const chunkStart = startIdx;
                    startIdx += chunk.length;
                    return (
                        <div
                            key={idx}
                            className="preview-only-pages"
                            style={{ display: isCurrent ? "block" : "none" }}
                        >
                            <DocumentSheet
                                reportTitle="Dashboard Report"
                                periodText={dateRangeText}
                                generatedText={new Date().toLocaleString("en-PH")}
                                pageNumber={idx + 1}
                                totalPages={totalPages}
                                isLastPage={isLast}
                                summarySentence={summary}
                                containsPersonalInfo={includeGuestNames}
                                settings={settings}
                            >
                                <DocumentTable<FinancialTrendPoint>
                                    columns={columns}
                                    rows={chunk}
                                    startIndex={chunkStart}
                                    showTotal={isLast}
                                    totalLabel="Total Revenue"
                                    totalValue={totalRevenue}
                                    showEndOfReport={isLast}
                                    includeGuestNames={includeGuestNames}
                                />
                            </DocumentSheet>
                        </div>
                    );
                })}
            </div>
        );
    }

    // ─── SCREEN VIEW ─────────────────────────────────────────────────────────────
    return (
        <div className="w-full space-y-5 pt-2">
            {/* ─── TITLE BAR ───────────────────────────────────────────────── */}
            <div className="px-1">
                <h1 className="text-xl font-bold text-slate-900 mb-1">
                    Dashboard Report
                </h1>
                <p className="text-xs text-slate-500">
                    {dateRangeText} · Generated {new Date().toLocaleString("en-PH")}
                </p>
            </div>

            {/* ─── SUMMARY CARDS ───────────────────────────────────────────── */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {initialLoading
                    ? Array.from({ length: 4 }).map((_, i) => (
                          <Skeleton key={i} className="h-[90px] rounded-xl bg-slate-200" />
                      ))
                    : [
                          {
                              label: "Total Guests",
                              value: stats?.guests ?? 0,
                              sub: "Registered in system",
                              tone: "slate" as const,
                              icon: <Users className="size-5" />,
                          },
                          {
                              label: "Total Rooms",
                              value: stats?.rooms ?? 0,
                              sub: "Available inventory",
                              tone: "indigo" as const,
                              icon: <Hotel className="size-5" />,
                          },
                          {
                              label: "Occupancy Rate",
                              value: `${occupancyRate.toFixed(1)}%`,
                              sub: "Current utilization",
                              tone: "blue" as const,
                              icon: <Percent className="size-5" />,
                          },
                          {
                              label: "Total Revenue",
                              value: currencyCompact(stats?.revenue),
                              sub: "Collected so far",
                              tone: "emerald" as const,
                              icon: <Banknote className="size-5" />,
                          },
                      ].map((card, i) => (
                          <StatCard
                              key={card.label}
                              icon={card.icon}
                              tone={card.tone}
                              label={card.label}
                              value={card.value}
                              sub={card.sub}
                              className={i === 3 ? "col-span-2 lg:col-span-1" : ""}
                          />
                      ))}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
                {/* ─── QUICK STATS ─────────────────────────────────────────────── */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-900">
                        Quick Stats
                    </h3>
                    <div className="space-y-3">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                            <span className="text-xs text-slate-600">Check-ins Today</span>
                            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-blue-700">
                                {checkInsToday}
                            </span>
                        </div>
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                            <span className="text-xs text-slate-600">Check-outs Today</span>
                            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-amber-700">
                                {checkOutsToday}
                            </span>
                        </div>
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                            <span className="text-xs text-slate-600">Pending Bookings</span>
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-700">
                                {pendingBookings}
                            </span>
                        </div>
                        <div className="flex items-center justify-between">
                            <span className="text-xs text-slate-600">Rooms Available</span>
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-emerald-700">
                                {roomsAvailable}
                            </span>
                        </div>
                    </div>
                </div>

                {/* ─── REVENUE SUMMARY ─────────────────────────────────────────── */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-900">
                        Revenue Summary
                    </h3>
                    <div className="space-y-3">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                            <span className="text-xs text-slate-600">Total Revenue</span>
                            <span className="text-xs font-semibold tabular-nums text-emerald-600">
                                {currency(totalRevenue)}
                            </span>
                        </div>
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                            <span className="text-xs text-slate-600">Total Expenses</span>
                            <span className="text-xs font-semibold tabular-nums text-orange-600">
                                {currency(totalExpenses)}
                            </span>
                        </div>
                        <div className="flex items-center justify-between">
                            <span className="text-xs text-slate-600">Net Profit</span>
                            <span
                                className={`text-sm font-bold tabular-nums ${
                                    totalProfit >= 0 ? "text-blue-600" : "text-red-600"
                                }`}
                            >
                                {currency(totalProfit)}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {/* ─── RECENT ACTIVITY ─────────────────────────────────────────── */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <h3 className="mb-1 text-sm font-bold uppercase tracking-wide text-slate-900">
                    Recent Activity
                </h3>
                <p className="mb-3 text-xs text-slate-500">Latest updates and events</p>
                <div className="space-y-2">
                    {recentBookings.length === 0 ? (
                        <div className="py-6 text-center text-xs text-slate-400">
                            No recent activity
                        </div>
                    ) : (
                        recentBookings.slice(0, 4).map((booking: any, index: number) => {
                            const guest =
                                booking.walk_in_guest?.full_name ||
                                `${booking.user?.first_name || ""} ${booking.user?.last_name || ""}`.trim() ||
                                "Guest";
                            const room = booking.booked_rooms?.[0]?.room?.room_number || "N/A";
                            const status = booking.booking_status || "pending";
                            const time = new Date(booking.updated_at).toLocaleString("en-PH", {
                                hour: "numeric",
                                minute: "2-digit",
                                hour12: true,
                            });

                            let icon = <UserCheck className="size-4 text-blue-500" />;
                            let message = `${guest} checked in - Room ${room}`;

                            if (status === "checked_out") {
                                icon = <UserX className="size-4 text-slate-400" />;
                                message = `${guest} checked out - Room ${room}`;
                            } else if (status === "pending") {
                                icon = <Calendar className="size-4 text-amber-500" />;
                                message = `New booking - ${guest} (Room ${room})`;
                            } else if (status === "confirmed") {
                                icon = <CreditCard className="size-4 text-emerald-500" />;
                                message = `Payment received - Booking #${booking.booking_reference}`;
                            } else if (status === "cancelled") {
                                icon = <AlertTriangle className="size-4 text-red-500" />;
                                message = `Booking cancelled - ${guest} (Room ${room})`;
                            }

                            return (
                                <div
                                    key={index}
                                    className="flex items-center gap-3 rounded-lg p-2 text-xs hover:bg-slate-50"
                                >
                                    {icon}
                                    <span className="text-slate-700">{message}</span>
                                    <span className="ml-auto text-[10px] text-slate-400">
                                        {time}
                                    </span>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
        </div>
    );
}