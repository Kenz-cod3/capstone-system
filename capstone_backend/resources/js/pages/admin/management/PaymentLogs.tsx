// src/pages/admin/management/PaymentLogs.tsx
import { useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { DateRange } from "react-day-picker";
import {
    Banknote,
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    Loader2,
    Percent,
    Receipt,
    Search,
    Wallet,
    X,
} from "lucide-react";

import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

import api from "@/services/api";

// ─── INTERFACE DEFINITIONS ──────────────────────────────────────────────────────
interface PaymentLog {
    id: number;
    event: string;
    payment_id: string;
    intent_id: string | null;
    booking_id: string | number | null;
    description: string | null;
    method: string | null;
    amount: string | number;
    fee: string | number;
    net_amount: string | number;
    status: string;
    paid_at: string | null;
    created_at: string;
}

interface PaymentLogsSummary {
    total_gross: number;
    total_fees: number;
    total_net: number;
}

interface PaginatedPaymentLogsResponse {
    current_page: number;
    data: PaymentLog[];
    total: number;
    per_page: number;
    last_page: number;
    summary?: PaymentLogsSummary;
}

// ─── SHARED STYLE CONSTANTS ─────────────────────────────────────────────────────
const selectTriggerCls =
    "h-9 w-[140px] gap-2 rounded-lg !border !border-slate-200 !bg-white px-3 text-xs font-medium text-slate-700 shadow-sm outline-none transition-colors hover:!border-slate-300 hover:!bg-slate-50 focus:!border-emerald-500 focus:!ring-2 focus:!ring-emerald-500/20 focus-visible:!border-emerald-500 focus-visible:!ring-2 focus-visible:!ring-emerald-500/20 data-[state=open]:!border-emerald-500 data-[state=open]:!ring-2 data-[state=open]:!ring-emerald-500/20";
const selectContentCls =
    "rounded-lg border border-slate-200 bg-white p-1 shadow-md outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0";
const selectItemCls =
    "cursor-pointer rounded-md py-2 pl-2 pr-8 text-xs font-medium text-slate-700 focus:bg-emerald-50 focus:text-emerald-700 data-[state=checked]:font-semibold data-[state=checked]:text-emerald-700";
const searchInputCls =
    "h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-8 text-xs text-slate-700 shadow-sm placeholder:text-slate-400 hover:border-slate-300 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20";

const dateTriggerCls =
    "inline-flex h-9 min-w-[200px] items-center gap-2 rounded-lg !border !border-slate-200 !bg-white px-3 text-xs font-medium text-slate-700 shadow-sm outline-none transition-colors hover:!border-slate-300 hover:!bg-slate-50 focus:!border-emerald-500 focus:!ring-2 focus:!ring-emerald-500/20 focus-visible:!border-emerald-500 focus-visible:!ring-2 focus-visible:!ring-emerald-500/20 data-[state=open]:!border-emerald-500 data-[state=open]:!ring-2 data-[state=open]:!ring-emerald-500/20";
const datePopoverCls =
    "w-auto max-w-[95vw] origin-[var(--radix-popover-content-transform-origin)] overflow-hidden rounded-xl border border-slate-200 bg-white p-0 shadow-md duration-200 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=open]:slide-in-from-top-2 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=closed]:slide-out-to-top-2 !outline-none !ring-0 focus:!outline-none focus:!ring-0 focus-visible:!outline-none focus-visible:!ring-0";

const badgeBase =
    "inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize";
const thCls =
    "px-3 py-3 text-[10px] font-semibold uppercase tracking-wide text-slate-500";
const pageBtnCls =
    "inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";
const secondaryBtnCls =
    "inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60";
const calNavBtnCls =
    "absolute top-0 inline-flex size-6 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-white";

const PER_PAGE_OPTIONS = ["10", "20", "50", "100"];
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

// ─── HELPERS ────────────────────────────────────────────────────────────────────
const peso = (n: number | string | null | undefined): string => {
    const v = Number(n ?? 0);
    const abs = Math.abs(v).toLocaleString("en-PH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
    return `${v < 0 ? "-" : ""}₱${abs}`;
};

const formatDate = (v?: string | null): string => {
    if (!v) return "—";
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
    });
};

const formatDay = (d: Date): string =>
    d.toLocaleDateString("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });

// Local YYYY-MM-DD (never toISOString: it shifts the day by timezone)
const toYMD = (d: Date): string => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
};

const errMsg = (e: any, fallback = "Something went wrong"): string => {
    const data = e?.response?.data;
    if (data?.errors) {
        const first = Object.values(data.errors)[0];
        if (Array.isArray(first) && first[0]) return String(first[0]);
    }
    return data?.message || fallback;
};

const bookingRefOf = (row: PaymentLog): string | null =>
    row.description?.match(/BOOK-[A-Z0-9]+/i)?.[0] ?? null;

const statusCls = (s: string): string => {
    const v = s.toLowerCase();
    if (v === "paid") return "border-emerald-200 bg-emerald-50 text-emerald-700";
    if (v === "pending") return "border-yellow-200 bg-yellow-50 text-yellow-700";
    if (v === "failed" || v === "expired" || v === "cancelled")
        return "border-red-200 bg-red-50 text-red-700";
    return "border-slate-200 bg-slate-100 text-slate-600";
};

// Date helpers for the calendar
const startOfDay = (d: Date): Date =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate());
const startOfMonth = (d: Date): Date =>
    new Date(d.getFullYear(), d.getMonth(), 1);
const addMonths = (d: Date, n: number): Date =>
    new Date(d.getFullYear(), d.getMonth() + n, 1);
const sameDay = (a?: Date, b?: Date): boolean =>
    !!a &&
    !!b &&
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

// Two months side by side on desktop, one on phones
function useIsDesktop(): boolean {
    const [value, setValue] = useState<boolean>(() =>
        typeof window !== "undefined"
            ? window.matchMedia("(min-width: 640px)").matches
            : true,
    );

    useEffect(() => {
        const media = window.matchMedia("(min-width: 640px)");
        const onChange = () => setValue(media.matches);
        media.addEventListener("change", onChange);
        return () => media.removeEventListener("change", onChange);
    }, []);

    return value;
}

// ─── RANGE CALENDAR (self-contained, compact) ───────────────────────────────────
function RangeCalendar({
    selected,
    onSelect,
    months,
}: {
    selected: DateRange | undefined;
    onSelect: (range: DateRange | undefined) => void;
    months: 1 | 2;
}) {
    const today = startOfDay(new Date());
    const currentMonth = startOfMonth(today);

    const [view, setView] = useState<Date>(() => {
        const base = startOfMonth(selected?.from ?? today);
        const latestStart = addMonths(currentMonth, -(months - 1));
        return base > latestStart ? latestStart : base;
    });

    const lastVisible = addMonths(view, months - 1);
    const canGoNext = lastVisible < currentMonth;

    const from = selected?.from;
    const to = selected?.to;
    const isRange = !!from && !!to && !sameDay(from, to);

    const handlePick = (day: Date) => {
        if (!from || (from && to)) {
            onSelect({ from: day, to: undefined });
            return;
        }
        if (day < from) onSelect({ from: day, to: from });
        else onSelect({ from, to: day });
    };

    return (
        <div className="flex flex-col gap-4 p-3 sm:flex-row sm:gap-5">
            {Array.from({ length: months }).map((_, idx) => {
                const monthStart = addMonths(view, idx);
                const year = monthStart.getFullYear();
                const month = monthStart.getMonth();
                const daysInMonth = new Date(year, month + 1, 0).getDate();
                const leading = monthStart.getDay();

                const monthDays = Array.from({ length: daysInMonth }, (_, i) => ({
                    date: new Date(year, month, i + 1),
                    outside: false,
                }));
                const before = Array.from({ length: leading }, (_, i) => ({
                    date: new Date(year, month, 1 - (leading - i)),
                    outside: true,
                }));
                const trailingCount = (7 - ((leading + daysInMonth) % 7)) % 7;
                const after = Array.from({ length: trailingCount }, (_, i) => ({
                    date: new Date(year, month + 1, i + 1),
                    outside: true,
                }));
                const cells = [...before, ...monthDays, ...after];

                return (
                    <div
                        key={`${idx}-${view.getTime()}`}
                        className="w-[196px] max-w-full animate-in fade-in-0 slide-in-from-bottom-1 duration-200"
                    >
                        <div className="relative mb-2 flex h-6 items-center justify-center">
                            {idx === 0 && (
                                <button
                                    type="button"
                                    onClick={() => setView(addMonths(view, -1))}
                                    className={`${calNavBtnCls} left-0`}
                                    aria-label="Previous month"
                                >
                                    <ChevronLeft className="size-3.5" />
                                </button>
                            )}
                            <span className="select-none text-xs font-semibold text-slate-900">
                                {monthStart.toLocaleDateString("en-PH", {
                                    month: "long",
                                    year: "numeric",
                                })}
                            </span>
                            {idx === months - 1 && (
                                <button
                                    type="button"
                                    onClick={() => setView(addMonths(view, 1))}
                                    disabled={!canGoNext}
                                    className={`${calNavBtnCls} right-0`}
                                    aria-label="Next month"
                                >
                                    <ChevronRight className="size-3.5" />
                                </button>
                            )}
                        </div>

                        <div className="mb-0.5 grid grid-cols-7">
                            {WEEKDAYS.map((w) => (
                                <div
                                    key={w}
                                    className="flex h-6 select-none items-center justify-center text-[10px] font-medium text-slate-400"
                                >
                                    {w}
                                </div>
                            ))}
                        </div>

                        <div className="grid grid-cols-7">
                            {cells.map(({ date: day, outside }, i) => {
                                if (outside) {
                                    return (
                                        <div
                                            key={`o-${toYMD(day)}`}
                                            aria-hidden="true"
                                            className="flex size-7 select-none items-center justify-center text-[11px] font-medium tabular-nums text-slate-300"
                                        >
                                            {day.getDate()}
                                        </div>
                                    );
                                }

                                const col = i % 7;
                                const isFuture = day > today;
                                const isStart = sameDay(day, from);
                                const isEnd = sameDay(day, to);
                                const isEdge = isStart || isEnd;
                                const isMiddle =
                                    isRange &&
                                    !!from &&
                                    !!to &&
                                    day > from &&
                                    day < to;
                                const isToday = sameDay(day, today);

                                let band = "";
                                if (isRange && (isMiddle || isEdge)) {
                                    band = "bg-emerald-100";
                                    const first =
                                        isStart ||
                                        col === 0 ||
                                        day.getDate() === 1;
                                    const last =
                                        isEnd ||
                                        col === 6 ||
                                        day.getDate() === daysInMonth;
                                    if (first) band += " rounded-l-md";
                                    if (last) band += " rounded-r-md";
                                }

                                let btn =
                                    "flex size-7 items-center justify-center rounded-md text-[11px] font-medium tabular-nums transition-all duration-150 active:scale-95 outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40";
                                if (isFuture) {
                                    btn += " cursor-not-allowed text-slate-300";
                                } else if (isEdge) {
                                    btn +=
                                        " bg-emerald-600 font-semibold text-white shadow-sm";
                                } else if (isMiddle) {
                                    btn +=
                                        " text-emerald-800 hover:bg-emerald-200";
                                } else {
                                    btn +=
                                        " text-slate-700 hover:bg-emerald-50 hover:text-emerald-700";
                                    if (isToday)
                                        btn +=
                                            " font-bold ring-1 ring-inset ring-emerald-300";
                                }

                                return (
                                    <div key={toYMD(day)} className={band}>
                                        <button
                                            type="button"
                                            disabled={isFuture}
                                            onClick={() => handlePick(day)}
                                            className={btn}
                                            aria-label={formatDay(day)}
                                            aria-pressed={isEdge || isMiddle}
                                        >
                                            {day.getDate()}
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

// ─── SMALL UI PIECES ────────────────────────────────────────────────────────────
const TONES = {
    emerald: "bg-emerald-100 text-emerald-700",
    blue: "bg-blue-100 text-blue-700",
    red: "bg-red-100 text-red-700",
    slate: "bg-slate-100 text-slate-600",
} as const;

function StatCard({
    icon,
    tone,
    label,
    value,
    sub,
    valueCls = "text-slate-900",
}: {
    icon: React.ReactNode;
    tone: keyof typeof TONES;
    label: string;
    value: string;
    sub: string;
    valueCls?: string;
}) {
    return (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div
                className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${TONES[tone]}`}
            >
                {icon}
            </div>
            <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    {label}
                </p>
                <p
                    className={`truncate text-lg font-bold tabular-nums ${valueCls}`}
                >
                    {value}
                </p>
                <p className="text-[11px] text-slate-500">{sub}</p>
            </div>
        </div>
    );
}

// ─── MAIN COMPONENT ─────────────────────────────────────────────────────────────
export default function PaymentLogsPage() {
    const isDesktop = useIsDesktop();
    const queryClient = useQueryClient();

    // ─── FILTER / PAGINATION STATE ───────────────────────────────────────────────
    const [search, setSearch] = useState<string>("");
    const [debouncedSearch, setDebouncedSearch] = useState<string>("");
    const [page, setPage] = useState<number>(1);
    const [perPage, setPerPage] = useState<number>(10);

    const [dateRange, setDateRange] = useState<DateRange | undefined>(
        undefined,
    );
    const [draftRange, setDraftRange] = useState<DateRange | undefined>(
        undefined,
    );
    const [pickerOpen, setPickerOpen] = useState<boolean>(false);

    const dateFrom = dateRange?.from ? toYMD(dateRange.from) : "";
    const dateTo = dateRange?.from ? toYMD(dateRange.to ?? dateRange.from) : "";

    // Debounce search (400ms) and reset to page 1
    useEffect(() => {
        const t = setTimeout(() => {
            setDebouncedSearch(search.trim());
            setPage(1);
        }, 400);
        return () => clearTimeout(t);
    }, [search]);

    // ─── FETCH PAYMENT LOGS (BACKEND FILTER + PAGINATION) ────────────────────────
    const logsQuery = useQuery({
        queryKey: ["payment-logs", page, perPage, debouncedSearch, dateFrom, dateTo],
        placeholderData: keepPreviousData,
        queryFn: async () => {
            const params: Record<string, string | number> = {
                page,
                per_page: perPage,
                method: "qrph", // QR Ph only for now
            };
            if (debouncedSearch) params.search = debouncedSearch;
            if (dateFrom) params.date_from = dateFrom;
            if (dateTo) params.date_to = dateTo;

            const res = await api.get("/paymongo/payment-logs", { params });
            return res.data as PaginatedPaymentLogsResponse;
        },
    });

    useEffect(() => {
        if (logsQuery.error) {
            toast.error(errMsg(logsQuery.error, "Failed to load payment logs"));
        }
    }, [logsQuery.error]);

    // ─── DERIVED VALUES ──────────────────────────────────────────────────────────
    const result = logsQuery.data;
    const rows = useMemo(() => result?.data ?? [], [result]);
    const total = result?.total ?? 0;
    const lastPage = result?.last_page ?? 1;
    const currentPage = result?.current_page ?? page;

    // Totals come from the backend (all filtered records). Falls back to this page's rows.
    const totalGross =
        result?.summary?.total_gross ??
        rows.reduce((s, r) => s + Number(r.amount || 0), 0);
    const totalFees =
        result?.summary?.total_fees ??
        rows.reduce((s, r) => s + Number(r.fee || 0), 0);
    const totalNet =
        result?.summary?.total_net ??
        rows.reduce((s, r) => s + Number(r.net_amount || 0), 0);

    const hasFilters = !!search || !!dateRange?.from;

    const from = total === 0 ? 0 : (currentPage - 1) * perPage + 1;
    const to = Math.min(from + rows.length - 1, total);

    const dateLabel = dateRange?.from
        ? dateRange.to && toYMD(dateRange.to) !== toYMD(dateRange.from)
            ? `${formatDay(dateRange.from)} – ${formatDay(dateRange.to)}`
            : formatDay(dateRange.from)
        : "Date Range";

    // ─── HANDLERS ────────────────────────────────────────────────────────────────
    const handlePerPageChange = (value: string) => {
        setPerPage(Number(value));
        setPage(1);
    };

    const handlePickerOpenChange = (open: boolean) => {
        setPickerOpen(open);
        if (open) setDraftRange(dateRange);
    };

    const applyRange = (range: DateRange | undefined) => {
        const normalized =
            range?.from && !range.to
                ? { from: range.from, to: range.from }
                : range;
        setDateRange(normalized?.from ? normalized : undefined);
        setPage(1);
        setPickerOpen(false);
    };

    const resetFilters = () => {
        setSearch("");
        setDebouncedSearch("");
        setDateRange(undefined);
        setDraftRange(undefined);
        setPage(1);
    };

    const refresh = () => {
        queryClient.invalidateQueries({ queryKey: ["payment-logs"] });
    };

    const copyId = async (id: string) => {
        try {
            await navigator.clipboard.writeText(id);
            toast.success("Payment ID copied");
        } catch {
            toast.error("Could not copy. Select the ID and copy it manually.");
        }
    };

    // ─── RENDER COMPONENT ────────────────────────────────────────────────────────
    return (
        <div className="mx-auto max-w-7xl">
            {/* ─── TITLE BAR ───────────────────────────────────────────────── */}
            <div className="mb-4">
                <h1 className="text-xl font-bold text-slate-900">
                    Payment Logs
                </h1>
                <p className="text-xs text-slate-500">
                    Every PayMongo payment confirmed by the webhook
                </p>
            </div>

            {/* ─── SUMMARY CARDS ───────────────────────────────────────────── */}
            <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {logsQuery.isLoading ? (
                    Array.from({ length: 4 }).map((_, i) => (
                        <Skeleton
                            key={i}
                            className="h-[90px] rounded-xl bg-slate-200"
                        />
                    ))
                ) : (
                    <>
                        <StatCard
                            icon={<Wallet className="size-5" />}
                            tone="slate"
                            label="Collected"
                            value={peso(totalGross)}
                            sub="Before PayMongo fees"
                        />
                        <StatCard
                            icon={<Percent className="size-5" />}
                            tone="red"
                            label="Fees"
                            value={peso(totalFees)}
                            sub="Charged by PayMongo"
                            valueCls="text-red-600"
                        />
                        <StatCard
                            icon={<Banknote className="size-5" />}
                            tone="emerald"
                            label="Net Received"
                            value={peso(totalNet)}
                            sub="Paid out to your bank account"
                            valueCls="text-emerald-700"
                        />
                        <StatCard
                            icon={<Receipt className="size-5" />}
                            tone="blue"
                            label="Payments"
                            value={String(total)}
                            sub={hasFilters ? "Matching your filters" : "All time"}
                        />
                    </>
                )}
            </div>

            {/* ─── PAYMENT HISTORY TABLE CARD ──────────────────────────────── */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                {/* BANNER */}
                <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50/60 px-5 py-3">
                    <div className="min-w-0 flex-1">
                        <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-slate-900">
                            Payment History
                            <span
                                className={`${badgeBase} border-emerald-200 bg-emerald-50 text-emerald-700`}
                            >
                                QR Ph
                            </span>
                        </h2>
                        <p className="truncate text-xs text-slate-500">
                            Paid QR Ph payments appear here once PayMongo
                            confirms them
                        </p>
                    </div>

                    <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
                        <div className="relative w-full sm:w-56">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Payment ID, booking ref..."
                                className={searchInputCls}
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => setSearch("")}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                    aria-label="Clear search"
                                >
                                    <X className="size-3.5" />
                                </button>
                            )}
                        </div>

                        {/* DATE RANGE */}
                        <Popover
                            open={pickerOpen}
                            onOpenChange={handlePickerOpenChange}
                        >
                            <PopoverTrigger asChild>
                                <button
                                    type="button"
                                    className={dateTriggerCls}
                                >
                                    <CalendarDays className="size-3.5 shrink-0 text-slate-400" />
                                    <span
                                        className={`truncate ${
                                            dateRange?.from
                                                ? "text-slate-700"
                                                : "text-slate-400"
                                        }`}
                                    >
                                        {dateLabel}
                                    </span>
                                </button>
                            </PopoverTrigger>
                            <PopoverContent
                                align="end"
                                sideOffset={8}
                                collisionPadding={12}
                                onOpenAutoFocus={(e) => e.preventDefault()}
                                className={datePopoverCls}
                            >
                                <RangeCalendar
                                    selected={draftRange}
                                    onSelect={setDraftRange}
                                    months={isDesktop ? 2 : 1}
                                />

                                <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/60 px-3 py-2">
                                    <button
                                        type="button"
                                        onClick={() => applyRange(undefined)}
                                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                    >
                                        Clear
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => applyRange(draftRange)}
                                        disabled={!draftRange?.from}
                                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                        Apply
                                    </button>
                                </div>
                            </PopoverContent>
                        </Popover>

                        {hasFilters && (
                            <button
                                type="button"
                                onClick={resetFilters}
                                className={secondaryBtnCls}
                            >
                                Reset
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={refresh}
                            disabled={logsQuery.isFetching}
                            className={secondaryBtnCls}
                        >
                            {logsQuery.isFetching && (
                                <Loader2 className="size-3.5 animate-spin" />
                            )}
                            Refresh
                        </button>
                    </div>
                </div>

                {/* TABLE */}
                <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                        <thead className="bg-slate-100/70">
                            <tr className="border-b border-slate-200">
                                <th className={`${thCls} text-left`}>
                                    Date &amp; Time
                                </th>
                                <th className={`${thCls} text-left`}>
                                    Booking
                                </th>
                                <th className={`${thCls} text-left`}>
                                    Payment ID
                                </th>
                                <th className={`${thCls} text-right`}>
                                    Amount
                                </th>
                                <th className={`${thCls} text-right`}>Fee</th>
                                <th className={`${thCls} text-right`}>
                                    Net Received
                                </th>
                                <th className={`${thCls} text-left`}>Status</th>
                            </tr>
                        </thead>
                        <tbody
                            className={
                                logsQuery.isPlaceholderData ? "opacity-60" : ""
                            }
                        >
                            {logsQuery.isLoading ? (
                                Array.from({ length: 5 }).map((_, r) => (
                                    <tr
                                        key={r}
                                        className="border-b border-slate-100"
                                    >
                                        {Array.from({ length: 7 }).map(
                                            (_, c) => (
                                                <td
                                                    key={c}
                                                    className="px-3 py-3"
                                                >
                                                    <Skeleton className="h-4 w-16 bg-slate-200" />
                                                </td>
                                            ),
                                        )}
                                    </tr>
                                ))
                            ) : rows.length === 0 ? (
                                <tr>
                                    <td colSpan={7}>
                                        <div className="py-16 text-center">
                                            <p className="font-semibold text-slate-600">
                                                {debouncedSearch
                                                    ? `No payments match "${debouncedSearch}"`
                                                    : "No payments found"}
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                rows.map((r) => {
                                    const ref = bookingRefOf(r);

                                    return (
                                        <tr
                                            key={r.id}
                                            className="border-b border-slate-100 hover:bg-emerald-50/40"
                                        >
                                            <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                                                {formatDate(
                                                    r.paid_at ?? r.created_at,
                                                )}
                                            </td>
                                            <td className="px-3 py-3">
                                                {ref ? (
                                                    <span className="inline-flex rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700">
                                                        {ref}
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-400">
                                                        {r.booking_id
                                                            ? `#${r.booking_id}`
                                                            : "—"}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-3 py-3">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        copyId(r.payment_id)
                                                    }
                                                    title="Click to copy"
                                                    className="cursor-pointer border-0 bg-transparent p-0 font-mono text-[11px] text-slate-500 hover:text-emerald-700"
                                                >
                                                    {r.payment_id}
                                                </button>
                                            </td>
                                            <td className="px-3 py-3 text-right font-bold tabular-nums text-slate-900">
                                                {peso(r.amount)}
                                            </td>
                                            <td className="px-3 py-3 text-right tabular-nums text-red-600">
                                                {peso(r.fee)}
                                            </td>
                                            <td className="px-3 py-3 text-right font-bold tabular-nums text-emerald-700">
                                                {peso(r.net_amount)}
                                            </td>
                                            <td className="px-3 py-3">
                                                <span
                                                    className={`${badgeBase} ${statusCls(r.status)}`}
                                                >
                                                    {r.status}
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* FOOTER PAGINATION */}
                {total > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/40 px-5 py-3">
                        <p className="text-xs text-slate-500">
                            Showing{" "}
                            <span className="font-semibold text-slate-700">
                                {from}
                            </span>
                            –
                            <span className="font-semibold text-slate-700">
                                {to}
                            </span>{" "}
                            of{" "}
                            <span className="font-semibold text-slate-700">
                                {total}
                            </span>{" "}
                            records · Page{" "}
                            <span className="font-semibold text-slate-700">
                                {currentPage}
                            </span>{" "}
                            of{" "}
                            <span className="font-semibold text-slate-700">
                                {lastPage}
                            </span>
                        </p>

                        <div className="flex items-center gap-2">
                            <Select
                                value={String(perPage)}
                                onValueChange={handlePerPageChange}
                            >
                                <SelectTrigger
                                    className={`${selectTriggerCls} !h-8 !w-[110px]`}
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className={selectContentCls}>
                                    {PER_PAGE_OPTIONS.map((n) => (
                                        <SelectItem
                                            key={n}
                                            value={n}
                                            className={selectItemCls}
                                        >
                                            {n} / page
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            <button
                                type="button"
                                onClick={() =>
                                    setPage((p) => Math.max(1, p - 1))
                                }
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
                                onClick={() =>
                                    setPage((p) => Math.min(lastPage, p + 1))
                                }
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