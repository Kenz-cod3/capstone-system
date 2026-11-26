import { useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
    Banknote,
    ChevronLeft,
    ChevronRight,
    Search,
    User,
    Users,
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

// ─── INTERFACE DEFINITIONS ──────────────────────────────────────────────────────
interface Payment {
    id: number;
    amount: number;
    receiver?: {
        first_name?: string;
        last_name?: string;
    };
}

interface StaffCashSummary {
    staff: string;
    total_cash: number;
    transactions: number;
}

interface Shift {
    id: number;
    shift_number: string;
    opened_at: string;
    closed_at?: string | null;
    expected_cash?: number;
    starting_cash?: number;
    payments_handled?: number;
    handled_bookings?: number;
    staff_name?: string;
    has_active_shift?: boolean;
    has_shift?: boolean;
}

interface PaginatedShiftsResponse {
    current_page: number;
    data: Shift[];
    total: number;
    per_page: number;
    last_page: number;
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

const PER_PAGE_OPTIONS = ["10", "20", "50", "100"];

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

const fullName = (
    user?: { first_name?: string; last_name?: string } | null,
): string => {
    const name = `${user?.first_name || ""} ${user?.last_name || ""}`.trim();
    return name || "—";
};

const errMsg = (e: any, fallback = "Something went wrong"): string => {
    const data = e?.response?.data;
    if (data?.errors) {
        const first = Object.values(data.errors)[0];
        if (Array.isArray(first) && first[0]) return String(first[0]);
    }
    return data?.message || fallback;
};

// ─── PURE CALCULATIONS (SAME BUSINESS RULES AS BEFORE) ──────────────────────────
const calculateTotals = (data: Payment[]): number =>
    data.reduce((sum, payment) => sum + Number(payment.amount), 0);

const calculateStaffSummary = (data: Payment[]): StaffCashSummary[] => {
    const grouped: Record<string, StaffCashSummary> = {};

    data.forEach((payment) => {
        if (!payment.receiver) {
            return;
        }

        const staffName = fullName(payment.receiver);

        if (!grouped[staffName]) {
            grouped[staffName] = {
                staff: staffName,
                total_cash: 0,
                transactions: 0,
            };
        }

        grouped[staffName].total_cash += Number(payment.amount);
        grouped[staffName].transactions += 1;
    });

    return Object.values(grouped);
};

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
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    {label}
                </p>
                <p className="truncate text-lg font-bold tabular-nums text-slate-900">
                    {value}
                </p>
                <p className="text-[11px] text-slate-500">{sub}</p>
            </div>
        </div>
    );
}

function StatusBadge({ closed }: { closed: boolean }) {
    return closed ? (
        <span
            className={`${badgeBase} border-slate-200 bg-slate-100 text-slate-600`}
        >
            Closed
        </span>
    ) : (
        <span
            className={`${badgeBase} border-emerald-200 bg-emerald-50 text-emerald-700`}
        >
            Active
        </span>
    );
}

// ─── MAIN COMPONENT ─────────────────────────────────────────────────────────────
export default function CashManagement() {
    const role = localStorage.getItem("role")?.trim().toLowerCase();
    const isStaff = role === "staff";
    const isAdmin = role === "admin";

    // ─── FILTER / PAGINATION STATE ───────────────────────────────────────────────
    const [search, setSearch] = useState<string>("");
    const [debouncedSearch, setDebouncedSearch] = useState<string>("");
    const [status, setStatus] = useState<string>("all");
    const [page, setPage] = useState<number>(1);
    const [perPage, setPerPage] = useState<number>(10);

    // Debounce search (400ms) and reset to page 1
    useEffect(() => {
        const t = setTimeout(() => {
            setDebouncedSearch(search.trim());
            setPage(1);
        }, 400);
        return () => clearTimeout(t);
    }, [search]);

    // ─── FETCH ALL PAYMENTS ──────────────────────────────────────────────────────
    const paymentsQuery = useQuery({
        queryKey: ["cash-payments"],
        queryFn: async () => {
            const response = await api.get("/booking-payments");
            return (response.data || []) as Payment[];
        },
    });

    // ─── FETCH CURRENT SHIFT (STAFF) ─────────────────────────────────────────────
    const currentShiftQuery = useQuery({
        queryKey: ["cash-current-shift"],
        enabled: isStaff,
        queryFn: async (): Promise<Shift | null> => {
            try {
                const response = await api.get("/shift/current");
                const shiftData = response.data?.data || response.data;

                // Laging 200 na ang backend ngayon; gamitin ang has_active_shift flag
                return shiftData?.has_shift || shiftData?.has_active_shift
                    ? (shiftData as Shift)
                    : null;
            } catch (error: any) {
                if (error?.response?.status !== 403) {
                    console.error(error);
                }
                return null;
            }
        },
    });

    // ─── FETCH ALL SHIFTS WITH PAGINATION (ADMIN) ────────────────────────────────
    const shiftsQuery = useQuery({
        queryKey: ["cash-shifts", page, perPage, status, debouncedSearch],
        enabled: isAdmin,
        placeholderData: keepPreviousData,
        queryFn: async () => {
            const params: Record<string, string | number> = {
                page,
                per_page: perPage,
            };
            if (debouncedSearch) params.search = debouncedSearch;
            if (status !== "all") params.status = status;

            const response = await api.get("/shifts", { params });
            return response.data as PaginatedShiftsResponse;
        },
    });

    // ─── ERROR TOASTS ────────────────────────────────────────────────────────────
    // ─── ACTIVE SHIFTS (ADMIN) — independent of the table's filters/page ─────────
    const activeShiftsQuery = useQuery({
        queryKey: ["cash-active-shifts"],
        enabled: isAdmin,
        queryFn: async () => {
            const response = await api.get("/shifts", {
                params: { status: "active", per_page: 100 },
            });
            return response.data as PaginatedShiftsResponse;
        },
    });

    useEffect(() => {
        if (paymentsQuery.error) {
            console.error(paymentsQuery.error);
            toast.error(
                errMsg(paymentsQuery.error, "Failed to load cash management"),
            );
        }
    }, [paymentsQuery.error]);

    useEffect(() => {
        if (shiftsQuery.error) {
            console.error(shiftsQuery.error);
            toast.error(errMsg(shiftsQuery.error, "Failed to load shift records"));
        }
    }, [shiftsQuery.error]);

    // ─── DERIVED VALUES ──────────────────────────────────────────────────────────
    const payments = useMemo(
        () => paymentsQuery.data ?? [],
        [paymentsQuery.data],
    );
    const totalIncome = useMemo(() => calculateTotals(payments), [payments]);
    const staffSummary = useMemo(
        () => calculateStaffSummary(payments),
        [payments],
    );

    const shiftsData = shiftsQuery.data;
    const allShifts = useMemo(() => shiftsData?.data ?? [], [shiftsData]);
    const totalShifts = shiftsData?.total ?? 0;
    const lastPage = shiftsData?.last_page ?? 1;
    const currentPage = shiftsData?.current_page ?? page;

    const currentShift = currentShiftQuery.data ?? null;
    const uniqueStaffCount = staffSummary.length;
    const activeShifts = useMemo(
        () =>
            (activeShiftsQuery.data?.data ?? []).filter(
                (shift) => !shift.closed_at,
            ),
        [activeShiftsQuery.data],
    );

    const expectedCashValue =
        role === "admin"
            ? activeShifts.reduce(
                  (sum, shift) => sum + Number(shift.expected_cash || 0),
                  0,
              )
            : Number(currentShift?.expected_cash || 0);

    const expectedCashSub =
        role === "admin"
            ? `${activeShifts.length} active shift(s)`
            : currentShift?.id
              ? `Shift #${currentShift.id}`
              : "No active shift";

    const from = totalShifts === 0 ? 0 : (currentPage - 1) * perPage + 1;
    const to = Math.min(from + allShifts.length - 1, totalShifts);

    const cardsLoading =
        paymentsQuery.isLoading ||
        (isAdmin && activeShiftsQuery.isLoading) ||
        (isStaff && currentShiftQuery.isLoading);

    // ─── HANDLERS ────────────────────────────────────────────────────────────────
    const handleStatusChange = (value: string) => {
        setStatus(value);
        setPage(1);
    };

    const handlePerPageChange = (value: string) => {
        setPerPage(Number(value));
        setPage(1);
    };

    // ─── RENDER COMPONENT ────────────────────────────────────────────────────────
    return (
        <div className="mx-auto max-w-7xl">
            {/* ─── TITLE BAR ───────────────────────────────────────────────── */}
            <div className="mb-4">
                <h1 className="text-xl font-bold text-slate-900">
                    Cash Collections
                </h1>
                <p className="text-xs text-slate-500">
                    Monitor cashier shifts and cash accountability
                </p>
            </div>

            {/* ─── SUMMARY CARDS ───────────────────────────────────────────── */}
            <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {cardsLoading ? (
                    Array.from({ length: 3 }).map((_, i) => (
                        <Skeleton
                            key={i}
                            className="h-[90px] rounded-xl bg-slate-200"
                        />
                    ))
                ) : (
                    <>
                        <StatCard
                            icon={<Wallet className="size-5" />}
                            tone="emerald"
                            label="Total Income"
                            value={peso(totalIncome)}
                            sub={`${payments.length} transaction(s)`}
                        />
                        <StatCard
                            icon={<Users className="size-5" />}
                            tone="blue"
                            label="Active Staff"
                            value={String(uniqueStaffCount)}
                            sub="Staff with collections"
                        />
                        <StatCard
                            icon={<Banknote className="size-5" />}
                            tone="emerald"
                            label="Should Have"
                            value={peso(expectedCashValue)}
                            sub={expectedCashSub}
                        />
                    </>
                )}
            </div>

            {/* ─── STAFF COLLECTION SUMMARY + SHIFT MONITORING ─────────────── */}
            <div className="mb-4 grid gap-4 lg:grid-cols-2">
                {/* STAFF COLLECTION SUMMARY */}
                <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50/60 px-5 py-3">
                        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
                            Staff Collection Summary
                        </h2>
                        <p className="truncate text-xs text-slate-500">
                            Cash collected per staff
                        </p>
                    </div>

                    <div className="max-h-[22rem] flex-1 space-y-2 overflow-y-auto p-4">
                        {paymentsQuery.isLoading ? (
                            Array.from({ length: 3 }).map((_, i) => (
                                <Skeleton
                                    key={i}
                                    className="h-14 w-full rounded-xl bg-slate-200"
                                />
                            ))
                        ) : staffSummary.length === 0 ? (
                            <div className="py-10 text-center">
                                <p className="text-xs font-semibold text-slate-600">
                                    No collections found
                                </p>
                            </div>
                        ) : (
                            staffSummary.map((staff) => (
                                <div
                                    key={staff.staff}
                                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-3"
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="flex size-8 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                                            <User className="size-3.5" />
                                        </div>
                                        <div>
                                            <p className="text-xs font-semibold text-slate-900">
                                                {staff.staff}
                                            </p>
                                            <p className="text-[11px] text-slate-500">
                                                {staff.transactions}{" "}
                                                transaction(s)
                                            </p>
                                        </div>
                                    </div>
                                    <p className="text-sm font-bold tabular-nums text-emerald-700">
                                        {peso(staff.total_cash)}
                                    </p>
                                </div>
                            ))
                        )}
                    </div>
                </div>

                {/* ACTIVE SHIFT MONITORING */}
                <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50/60 px-5 py-3">
                        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
                            Staff Shift Monitoring
                        </h2>
                        <p className="truncate text-xs text-slate-500">
                            Shifts that are still open
                        </p>
                    </div>

                    <div className="max-h-[22rem] flex-1 space-y-2 overflow-y-auto p-4">
                        {activeShiftsQuery.isLoading ? (
                            Array.from({ length: 3 }).map((_, i) => (
                                <Skeleton
                                    key={i}
                                    className="h-14 w-full rounded-xl bg-slate-200"
                                />
                            ))
                        ) : activeShifts.length === 0 ? (
                            <div className="py-10 text-center">
                                <p className="text-xs font-semibold text-slate-600">
                                    No active shifts right now
                                </p>
                            </div>
                        ) : (
                            activeShifts.map((shift) => (
                                <div
                                    key={shift.id}
                                    className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-3"
                                >
                                    <div>
                                        <p className="text-xs font-semibold text-slate-900">
                                            {shift.staff_name || "—"}
                                        </p>
                                        <p className="text-[11px] text-slate-500">
                                            Opened: {formatDate(shift.opened_at)}
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-sm font-bold tabular-nums text-emerald-700">
                                            {peso(shift.expected_cash)}
                                        </p>
                                        <StatusBadge closed={false} />
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>

            {/* ─── SHIFT RECORDS TABLE CARD ────────────────────────────────── */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                {/* BANNER */}
                <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50/60 px-5 py-3">
                    <div className="min-w-0 flex-1">
                        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
                            Staff Shift Records
                        </h2>
                        <p className="truncate text-xs text-slate-500">
                            Every shift opened by your cashiers
                        </p>
                    </div>

                    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                        <div className="relative w-full sm:w-64">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search staff or shift no..."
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

                        <Select value={status} onValueChange={handleStatusChange}>
                            <SelectTrigger className={selectTriggerCls}>
                                <SelectValue placeholder="All Status" />
                            </SelectTrigger>
                            <SelectContent className={selectContentCls}>
                                <SelectItem value="all" className={selectItemCls}>
                                    All Status
                                </SelectItem>
                                <SelectItem
                                    value="active"
                                    className={selectItemCls}
                                >
                                    Active
                                </SelectItem>
                                <SelectItem
                                    value="closed"
                                    className={selectItemCls}
                                >
                                    Closed
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                {/* TABLE */}
                <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                        <thead className="bg-slate-100/70">
                            <tr className="border-b border-slate-200">
                                <th className={`${thCls} text-left`}>Staff</th>
                                <th className={`${thCls} text-left`}>
                                    Shift No.
                                </th>
                                <th className={`${thCls} text-left`}>Opened</th>
                                <th className={`${thCls} text-left`}>Closed</th>
                                <th className={`${thCls} text-right`}>
                                    Starting Cash
                                </th>
                                <th className={`${thCls} text-right`}>
                                    Payments Handled
                                </th>
                                <th className={`${thCls} text-right`}>
                                    Should Have
                                </th>
                                <th className={`${thCls} text-center`}>
                                    Status
                                </th>
                            </tr>
                        </thead>
                        <tbody
                            className={
                                shiftsQuery.isPlaceholderData ? "opacity-60" : ""
                            }
                        >
                            {shiftsQuery.isLoading ? (
                                Array.from({ length: 5 }).map((_, r) => (
                                    <tr
                                        key={r}
                                        className="border-b border-slate-100"
                                    >
                                        {Array.from({ length: 8 }).map(
                                            (_, c) => (
                                                <td key={c} className="px-3 py-3">
                                                    <Skeleton className="h-4 w-16 bg-slate-200" />
                                                </td>
                                            ),
                                        )}
                                    </tr>
                                ))
                            ) : allShifts.length === 0 ? (
                                <tr>
                                    <td colSpan={8}>
                                        <div className="py-16 text-center">
                                            <p className="font-semibold text-slate-600">
                                                {debouncedSearch
                                                    ? `No shifts match "${debouncedSearch}"`
                                                    : "No shifts found"}
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                allShifts.map((shift) => (
                                    <tr
                                        key={shift.id}
                                        className="border-b border-slate-100 hover:bg-emerald-50/40"
                                    >
                                        <td className="px-3 py-3 font-medium text-slate-900">
                                            {shift.staff_name || "—"}
                                        </td>
                                        <td className="px-3 py-3 text-slate-600">
                                            {shift.shift_number}
                                        </td>
                                        <td className="px-3 py-3 text-slate-600">
                                            {formatDate(shift.opened_at)}
                                        </td>
                                        <td className="px-3 py-3 text-slate-600">
                                            {formatDate(shift.closed_at)}
                                        </td>
                                        <td className="px-3 py-3 text-right font-semibold tabular-nums text-slate-700">
                                            {peso(shift.starting_cash)}
                                        </td>
                                        <td className="px-3 py-3 text-right font-semibold tabular-nums text-blue-700">
                                            {peso(shift.payments_handled)}
                                        </td>
                                        <td className="px-3 py-3 text-right font-bold tabular-nums text-emerald-700">
                                            {peso(shift.expected_cash)}
                                        </td>
                                        <td className="px-3 py-3 text-center">
                                            <StatusBadge
                                                closed={!!shift.closed_at}
                                            />
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* FOOTER PAGINATION */}
                {totalShifts > 0 && (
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
                                {totalShifts}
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
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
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