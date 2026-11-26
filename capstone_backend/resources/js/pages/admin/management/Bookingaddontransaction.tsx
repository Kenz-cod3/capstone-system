import { Fragment, useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
    ChevronLeft,
    ChevronRight,
    Layers,
    Package,
    Receipt,
    Search,
    Wallet,
    X,
} from "lucide-react";

import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

import api from "@/services/api";

// ─── INTERFACES ─────────────────────────────────────────────────────────────────
interface AddOnTransactionRow {
    id: number;
    booking_id: number | null;
    booking_reference: string;
    guest: string;
    booking_type: string; // "Online" | "Walk-in"
    room_number: string;
    room_type: string;
    room_status: string;
    add_on_name: string;
    price: number;
    quantity: number;
    subtotal: number;
    date: string | null;
}

interface Summary {
    total_records: number;
    total_quantity: number;
    total_revenue: number;
}

interface AddOnTransactionsResult {
    data: AddOnTransactionRow[];
    summary: Summary;
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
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

const badgeBase =
    "inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize";
const thCls =
    "px-3 py-3 text-[10px] font-semibold uppercase tracking-wide text-slate-500";
const pageBtnCls =
    "inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";
const labelCls =
    "text-[10px] font-semibold uppercase tracking-wide text-slate-500";

const PER_PAGE_OPTIONS = ["10", "20", "50", "100"];

const TYPE_OPTIONS = [
    { value: "all", label: "All Types" },
    { value: "online", label: "Online" },
    { value: "walk_in", label: "Walk-in" },
];

const COLUMNS = [
    { label: "Booking Ref", align: "text-left" },
    { label: "Guest", align: "text-left" },
    { label: "Room", align: "text-left" },
    { label: "Add-on", align: "text-left" },
    { label: "Price", align: "text-right" },
    { label: "Qty", align: "text-center" },
    { label: "Subtotal", align: "text-right" },
    { label: "Date", align: "text-left" },
];
// chevron column + data columns
const COL_COUNT = COLUMNS.length + 1;

const bookingTypeStyle: Record<string, string> = {
    Online: "border-emerald-200 bg-emerald-50 text-emerald-700",
    "Walk-in": "border-yellow-200 bg-yellow-50 text-yellow-700",
};

const roomStatusStyle: Record<string, string> = {
    checked_in: "border-blue-200 bg-blue-50 text-blue-700",
    checked_out: "border-slate-200 bg-slate-100 text-slate-600",
    refunded: "border-red-200 bg-red-50 text-red-700",
    cancelled: "border-red-200 bg-red-50 text-red-700",
    pending: "border-yellow-200 bg-yellow-50 text-yellow-700",
    confirmed: "border-emerald-200 bg-emerald-50 text-emerald-700",
};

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

const errMsg = (e: any, fallback = "Something went wrong"): string => {
    const data = e?.response?.data;
    if (data?.errors) {
        const first = Object.values(data.errors)[0];
        if (Array.isArray(first) && first[0]) return String(first[0]);
    }
    return data?.message || fallback;
};

const EMPTY_SUMMARY: Summary = {
    total_records: 0,
    total_quantity: 0,
    total_revenue: 0,
};

const normalizeResult = (payload: any): AddOnTransactionsResult => ({
    data: payload?.data ?? [],
    summary: {
        total_records: Number(payload?.summary?.total_records ?? 0),
        total_quantity: Number(payload?.summary?.total_quantity ?? 0),
        total_revenue: Number(payload?.summary?.total_revenue ?? 0),
    },
    current_page: payload?.current_page ?? 1,
    last_page: Math.max(payload?.last_page ?? 1, 1),
    per_page: payload?.per_page ?? 10,
    total: payload?.total ?? 0,
});

// ─── SMALL UI PIECES ────────────────────────────────────────────────────────────
function StatCard({
    icon,
    tone,
    label,
    value,
    sub,
}: {
    icon: React.ReactNode;
    tone: "emerald" | "blue";
    label: string;
    value: string;
    sub: string;
}) {
    const toneCls =
        tone === "emerald"
            ? "bg-emerald-100 text-emerald-700"
            : "bg-blue-100 text-blue-700";

    return (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div
                className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${toneCls}`}
            >
                {icon}
            </div>
            <div className="min-w-0">
                <p className={labelCls}>{label}</p>
                <p className="truncate text-lg font-bold tabular-nums text-slate-900">
                    {value}
                </p>
                <p className="text-[11px] text-slate-500">{sub}</p>
            </div>
        </div>
    );
}

function DetailCard({
    title,
    children,
}: {
    title: string;
    children: React.ReactNode;
}) {
    return (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-2">
                <p className={labelCls}>{title}</p>
            </div>
            <div className="space-y-2 p-4">{children}</div>
        </div>
    );
}

function Row({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500">{label}</span>
            <span className="text-xs text-slate-800">{children}</span>
        </div>
    );
}

function TypeBadge({ type }: { type: string }) {
    return (
        <span
            className={`${badgeBase} ${
                bookingTypeStyle[type] ??
                "border-slate-200 bg-slate-100 text-slate-600"
            }`}
        >
            {type}
        </span>
    );
}

// ─── EXPANDED ROW CONTENT ───────────────────────────────────────────────────────
function AddOnDetail({ row }: { row: AddOnTransactionRow }) {
    return (
        <div className="space-y-3 p-4">
            {/* Key amounts */}
            <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <p className={labelCls}>Subtotal</p>
                    <p className="text-xl font-bold tabular-nums text-emerald-700">
                        {peso(row.subtotal)}
                    </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <p className={labelCls}>Price</p>
                    <p className="text-xl font-bold tabular-nums text-slate-900">
                        {peso(row.price)}
                    </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                    <p className={labelCls}>Quantity</p>
                    <p className="text-xl font-bold tabular-nums text-slate-900">
                        × {row.quantity}
                    </p>
                </div>
            </div>

            <div className="grid gap-3 lg:grid-cols-3">
                <DetailCard title="Booking">
                    <Row label="Reference">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                            {row.booking_reference}
                        </span>
                    </Row>
                    <Row label="Guest">
                        <span className="font-medium">{row.guest || "—"}</span>
                    </Row>
                    <Row label="Booking Type">
                        <TypeBadge type={row.booking_type} />
                    </Row>
                </DetailCard>

                <DetailCard title="Room">
                    <Row label="Room">
                        <span className="font-semibold text-slate-900">
                            {row.room_number}
                        </span>
                    </Row>
                    <Row label="Room Type">{row.room_type}</Row>
                    <Row label="Status">
                        <span
                            className={`${badgeBase} ${
                                roomStatusStyle[row.room_status] ??
                                "border-slate-200 bg-slate-100 text-slate-600"
                            }`}
                        >
                            {row.room_status?.replace(/_/g, " ")}
                        </span>
                    </Row>
                </DetailCard>

                <DetailCard title="Add-on">
                    <Row label="Item">
                        <span className="font-medium">{row.add_on_name}</span>
                    </Row>
                    <Row label="Price">
                        <span className="tabular-nums">{peso(row.price)}</span>
                    </Row>
                    <Row label="Quantity">
                        <span className="tabular-nums">× {row.quantity}</span>
                    </Row>
                    <div className="flex items-center justify-between border-t border-slate-200 pt-2">
                        <span className="text-xs font-semibold text-slate-800">
                            Subtotal
                        </span>
                        <span className="text-sm font-bold tabular-nums text-emerald-700">
                            {peso(row.subtotal)}
                        </span>
                    </div>
                    <Row label="Date">{formatDate(row.date)}</Row>
                </DetailCard>
            </div>
        </div>
    );
}

// ─── MAIN COMPONENT ─────────────────────────────────────────────────────────────
export default function AddOnTransactions() {
    const [search, setSearch] = useState<string>("");
    const [debouncedSearch, setDebouncedSearch] = useState<string>("");
    const [type, setType] = useState<string>("all");
    const [page, setPage] = useState<number>(1);
    const [perPage, setPerPage] = useState<number>(10);
    const [expandedId, setExpandedId] = useState<number | null>(null);

    // Debounce search (400ms), reset to page 1, collapse open rows
    useEffect(() => {
        const t = setTimeout(() => {
            setDebouncedSearch(search.trim());
            setPage(1);
            setExpandedId(null);
        }, 400);
        return () => clearTimeout(t);
    }, [search]);

    // ─── QUERY ───────────────────────────────────────────────────────────────────
    const query = useQuery({
        queryKey: ["addon-transactions", page, perPage, type, debouncedSearch],
        placeholderData: keepPreviousData,
        queryFn: async ({ signal }) => {
            const params: Record<string, string | number> = {
                page,
                per_page: perPage,
            };
            if (debouncedSearch) params.search = debouncedSearch;
            if (type !== "all") params.type = type;

            const res = await api.get("/booking-add-ons/transactions", {
                params,
                signal,
            });
            return normalizeResult(res.data);
        },
    });

    useEffect(() => {
        if (query.error) {
            console.error(query.error);
            toast.error(
                errMsg(query.error, "Failed to load add-on transactions."),
            );
        }
    }, [query.error]);

    // ─── DERIVED VALUES ──────────────────────────────────────────────────────────
    const result = query.data;
    const rows = useMemo(() => result?.data ?? [], [result]);
    const summary = result?.summary ?? EMPTY_SUMMARY;
    const total = result?.total ?? 0;
    const lastPage = result?.last_page ?? 1;
    const currentPage = result?.current_page ?? page;

    const pageAmount = useMemo(
        () => rows.reduce((sum, r) => sum + Number(r.subtotal || 0), 0),
        [rows],
    );

    const from = total === 0 ? 0 : (currentPage - 1) * perPage + 1;
    const to = Math.min(from + rows.length - 1, total);

    // ─── HANDLERS ────────────────────────────────────────────────────────────────
    const handleTypeChange = (value: string) => {
        setType(value);
        setPage(1);
        setExpandedId(null);
    };

    const handlePerPageChange = (value: string) => {
        setPerPage(Number(value));
        setPage(1);
        setExpandedId(null);
    };

    const goToPage = (p: number) => {
        setPage(p);
        setExpandedId(null);
    };

    // ─── RENDER ──────────────────────────────────────────────────────────────────
    return (
        <div className="mx-auto max-w-7xl">
            {/* ─── TITLE BAR ───────────────────────────────────────────────── */}
            <div className="mb-4">
                <h1 className="text-xl font-bold text-slate-900">
                    Add-on Transactions
                </h1>
                <p className="text-xs text-slate-500">
                    Click a row to view add-on details.
                </p>
            </div>

            {/* ─── SUMMARY CARDS ───────────────────────────────────────────── */}
            <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {query.isLoading ? (
                    Array.from({ length: 4 }).map((_, i) => (
                        <Skeleton
                            key={i}
                            className="h-[90px] rounded-xl bg-slate-200"
                        />
                    ))
                ) : (
                    <>
                        <StatCard
                            icon={<Receipt className="size-5" />}
                            tone="blue"
                            label="Total Records"
                            value={summary.total_records.toLocaleString()}
                            sub="All add-on charges"
                        />
                        <StatCard
                            icon={<Package className="size-5" />}
                            tone="blue"
                            label="Items Sold"
                            value={summary.total_quantity.toLocaleString()}
                            sub="Excludes cancelled / refunded"
                        />
                        <StatCard
                            icon={<Wallet className="size-5" />}
                            tone="emerald"
                            label="Add-on Revenue"
                            value={peso(summary.total_revenue)}
                            sub="Excludes cancelled / refunded"
                        />
                        <StatCard
                            icon={<Layers className="size-5" />}
                            tone="emerald"
                            label="Page Total"
                            value={peso(pageAmount)}
                            sub={`${rows.length} record(s) on this page`}
                        />
                    </>
                )}
            </div>

            {/* ─── TABLE CARD ──────────────────────────────────────────────── */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                {/* BANNER */}
                <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50/60 px-5 py-3">
                    <div className="min-w-0 flex-1">
                        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
                            Add-on History
                        </h2>
                        <p className="truncate text-xs text-slate-500">
                            Record of all add-ons charged to booked rooms
                        </p>
                    </div>

                    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                        <div className="relative w-full sm:w-64">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search ref, room, guest, add-on..."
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

                        <Select value={type} onValueChange={handleTypeChange}>
                            <SelectTrigger className={selectTriggerCls}>
                                <SelectValue placeholder="All Types" />
                            </SelectTrigger>
                            <SelectContent className={selectContentCls}>
                                {TYPE_OPTIONS.map((o) => (
                                    <SelectItem
                                        key={o.value}
                                        value={o.value}
                                        className={selectItemCls}
                                    >
                                        {o.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                {/* TABLE */}
                <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                        <thead className="bg-slate-100/70">
                            <tr className="border-b border-slate-200">
                                <th className="w-10 pl-3" />
                                {COLUMNS.map((c) => (
                                    <th
                                        key={c.label}
                                        className={`${thCls} ${c.align}`}
                                    >
                                        {c.label}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody
                            className={
                                query.isPlaceholderData ? "opacity-60" : ""
                            }
                        >
                            {query.isLoading ? (
                                Array.from({ length: 5 }).map((_, r) => (
                                    <tr
                                        key={r}
                                        className="border-b border-slate-100"
                                    >
                                        {Array.from({ length: COL_COUNT }).map(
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
                                    <td colSpan={COL_COUNT}>
                                        <div className="py-16 text-center">
                                            <p className="font-semibold text-slate-600">
                                                {debouncedSearch
                                                    ? `No add-on transactions match "${debouncedSearch}"`
                                                    : "No add-on transactions found"}
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                rows.map((r) => {
                                    const isOpen = expandedId === r.id;
                                    return (
                                        <Fragment key={r.id}>
                                            <tr
                                                onClick={() =>
                                                    setExpandedId(
                                                        isOpen ? null : r.id,
                                                    )
                                                }
                                                className="cursor-pointer border-b border-slate-100 transition-colors hover:bg-emerald-50/40"
                                            >
                                                <td className="w-10 pl-3">
                                                    {isOpen ? (
                                                        <ChevronLeft className="size-4 text-emerald-600" />
                                                    ) : (
                                                        <ChevronRight className="size-4 text-slate-400" />
                                                    )}
                                                </td>
                                                <td className="px-3 py-3">
                                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                                                        {r.booking_reference}
                                                    </span>
                                                </td>
                                                <td className="whitespace-nowrap px-3 py-3">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="font-medium text-slate-900">
                                                            {r.guest || "—"}
                                                        </span>
                                                        <span className="text-[10px] text-slate-400">
                                                            {r.booking_type}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="whitespace-nowrap px-3 py-3">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="font-semibold text-slate-900">
                                                            {r.room_number}
                                                        </span>
                                                        <span className="text-[10px] text-slate-400">
                                                            {r.room_type}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-800">
                                                    {r.add_on_name}
                                                </td>
                                                <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-slate-600">
                                                    {peso(r.price)}
                                                </td>
                                                <td className="px-3 py-3 text-center font-semibold tabular-nums text-slate-800">
                                                    × {r.quantity}
                                                </td>
                                                <td className="whitespace-nowrap px-3 py-3 text-right font-bold tabular-nums text-emerald-700">
                                                    {peso(r.subtotal)}
                                                </td>
                                                <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                                                    {formatDate(r.date)}
                                                </td>
                                            </tr>

                                            {isOpen && (
                                                <tr className="border-b border-slate-100 bg-slate-50/60">
                                                    <td
                                                        colSpan={COL_COUNT}
                                                        className="p-0"
                                                    >
                                                        <AddOnDetail row={r} />
                                                    </td>
                                                </tr>
                                            )}
                                        </Fragment>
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
                                    goToPage(Math.max(1, currentPage - 1))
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
                                    goToPage(Math.min(lastPage, currentPage + 1))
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