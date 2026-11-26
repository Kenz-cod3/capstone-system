import { useEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
    AlertCircle,
    Banknote,
    CalendarCheck,
    ChevronLeft,
    ChevronRight,
    Inbox,
    QrCode,
    Smartphone,
    Undo2,
    Wallet,
} from "lucide-react";
import { toast } from "sonner";
import api from "@/services/api";
import { Skeleton } from "@/components/ui/skeleton";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

type Period = "shift" | "today" | "week" | "month" | "all";

interface MethodTotal {
    count: number;
    total: number;
}

interface Pagination {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
}

interface RecentPayment {
    id: number;
    receipt_number: string | null;
    booking_reference: string | null;
    amount: number;
    payment_method: string;
    payment_date: string;
}

interface StaffOption {
    id: number;
    name: string;
    avatar?: string | null;
}

interface Summary {
    period: Period;
    staff: StaffOption;
    viewer_id: number;
    staffs: StaffOption[];
    bookings_handled: number;
    total_collected: number;
    payments_count: number;
    cash: MethodTotal;
    online: MethodTotal & {
        gcash: MethodTotal;
        bank: MethodTotal;
        qrph: MethodTotal;
    };
    refunds: MethodTotal;
    recent: RecentPayment[];
    pagination: Pagination;
}

const PERIODS: { value: Period; label: string }[] = [
    { value: "shift", label: "Current Shift" },
    { value: "today", label: "Today" },
    { value: "week", label: "This Week" },
    { value: "month", label: "This Month" },
    { value: "all", label: "All Time" },
];

const PER_PAGE_OPTIONS = ["10", "20", "50", "100"];

const selectTriggerCls =
    "h-9 w-[140px] gap-2 rounded-lg !border !border-slate-200 !bg-white px-3 text-xs font-medium text-slate-700 shadow-sm outline-none transition-colors hover:!border-slate-300 hover:!bg-slate-50 focus:!border-emerald-500 focus:!ring-2 focus:!ring-emerald-500/20 focus-visible:!border-emerald-500 focus-visible:!ring-2 focus-visible:!ring-emerald-500/20 data-[state=open]:!border-emerald-500 data-[state=open]:!ring-2 data-[state=open]:!ring-emerald-500/20";
const selectContentCls =
    "rounded-lg border border-slate-200 bg-white p-1 shadow-md outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0";
const selectItemCls =
    "cursor-pointer rounded-md py-2 pl-2 pr-8 text-xs font-medium text-slate-700 focus:bg-emerald-50 focus:text-emerald-700 data-[state=checked]:font-semibold data-[state=checked]:text-emerald-700";
const pageBtnCls =
    "inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

const METHOD_LABELS: Record<string, string> = {
    cash: "Cash",
    gcash: "GCash",
    bank: "Bank",
    qrph: "QR Ph",
};

const money = (value: number) =>
    `₱${Number(value || 0).toLocaleString("en-PH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

const moneyCompact = (value: number) =>
    `₱${Number(value || 0).toLocaleString("en-PH", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
    })}`;

const CARD = "rounded-xl border border-slate-200 bg-white shadow-sm";
const CARD_HEADER = "border-b bg-slate-50/60 px-5 py-3";
const CARD_TITLE = "text-sm font-bold uppercase tracking-wide text-slate-900";
const TH =
    "px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 whitespace-nowrap";

export default function HandledSummary() {
    const [period, setPeriod] = useState<Period>("today");
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(10);
    // null = my own summary; otherwise the staff whose handled bookings I'm viewing
    const [staffId, setStaffId] = useState<number | null>(null);
    // Kept outside `data` so the selector doesn't disappear while loading
    const [staffs, setStaffs] = useState<StaffOption[]>([]);
    const [activeStaff, setActiveStaff] = useState<StaffOption | null>(null);
    const [viewerId, setViewerId] = useState<number | null>(null);
    const [data, setData] = useState<Summary | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Track the latest request so stale responses can be ignored.
    const requestTokenRef = useRef(0);

    // ─── Fetch on period/page change ────────────────────────────────────────
    useEffect(() => {
        const token = ++requestTokenRef.current;

        // Clear stale data immediately so the user never sees the previous
        // period's numbers mixing with the new period's loader.
        setData(null);
        setError(null);
        setLoading(true);

        const load = async () => {
            try {
                const res = await api.get("/staff/handled-summary", {
                    params: {
                        period,
                        page,
                        per_page: perPage,
                        ...(staffId !== null ? { staff_id: staffId } : {}),
                    },
                });

                // Drop the response if a newer request already started.
                if (token !== requestTokenRef.current) return;

                setData(res.data);
                setStaffs(res.data.staffs ?? []);
                setActiveStaff(res.data.staff ?? null);
                setViewerId(res.data.viewer_id ?? null);
            } catch (err: any) {
                if (token !== requestTokenRef.current) return;

                console.error(err);
                const message =
                    err.response?.data?.message ||
                    "Failed to load your summary.";
                setError(message);
                toast.error(message);
            } finally {
                if (token === requestTokenRef.current) {
                    setLoading(false);
                }
            }
        };

        load();
    }, [period, page, perPage, staffId]);

    // ─── Handlers ───────────────────────────────────────────────────────────
    const handlePeriodChange = (p: Period) => {
        // Guard: only act if something actually changes.
        if (p === period && page === 1) return;

        // Reset page first, then period. React batches these into one render,
        // so the effect fires once with both new values.
        setPage(1);
        setPeriod(p);
    };

    const handlePageChange = (nextPage: number) => {
        if (!data) return;
        if (nextPage === page) return;
        if (nextPage < 1 || nextPage > data.pagination.last_page) return;
        setPage(nextPage);
    };

    const handlePerPageChange = (value: number) => {
        if (value === perPage) return;
        setPage(1);
        setPerPage(value);
    };

    const handleStaffChange = (id: number) => {
        if (id === (staffId ?? activeStaff?.id)) return;
        setPage(1);
        setStaffId(id);
    };

    const isOwn = !activeStaff || activeStaff.id === viewerId;
    const selectedStaffValue = String(staffId ?? activeStaff?.id ?? "");

    const showEmpty = !loading && (!data || data.recent.length === 0);

    return (
        <div className="mx-auto max-w-7xl select-none space-y-5 p-6">
            {/* ─── Page Header ──────────────────────────────────────────── */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-xl font-bold text-slate-900">
                        Handled Summary
                    </h1>
                    <p className="text-xs text-slate-500">
                        {isOwn
                            ? "Bookings and payments you received."
                            : `Bookings and payments received by ${activeStaff?.name}.`}
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Handled by
                    </span>
                    <Select
                        value={selectedStaffValue}
                        onValueChange={(v) => handleStaffChange(Number(v))}
                        disabled={staffs.length === 0}
                    >
                        <SelectTrigger
                            className={`${selectTriggerCls} !h-10 !w-[260px] !text-sm`}
                        >
                            <SelectValue placeholder="Loading staff..." />
                        </SelectTrigger>
                        <SelectContent className={selectContentCls}>
                            {staffs.map((st) => (
                                <SelectItem
                                    key={st.id}
                                    value={String(st.id)}
                                    className={selectItemCls}
                                >
                                    <span className="flex items-center gap-2">
                                        <StaffAvatar name={st.name} src={st.avatar} />
                                        <span className="truncate">
                                            {st.name}
                                            {st.id === viewerId ? " (You)" : ""}
                                        </span>
                                    </span>
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {error && (
                <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
                    <AlertCircle className="mt-0.5 size-4 shrink-0" />
                    <span>{error}</span>
                </div>
            )}

            {/* ─── Stats + Breakdown (skeleton during any fetch) ────────── */}
            {loading ? (
                <SummarySkeleton />
            ) : data ? (
                <>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
                        <StatCard
                            icon={CalendarCheck}
                            tone="slate"
                            label="Bookings Handled"
                            value={String(data.bookings_handled)}
                            note={`${data.payments_count} payment${
                                data.payments_count === 1 ? "" : "s"
                            } received`}
                        />
                        <StatCard
                            icon={Banknote}
                            tone="emerald"
                            label="Cash Payments"
                            value={moneyCompact(data.cash.total)}
                            valueClass="text-emerald-600"
                            note={`${data.cash.count} transaction${
                                data.cash.count === 1 ? "" : "s"
                            }`}
                        />
                        <StatCard
                            icon={Smartphone}
                            tone="sky"
                            label="Online Payments"
                            value={moneyCompact(data.online.total)}
                            valueClass="text-emerald-600"
                            note={`${data.online.count} transaction${
                                data.online.count === 1 ? "" : "s"
                            }`}
                        />
                        <StatCard
                            icon={Undo2}
                            tone="red"
                            label="Refunds Processed"
                            value={moneyCompact(data.refunds.total)}
                            valueClass="text-red-600"
                            note={`${data.refunds.count} refund${
                                data.refunds.count === 1 ? "" : "s"
                            }`}
                        />
                        <StatCard
                            icon={Wallet}
                            tone="emerald"
                            label="Total Collected"
                            value={moneyCompact(data.total_collected)}
                            valueClass="text-emerald-600"
                            note="Before refunds"
                        />
                    </div>

                    <div className={`${CARD} overflow-hidden`}>
                        <div className={CARD_HEADER}>
                            <h2 className={CARD_TITLE}>Payment Breakdown</h2>
                        </div>

                        <div className="divide-y divide-slate-100">
                            <BreakdownRow
                                icon={Banknote}
                                label="Cash"
                                item={data.cash}
                            />
                            <BreakdownRow
                                icon={QrCode}
                                label="QR Ph"
                                item={data.online.qrph}
                            />
                        </div>
                    </div>
                </>
            ) : null}

            {/* ─── Recent Payments Table (always mounted so the filter stays) */}
            <div className={`${CARD} overflow-hidden`}>
                <div
                    className={`${CARD_HEADER} flex flex-wrap items-center gap-3`}
                >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                        <h2 className={CARD_TITLE}>Recent Payments</h2>
                        {data && (
                            <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                {data.pagination.total} total
                            </span>
                        )}
                    </div>

                    <Select
                        value={period}
                        onValueChange={(v) => handlePeriodChange(v as Period)}
                    >
                        <SelectTrigger className={selectTriggerCls}>
                            <SelectValue placeholder="Period" />
                        </SelectTrigger>
                        <SelectContent className={selectContentCls}>
                            {PERIODS.map((p) => (
                                <SelectItem
                                    key={p.value}
                                    value={p.value}
                                    className={selectItemCls}
                                >
                                    {p.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                        <thead className="bg-slate-100/70">
                            <tr className="border-b border-slate-200">
                                <th className={`${TH} text-left`}>Receipt</th>
                                <th className={`${TH} text-left`}>Booking</th>
                                <th className={`${TH} text-center`}>Method</th>
                                <th className={`${TH} text-left`}>Date</th>
                                <th className={`${TH} text-right`}>Amount</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {loading ? (
                                Array.from({ length: perPage > 10 ? 8 : 5 }).map(
                                    (_, r) => (
                                        <tr key={r}>
                                            {Array.from({ length: 5 }).map(
                                                (_, c) => (
                                                    <td
                                                        key={c}
                                                        className="px-4 py-3.5"
                                                    >
                                                        <Skeleton
                                                            className={`h-4 ${
                                                                c === 2
                                                                    ? "mx-auto w-16 rounded-full"
                                                                    : c === 4
                                                                      ? "ml-auto w-20"
                                                                      : "w-24"
                                                            }`}
                                                        />
                                                    </td>
                                                ),
                                            )}
                                        </tr>
                                    ),
                                )
                            ) : showEmpty ? (
                                <tr>
                                    <td colSpan={5}>
                                        <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
                                            <div className="flex size-10 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                                                <Inbox className="size-5" />
                                            </div>
                                            <p className="text-sm font-semibold text-slate-700">
                                                No payments yet
                                            </p>
                                            <p className="text-xs text-slate-500">
                                                No payments received for this
                                                period.
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                data!.recent.map((p, idx) => (
                                    <tr
                                        key={p.id}
                                        className="animate-in fade-in slide-in-from-left-2 fill-mode-backwards duration-300 transition-colors hover:bg-emerald-50/40"
                                        style={{
                                            animationDelay: `${idx * 40}ms`,
                                        }}
                                    >
                                        <td className="whitespace-nowrap px-4 py-3">
                                            <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] font-semibold text-slate-700">
                                                {p.receipt_number ?? "—"}
                                            </span>
                                        </td>

                                        <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-900">
                                            {p.booking_reference ?? "—"}
                                        </td>

                                        <td className="px-4 py-3 text-center">
                                            <span
                                                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                                    p.payment_method === "cash"
                                                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                                        : "border-slate-200 bg-slate-50 text-slate-600"
                                                }`}
                                            >
                                                {METHOD_LABELS[
                                                    p.payment_method
                                                ] ?? p.payment_method}
                                            </span>
                                        </td>

                                        <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                                            {new Date(
                                                p.payment_date,
                                            ).toLocaleString("en-PH", {
                                                month: "short",
                                                day: "numeric",
                                                year: "numeric",
                                                hour: "numeric",
                                                minute: "2-digit",
                                                hour12: true,
                                            })}
                                        </td>

                                        <td className="whitespace-nowrap px-4 py-3 text-right">
                                            <span className="text-sm font-bold tabular-nums text-emerald-600">
                                                {money(p.amount)}
                                            </span>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                {data && data.pagination.total > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/40 px-5 py-3">
                        <p className="text-xs text-slate-500">
                            Showing{" "}
                            <span className="font-semibold text-slate-700">
                                {data.pagination.from ?? 0}
                            </span>
                            –
                            <span className="font-semibold text-slate-700">
                                {data.pagination.to ?? 0}
                            </span>{" "}
                            of{" "}
                            <span className="font-semibold text-slate-700">
                                {data.pagination.total}
                            </span>{" "}
                            records · Page{" "}
                            <span className="font-semibold text-slate-700">
                                {data.pagination.current_page}
                            </span>{" "}
                            of{" "}
                            <span className="font-semibold text-slate-700">
                                {data.pagination.last_page}
                            </span>
                        </p>

                        <div className="flex items-center gap-2">
                            <Select
                                value={String(perPage)}
                                onValueChange={(v) =>
                                    handlePerPageChange(Number(v))
                                }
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
                                onClick={() => handlePageChange(page - 1)}
                                disabled={page <= 1}
                                className={pageBtnCls}
                            >
                                <ChevronLeft className="size-3.5" />
                                Prev
                            </button>
                            <span className="flex h-8 min-w-8 items-center justify-center rounded-lg bg-emerald-600 px-2 text-xs font-semibold tabular-nums text-white">
                                {data.pagination.current_page}
                            </span>
                            <button
                                type="button"
                                onClick={() => handlePageChange(page + 1)}
                                disabled={page >= data.pagination.last_page}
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

/* ─── Staff Avatar ─────────────────────────────────────────────────── */
function StaffAvatar({
    name,
    src,
    size = "size-7",
}: {
    name: string;
    src?: string | null;
    size?: string;
}) {
    const [failed, setFailed] = useState(false);

    // Reset the error flag if the image URL changes
    useEffect(() => {
        setFailed(false);
    }, [src]);

    if (src && !failed) {
        return (
            <img
                src={src}
                alt={name}
                onError={() => setFailed(true)}
                className={`${size} shrink-0 rounded-full object-cover ring-1 ring-slate-200`}
            />
        );
    }

    const initials =
        name
            .split(" ")
            .filter(Boolean)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase())
            .join("") || "?";

    return (
        <span
            className={`${size} flex shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-700`}
        >
            {initials}
        </span>
    );
}

/* ─── Stat Card ────────────────────────────────────────────────────── */
const TONES = {
    emerald: "bg-emerald-50 text-emerald-600",
    sky: "bg-sky-50 text-sky-600",
    red: "bg-red-50 text-red-600",
    slate: "bg-slate-100 text-slate-600",
} as const;

function StatCard({
    icon: Icon,
    tone,
    label,
    value,
    note,
    valueClass = "text-slate-900",
}: {
    icon: LucideIcon;
    tone: keyof typeof TONES;
    label: string;
    value: string;
    note: string;
    valueClass?: string;
}) {
    return (
        <div className={`${CARD} flex items-center gap-3.5 px-4 py-4`}>
            <div
                className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${TONES[tone]}`}
            >
                <Icon className="size-5" />
            </div>
            <div className="flex min-w-0 flex-col gap-1">
                <p className="text-[10px] font-semibold uppercase leading-none tracking-wide text-slate-500">
                    {label}
                </p>
                <p
                    className={`truncate text-xl font-bold leading-tight tabular-nums ${valueClass}`}
                >
                    {value}
                </p>
                <p className="text-[11px] leading-none text-slate-500">
                    {note}
                </p>
            </div>
        </div>
    );
}

/* ─── Breakdown Row ────────────────────────────────────────────────── */
function BreakdownRow({
    icon: Icon,
    label,
    item,
}: {
    icon: LucideIcon;
    label: string;
    item: MethodTotal;
}) {
    return (
        <div className="grid grid-cols-[auto_1fr_auto_auto] items-center gap-4 px-5 py-3 transition-colors hover:bg-emerald-50/40">
            <div className="flex size-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                <Icon className="size-4" />
            </div>

            <span className="text-sm font-semibold text-slate-900">
                {label}
            </span>

            <span className="whitespace-nowrap text-xs text-slate-500">
                {item.count} transaction{item.count === 1 ? "" : "s"}
            </span>

            <span className="w-28 text-right text-sm font-bold tabular-nums text-emerald-600">
                {money(item.total)}
            </span>
        </div>
    );
}

/* ─── Summary Skeleton (stats + breakdown) ─────────────────────────── */
function SummarySkeleton() {
    return (
        <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
                {Array.from({ length: 5 }).map((_, i) => (
                    <div
                        key={i}
                        className={`${CARD} flex items-center gap-3.5 px-4 py-4`}
                    >
                        <Skeleton className="size-10 shrink-0 rounded-xl" />
                        <div className="flex-1 space-y-2">
                            <Skeleton className="h-2.5 w-20" />
                            <Skeleton className="h-6 w-24" />
                            <Skeleton className="h-2.5 w-28" />
                        </div>
                    </div>
                ))}
            </div>

            <div className={`${CARD} overflow-hidden`}>
                <div className={CARD_HEADER}>
                    <Skeleton className="h-4 w-40" />
                </div>
                <div className="divide-y divide-slate-100">
                    {Array.from({ length: 2 }).map((_, i) => (
                        <div
                            key={i}
                            className="flex items-center gap-4 px-5 py-3"
                        >
                            <Skeleton className="size-8 rounded-lg" />
                            <Skeleton className="h-4 w-20" />
                            <Skeleton className="ml-auto h-3 w-24" />
                            <Skeleton className="h-4 w-24" />
                        </div>
                    ))}
                </div>
            </div>
        </>
    );
}