import { useEffect, useMemo, useState } from "react";
import {
    Banknote,
    Calendar,
    ChevronLeft,
    ChevronRight,
    Download,
    Search,
    Ticket,
    Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
    DEFAULT_SETTINGS,
    paginateRows,
    currency,
    currencyPlain,
    dateFmt,
    timeFmt,
    guestName,
    sentenceCase,
    fetchJson,
    DocumentSheet,
    DocumentTable,
    type ReportProps,
    type BookingLite,
    type ReportSummary,
    type DocColumn,
} from "../Reports";

// ─── SHARED STYLE CONSTANTS (Same as CashManagement / Maintenance) ──────────────
const selectTriggerCls =
    "h-8 w-[130px] gap-2 rounded-lg !border !border-slate-200 !bg-white px-3 text-xs font-medium text-slate-700 shadow-sm outline-none transition-colors hover:!border-slate-300 hover:!bg-slate-50 focus:!border-emerald-500 focus:!ring-2 focus:!ring-emerald-500/20 focus-visible:!border-emerald-500 focus-visible:!ring-2 focus-visible:!ring-emerald-500/20 data-[state=open]:!border-emerald-500 data-[state=open]:!ring-2 data-[state=open]:!ring-emerald-500/20";
const selectContentCls =
    "rounded-lg border border-slate-200 bg-white p-1 shadow-md outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0";
const selectItemCls =
    "cursor-pointer rounded-md py-2 pl-2 pr-8 text-xs font-medium text-slate-700 focus:bg-emerald-50 focus:text-emerald-700 data-[state=checked]:font-semibold data-[state=checked]:text-emerald-700";

const badgeBase =
    "inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize";
const thCls =
    "whitespace-nowrap px-2 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500";
const tdCls = "px-2 py-2.5";
const pageBtnCls =
    "inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

const PER_PAGE_OPTIONS = ["10", "20", "50", "100"];

const TONE_CLS = {
    emerald: "bg-emerald-100 text-emerald-700",
    blue: "bg-blue-100 text-blue-700",
    amber: "bg-amber-100 text-amber-700",
    slate: "bg-slate-100 text-slate-700",
    red: "bg-red-100 text-red-700",
} as const;

// ─── HELPERS ────────────────────────────────────────────────────────────────────
const getStatusBadge = (status: string) => {
    const s = (status || "").toLowerCase();
    let cls = "border-slate-200 bg-slate-100 text-slate-600"; // default / pending
    if (s === "confirmed") cls = "border-blue-200 bg-blue-50 text-blue-700";
    else if (s === "checked_in") cls = "border-amber-200 bg-amber-50 text-amber-700";
    else if (s === "checked_out") cls = "border-emerald-200 bg-emerald-50 text-emerald-700";
    else if (s === "cancelled") cls = "border-red-200 bg-red-50 text-red-700";
    else if (s === "refunded") cls = "border-slate-300 bg-slate-200 text-slate-700";

    return <span className={`${badgeBase} ${cls}`}>{sentenceCase(status)}</span>;
};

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
export default function BookingReports({
    start,
    end,
    searchQuery,
    onSearchChange,
    isPrintPreview,
    currentPreviewPage = 1,
    onPagesCountChange,
    includeGuestNames,
    settings = DEFAULT_SETTINGS,
}: ReportProps) {
    const orientation = settings.orientation;
    const [loading, setLoading] = useState(true);
    const [summary, setSummary] = useState<ReportSummary | null>(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [perPage, setPerPage] = useState(10);
    const [statusFilter, setStatusFilter] = useState("all");
    const [bookingTypeFilter, setBookingTypeFilter] = useState("all");
    const [debouncedSearch, setDebouncedSearch] = useState(searchQuery ?? "");

    useEffect(() => {
        const t = setTimeout(() => setDebouncedSearch(searchQuery ?? ""), 300);
        return () => clearTimeout(t);
    }, [searchQuery]);

    useEffect(() => {
        setCurrentPage(1);
    }, [start, end, debouncedSearch, statusFilter, bookingTypeFilter]);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);

        const params = new URLSearchParams();
        if (start) params.set("start_date", start);
        if (end) params.set("end_date", end);
        if (debouncedSearch) params.set("search", debouncedSearch);
        if (statusFilter !== "all") params.set("status", statusFilter);
        if (bookingTypeFilter !== "all")
            params.set("booking_type", bookingTypeFilter);

        if (isPrintPreview) {
            params.set("page", "1");
            params.set("per_page", "1000");
        } else {
            params.set("page", String(currentPage));
            params.set("per_page", String(perPage));
        }

        fetchJson<ReportSummary>(`/reports?${params.toString()}`)
            .then((data) => !cancelled && setSummary(data))
            .catch((err) => {
                console.error("Booking API error:", err);
                if (!cancelled) setSummary(null);
            })
            .finally(() => !cancelled && setLoading(false));

        return () => {
            cancelled = true;
        };
    }, [
        start,
        end,
        debouncedSearch,
        statusFilter,
        bookingTypeFilter,
        currentPage,
        perPage,
        isPrintPreview,
    ]);

    // ─── DERIVED VALUES ──────────────────────────────────────────────────────────
    const initialLoading = loading && !summary;
    const isRefreshing = loading && !!summary;

    const bookings = summary?.bookings?.data ?? [];
    const totalBookings = summary?.summary?.total_bookings ?? summary?.total_bookings ?? 0;
    const checkedIn = summary?.summary?.checked_in ?? summary?.checked_in ?? 0;
    const checkedOut = summary?.summary?.checked_out ?? 0;
    const pending = summary?.summary?.pending ?? 0;
    const cancelled = summary?.summary?.cancelled ?? 0;
    const refunded = summary?.summary?.refunded ?? 0;

    const totalRevenue =
        summary?.summary?.total_revenue ??
        summary?.total_revenue ??
        bookings.reduce((s, b) => s + Number(b.total_price ?? 0), 0);

    const walkInCount =
        summary?.summary?.walk_in_count ??
        bookings.filter((b) => b.booking_type === "walk_in").length;

    const onlineCount =
        summary?.summary?.online_count ??
        bookings.filter((b) => b.booking_type === "online").length;

    const lastPage = summary?.bookings?.last_page ?? 1;
    const total = summary?.bookings?.total ?? 0;
    const from = total === 0 ? 0 : (currentPage - 1) * perPage + 1;
    const to = Math.min(from + bookings.length - 1, total);

    const dateRangeText =
        start && end ? `${dateFmt(start)} – ${dateFmt(end)}` : "All dates";
    const periodLower =
        dateRangeText.toLowerCase() === "all dates" ? "all dates" : dateRangeText;

    const summarySentence =
        `This report lists ${total} booking${total === 1 ? "" : "s"} for ${periodLower}: ` +
        `${checkedIn} checked in, ${checkedOut} checked out, ${pending} pending, ` +
        `${cancelled} cancelled, and ${refunded} refunded. ` +
        `Total revenue is ₱${currencyPlain(totalRevenue)}.`;

    const bookingChunks = useMemo(
        () => paginateRows(bookings, orientation, settings.ending),
        [bookings, orientation, settings.ending],
    );
    const previewTotalPages = Math.max(1, bookingChunks.length);

    useEffect(() => {
        if (isPrintPreview && onPagesCountChange) {
            onPagesCountChange(previewTotalPages);
        }
    }, [isPrintPreview, previewTotalPages, onPagesCountChange]);

    // ─── PRINT PREVIEW ───────────────────────────────────────────────────────────
    const columns: DocColumn<BookingLite>[] = [
        { key: "no", label: "No.", weight: 1, render: (_r, i) => i + 1 },
        {
            key: "ref",
            label: "Reference",
            weight: 4,
            nowrap: true,
            render: (b) => b.booking_reference ?? b.id,
        },
        {
            key: "type",
            label: "Type",
            weight: 2,
            nowrap: true,
            render: (b) => sentenceCase(b.booking_type ?? "—"),
        },
        {
            key: "guest",
            label: "Guest",
            weight: 4,
            confidential: true,
            render: (b) => guestName(b),
        },
        {
            key: "rooms",
            label: "Room(s)",
            weight: 2,
            nowrap: true,
            render: (b) =>
                b.room_numbers ??
                b.rooms?.map((r) => r.room_number).filter(Boolean).join(", ") ??
                b.room_number ??
                "—",
        },
        {
            key: "status",
            label: "Status",
            weight: 3,
            nowrap: true,
            render: (b) => sentenceCase(b.aggregate_status ?? b.booking_status ?? "pending"),
        },
        {
            key: "total",
            label: "Total",
            weight: 3,
            align: "right",
            nowrap: true,
            render: (b) => `₱${currencyPlain(b.total_price)}`,
        },
        {
            key: "in",
            label: "Check In",
            weight: 3,
            nowrap: true,
            render: (b) => {
                const v =
                    b.earliest_check_in ??
                    b.rooms?.[0]?.check_in_time ??
                    b.bookedRooms?.[0]?.check_in_time ??
                    b.rooms?.[0]?.check_in_date ??
                    b.bookedRooms?.[0]?.check_in_date;
                return b.earliest_check_in ||
                    b.rooms?.[0]?.check_in_time ||
                    b.bookedRooms?.[0]?.check_in_time
                    ? timeFmt(v)
                    : dateFmt(v);
            },
        },
        {
            key: "out",
            label: "Check Out",
            weight: 3,
            nowrap: true,
            render: (b) => {
                const v =
                    b.latest_check_out ??
                    b.rooms?.[0]?.check_out_time ??
                    b.bookedRooms?.[0]?.check_out_time ??
                    b.rooms?.[0]?.check_out_date ??
                    b.bookedRooms?.[0]?.check_out_date;
                return b.latest_check_out ||
                    b.rooms?.[0]?.check_out_time ||
                    b.bookedRooms?.[0]?.check_out_time
                    ? timeFmt(v)
                    : dateFmt(v);
            },
        },
    ];

    const totalAmountAll = bookings.reduce(
        (sum, b) => sum + Number(b.total_price ?? 0),
        0,
    );

    if (isPrintPreview) {
        if (initialLoading) return <Skeleton className="h-64 w-full" />;

        let startIdx = 0;
        return (
            <div
                className="space-y-4 print:space-y-0"
                data-loading={loading ? "true" : "false"}
            >
                {bookingChunks.map((chunk, idx) => {
                    const isCurrent = idx + 1 === currentPreviewPage;
                    const isLast = idx === bookingChunks.length - 1;
                    const chunkStart = startIdx;
                    startIdx += chunk.length;
                    return (
                        <div
                            key={idx}
                            className="preview-only-pages"
                            style={{ display: isCurrent ? "block" : "none" }}
                        >
                            <DocumentSheet
                                reportTitle="Booking Report"
                                periodText={dateRangeText}
                                generatedText={new Date().toLocaleString("en-PH")}
                                pageNumber={idx + 1}
                                totalPages={previewTotalPages}
                                isLastPage={isLast}
                                summarySentence={summarySentence}
                                containsPersonalInfo={includeGuestNames}
                                settings={settings}
                            >
                                <DocumentTable<BookingLite>
                                    columns={columns}
                                    rows={chunk}
                                    startIndex={chunkStart}
                                    emptyText="No bookings on this page."
                                    showTotal={isLast}
                                    totalLabel="Total Amount"
                                    totalValue={totalAmountAll}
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
                    Booking Reports
                </h1>
                <p className="text-xs text-slate-500">
                    {dateRangeText} · Generated {new Date().toLocaleString("en-PH")}
                </p>
            </div>

            {/* ─── SUMMARY CARDS ───────────────────────────────────────────── */}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {initialLoading
                    ? Array.from({ length: 4 }).map((_, i) => (
                          <Skeleton key={i} className="h-[90px] rounded-xl bg-slate-200" />
                      ))
                    : [
                          {
                              label: "Total Bookings",
                              value: totalBookings,
                              sub: `${checkedIn} checked in, ${checkedOut} checked out`,
                              tone: "slate" as const,
                              icon: <Ticket className="size-5" />,
                          },
                          {
                              label: "Total Revenue",
                              value: currency(totalRevenue),
                              sub: "From all bookings",
                              tone: "emerald" as const,
                              icon: <Banknote className="size-5" />,
                          },
                          {
                              label: "Booking Types",
                              value: `${walkInCount} W / ${onlineCount} O`,
                              sub: "Walk-in vs Online",
                              tone: "blue" as const,
                              icon: <Calendar className="size-5" />,
                          },
                          {
                              label: "Active Status",
                              value: `${checkedIn} In`,
                              sub: `${pending} pending · ${cancelled} cancelled`,
                              tone: "amber" as const,
                              icon: <Users className="size-5" />,
                          },
                      ].map((card, i) => (
                          <StatCard
                              key={card.label}
                              icon={card.icon}
                              tone={card.tone}
                              label={card.label}
                              value={card.value}
                              sub={card.sub}
                              className={
                                  i === 3 ? "col-span-2 md:col-span-1" : ""
                              }
                          />
                      ))}
            </div>

            {/* ─── BOOKING LIST CARD ───────────────────────────────────────── */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                {/* BANNER & FILTERS */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/60 px-4 py-3">
                    <div className="min-w-0 flex-1">
                        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
                            Booking List
                        </h2>
                        <p className="truncate text-xs text-slate-500">
                            {total} booking(s) found
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 no-print">
                        <div className="relative">
                            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                            <Input
                                placeholder="Search..."
                                value={searchQuery}
                                onChange={(e) => onSearchChange?.(e.target.value)}
                                className="h-8 w-[180px] pl-8 text-xs border-slate-200 focus:border-emerald-500 focus:ring-emerald-500/20 shadow-sm"
                            />
                        </div>
                        <Select value={statusFilter} onValueChange={setStatusFilter}>
                            <SelectTrigger className={selectTriggerCls}>
                                <SelectValue placeholder="Status" />
                            </SelectTrigger>
                            <SelectContent className={selectContentCls}>
                                <SelectItem value="all" className={selectItemCls}>All Status</SelectItem>
                                <SelectItem value="pending" className={selectItemCls}>Pending</SelectItem>
                                <SelectItem value="confirmed" className={selectItemCls}>Confirmed</SelectItem>
                                <SelectItem value="checked_in" className={selectItemCls}>Checked In</SelectItem>
                                <SelectItem value="checked_out" className={selectItemCls}>Checked Out</SelectItem>
                                <SelectItem value="cancelled" className={selectItemCls}>Cancelled</SelectItem>
                                <SelectItem value="refunded" className={selectItemCls}>Refunded</SelectItem>
                            </SelectContent>
                        </Select>
                        <Select value={bookingTypeFilter} onValueChange={setBookingTypeFilter}>
                            <SelectTrigger className={selectTriggerCls}>
                                <SelectValue placeholder="Type" />
                            </SelectTrigger>
                            <SelectContent className={selectContentCls}>
                                <SelectItem value="all" className={selectItemCls}>All Types</SelectItem>
                                <SelectItem value="online" className={selectItemCls}>Online</SelectItem>
                                <SelectItem value="walk_in" className={selectItemCls}>Walk-in</SelectItem>
                            </SelectContent>
                        </Select>
                        <Button
                            variant="outline"
                            size="sm"
                            className="gap-1.5 border-slate-200 hover:bg-slate-50 text-xs h-8 shadow-sm focus:ring-0 focus:outline-none"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export
                        </Button>
                    </div>
                </div>

                {/* MOBILE: card list (below md) */}
                <div className={`space-y-2 p-3 md:hidden ${isRefreshing ? "opacity-60" : ""}`}>
                    {initialLoading ? (
                        Array.from({ length: 3 }).map((_, i) => (
                            <Skeleton key={i} className="h-28 w-full rounded-xl bg-slate-200" />
                        ))
                    ) : bookings.length === 0 ? (
                        <div className="py-12 text-center">
                            <p className="text-xs font-semibold text-slate-600">No bookings found.</p>
                        </div>
                    ) : (
                        bookings.map((b) => (
                            <div key={b.id} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="text-xs font-semibold text-slate-900 font-mono">
                                            {b.booking_reference ?? b.id}
                                        </p>
                                        <p className="truncate text-[11px] text-slate-500">
                                            {guestName(b)} · {sentenceCase(b.booking_type ?? "—")}
                                        </p>
                                    </div>
                                    <div className="shrink-0">
                                        {getStatusBadge(b.aggregate_status ?? b.booking_status ?? "pending")}
                                    </div>
                                </div>
                                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                                    <div>
                                        <dt className="text-slate-400">Room(s)</dt>
                                        <dd className="truncate font-medium text-slate-800">
                                            {b.room_numbers ?? b.rooms?.map((r) => r.room_number).join(", ") ?? b.room_number ?? "—"}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-slate-400">Total</dt>
                                        <dd className="font-semibold tabular-nums text-slate-800">{currency(b.total_price)}</dd>
                                    </div>
                                    <div>
                                        <dt className="text-slate-400">Check In</dt>
                                        <dd className="text-slate-700">
                                            {b.earliest_check_in || b.rooms?.[0]?.check_in_time || b.bookedRooms?.[0]?.check_in_time
                                                ? timeFmt(b.earliest_check_in ?? b.rooms?.[0]?.check_in_time ?? b.bookedRooms?.[0]?.check_in_time)
                                                : dateFmt(b.rooms?.[0]?.check_in_date ?? b.bookedRooms?.[0]?.check_in_date)}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-slate-400">Check Out</dt>
                                        <dd className="text-slate-700">
                                            {b.latest_check_out || b.rooms?.[0]?.check_out_time || b.bookedRooms?.[0]?.check_out_time
                                                ? timeFmt(b.latest_check_out ?? b.rooms?.[0]?.check_out_time ?? b.bookedRooms?.[0]?.check_out_time)
                                                : dateFmt(b.rooms?.[0]?.check_out_date ?? b.bookedRooms?.[0]?.check_out_date)}
                                        </dd>
                                    </div>
                                </dl>
                            </div>
                        ))
                    )}
                </div>

                {/* DESKTOP / TABLET: compact table (md and up) — NO HORIZONTAL SCROLL */}
                <div className="hidden md:block">
                    <table className="w-full table-fixed text-xs">
                        <colgroup>
                            <col className="w-[14%]" />
                            <col className="w-[9%]" />
                            <col className="w-[16%]" />
                            <col className="w-[10%]" />
                            <col className="w-[12%]" />
                            <col className="w-[11%]" />
                            <col className="w-[14%]" />
                            <col className="w-[14%]" />
                        </colgroup>
                        <thead className="bg-slate-100/70">
                            <tr className="border-b border-slate-200">
                                <th className={`${thCls} text-left`}>Reference</th>
                                <th className={`${thCls} text-left`}>Type</th>
                                <th className={`${thCls} text-left`}>Guest</th>
                                <th className={`${thCls} text-left`}>Room(s)</th>
                                <th className={`${thCls} text-left`}>Status</th>
                                <th className={`${thCls} text-right`}>Total</th>
                                <th className={`${thCls} text-left`}>Check In</th>
                                <th className={`${thCls} text-left`}>Check Out</th>
                            </tr>
                        </thead>
                        <tbody className={isRefreshing ? "opacity-60" : ""}>
                            {initialLoading ? (
                                Array.from({ length: 5 }).map((_, r) => (
                                    <tr key={r} className="border-b border-slate-100">
                                        {Array.from({ length: 8 }).map((_, c) => (
                                            <td key={c} className={tdCls}>
                                                <Skeleton className="h-4 w-full bg-slate-200" />
                                            </td>
                                        ))}
                                    </tr>
                                ))
                            ) : bookings.length === 0 ? (
                                <tr>
                                    <td colSpan={8}>
                                        <div className="py-16 text-center">
                                            <p className="font-semibold text-slate-600">No bookings found.</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                bookings.map((b) => (
                                    <tr key={b.id} className="border-b border-slate-100 hover:bg-emerald-50/40">
                                        <td className={`${tdCls} truncate font-mono text-xs font-medium text-slate-900`}>
                                            {b.booking_reference ?? b.id}
                                        </td>
                                        <td className={`${tdCls} truncate text-slate-600`}>
                                            {sentenceCase(b.booking_type ?? "—")}
                                        </td>
                                        <td className={`${tdCls} truncate font-medium text-slate-900`}>
                                            {guestName(b)}
                                        </td>
                                        <td className={`${tdCls} truncate text-slate-600`}>
                                            {b.room_numbers ?? b.rooms?.map((r) => r.room_number).join(", ") ?? b.room_number ?? "—"}
                                        </td>
                                        <td className={tdCls}>
                                            {getStatusBadge(b.aggregate_status ?? b.booking_status ?? "pending")}
                                        </td>
                                        <td className={`${tdCls} text-right font-semibold tabular-nums text-slate-800`}>
                                            {currency(b.total_price)}
                                        </td>
                                        <td className={`${tdCls} truncate tabular-nums text-slate-600`}>
                                            {b.earliest_check_in || b.rooms?.[0]?.check_in_time || b.bookedRooms?.[0]?.check_in_time
                                                ? timeFmt(b.earliest_check_in ?? b.rooms?.[0]?.check_in_time ?? b.bookedRooms?.[0]?.check_in_time)
                                                : dateFmt(b.rooms?.[0]?.check_in_date ?? b.bookedRooms?.[0]?.check_in_date)}
                                        </td>
                                        <td className={`${tdCls} truncate tabular-nums text-slate-600`}>
                                            {b.latest_check_out || b.rooms?.[0]?.check_out_time || b.bookedRooms?.[0]?.check_out_time
                                                ? timeFmt(b.latest_check_out ?? b.rooms?.[0]?.check_out_time ?? b.bookedRooms?.[0]?.check_out_time)
                                                : dateFmt(b.rooms?.[0]?.check_out_date ?? b.bookedRooms?.[0]?.check_out_date)}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* FOOTER PAGINATION */}
                {total > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/40 px-4 py-3">
                        <p className="text-xs text-slate-500">
                            Showing{" "}
                            <span className="font-semibold text-slate-700">{from}</span>–
                            <span className="font-semibold text-slate-700">{to}</span> of{" "}
                            <span className="font-semibold text-slate-700">{total}</span>{" "}
                            records · Page{" "}
                            <span className="font-semibold text-slate-700">{currentPage}</span> of{" "}
                            <span className="font-semibold text-slate-700">{lastPage}</span>
                        </p>

                        <div className="flex items-center gap-2">
                            <Select
                                value={String(perPage)}
                                onValueChange={(v) => {
                                    setPerPage(Number(v));
                                    setCurrentPage(1);
                                }}
                            >
                                <SelectTrigger className={selectTriggerCls}>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className={selectContentCls}>
                                    {PER_PAGE_OPTIONS.map((n) => (
                                        <SelectItem key={n} value={n} className={selectItemCls}>
                                            {n} / page
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            <button
                                type="button"
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                disabled={currentPage <= 1}
                                className={pageBtnCls}
                            >
                                <ChevronLeft className="size-3.5" />
                                Prev
                            </button>
                            <span className="flex h-8 min-w-8 items-center justify-center rounded-lg bg-emerald-600 px-2 text-xs font-semibold tabular-nums text-white">
                                {currentPage}
                            </span>
                            <button
                                type="button"
                                onClick={() => setCurrentPage((p) => Math.min(lastPage, p + 1))}
                                disabled={currentPage >= lastPage}
                                className={pageBtnCls}
                            >
                                Next
                                <ChevronRight className="size-3.5" />
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}