import { Fragment, useEffect, useState } from "react";
import { toast } from "sonner";
import {
    Loader2,
    Clock,
    CheckCircle2,
    AlertTriangle,
    Wallet,
    Search,
    X,
    ChevronRight,
    ChevronLeft,
} from "lucide-react";
import {
    keepPreviousData,
    useQuery,
    useQueryClient,
} from "@tanstack/react-query";
import api from "@/services/api";
import { Skeleton } from "@/components/ui/skeleton";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

const peso = (n: number | string | null | undefined) => {
    const num = Number(n || 0);
    const abs = Math.abs(num).toLocaleString("en-PH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
    return `${num < 0 ? "-" : ""}₱${abs}`;
};

const statusStyle: Record<string, string> = {
    pending: "bg-yellow-50 text-yellow-700 border-yellow-200",
    received: "bg-emerald-50 text-emerald-700 border-emerald-200",
    discrepancy: "bg-red-50 text-red-700 border-red-200",
};

const STATUS_OPTIONS = [
    { value: "all", label: "All Status" },
    { value: "pending", label: "Pending" },
    { value: "received", label: "Received" },
    { value: "discrepancy", label: "Discrepancy" },
] as const;

type Filter = (typeof STATUS_OPTIONS)[number]["value"];

const DEPARTMENTS = [
    { value: "inn", label: "Inn" },
    { value: "restaurant", label: "Restaurant" },
] as const;

type Department = (typeof DEPARTMENTS)[number]["value"];

/* Shared select styles */
const selectTriggerCls =
    "h-9 w-[140px] gap-2 rounded-lg !border !border-slate-200 !bg-white px-3 text-xs font-medium text-slate-700 shadow-sm outline-none transition-colors hover:!border-slate-300 hover:!bg-slate-50 focus:!border-emerald-500 focus:!ring-2 focus:!ring-emerald-500/20 focus-visible:!border-emerald-500 focus-visible:!ring-2 focus-visible:!ring-emerald-500/20 data-[state=open]:!border-emerald-500 data-[state=open]:!ring-2 data-[state=open]:!ring-emerald-500/20";

const selectContentCls =
    "rounded-lg border border-slate-200 bg-white p-1 shadow-md outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0";

const selectItemCls =
    "cursor-pointer rounded-md py-2 pl-2 pr-8 text-xs font-medium text-slate-700 focus:bg-emerald-50 focus:text-emerald-700 data-[state=checked]:font-semibold data-[state=checked]:text-emerald-700";

/* Input with soft shadow + emerald outline on focus */
const inputCls =
    "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 tabular-nums text-slate-800 shadow-sm outline-none transition-shadow placeholder:text-slate-400 hover:border-slate-300 focus:border-emerald-500 focus:shadow-[0_0_0_3px_rgba(16,185,129,0.15)] [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none";

const COLUMNS = [
    "",
    "Date",
    "Staff",
    "Shift",
    "Expected",
    "Counted",
    "Variance",
    "Remitted",
    "Float Kept",
    "Received",
    "Status",
];

type Summary = {
    pending: { count: number; amount: number };
    received: { count: number; amount: number };
    discrepancy: { count: number; amount: number };
    total_received: number;
};

const formatDate = (value?: string | null) => {
    if (!value) return "—";
    const d = new Date(value);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleString("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
    });
};

const fullName = (u: any) =>
    `${u?.first_name ?? ""} ${u?.last_name ?? ""}`.trim() || "—";

/* ───────────── Summary card ───────────── */
function StatCard({
    label,
    value,
    sub,
    icon: Icon,
    tone,
    active,
    onClick,
}: {
    label: string;
    value: string;
    sub: string;
    icon: React.ElementType;
    tone: "yellow" | "emerald" | "red" | "slate";
    active?: boolean;
    onClick?: () => void;
}) {
    const tones = {
        yellow: {
            icon: "bg-yellow-100 text-yellow-700",
            ring: "border-yellow-300 ring-1 ring-yellow-200",
        },
        emerald: {
            icon: "bg-emerald-100 text-emerald-700",
            ring: "border-emerald-300 ring-1 ring-emerald-200",
        },
        red: {
            icon: "bg-red-100 text-red-700",
            ring: "border-red-300 ring-1 ring-red-200",
        },
        slate: {
            icon: "bg-slate-100 text-slate-700",
            ring: "border-slate-300 ring-1 ring-slate-200",
        },
    }[tone];

    const Wrapper: any = onClick ? "button" : "div";

    return (
        <Wrapper
            onClick={onClick}
            className={`flex items-center gap-3 rounded-xl border bg-white p-4 text-left shadow-sm transition-all ${
                onClick ? "cursor-pointer hover:shadow-md" : ""
            } ${active ? tones.ring : "border-slate-200"}`}
        >
            <div
                className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${tones.icon}`}
            >
                <Icon className="size-5" />
            </div>
            <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    {label}
                </p>
                <p className="truncate text-lg font-bold tabular-nums text-slate-900">
                    {value}
                </p>
                <p className="truncate text-[11px] text-slate-500">{sub}</p>
            </div>
        </Wrapper>
    );
}

/* ───────────── Small read-only remark box ───────────── */
function RemarkBox({ label, value }: { label: string; value?: string | null }) {
    return (
        <div>
            <p className="mb-1 text-[11px] font-semibold text-slate-500">
                {label}
            </p>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
                {value || <span className="text-slate-400">No remarks</span>}
            </div>
        </div>
    );
}

export default function AdminRemittances() {
    const queryClient = useQueryClient();
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [filter, setFilter] = useState<Filter>("all");
    const [department, setDepartment] = useState<Department>("inn");

    // search (searchInput = what's typed, search = debounced value sent to API)
    const [searchInput, setSearchInput] = useState("");
    const [search, setSearch] = useState("");

    // expanded row + receive form (one row open at a time)
    const [expandedId, setExpandedId] = useState<number | null>(null);
    const [received, setReceived] = useState("");
    const [remarks, setRemarks] = useState("");
    const [submitting, setSubmitting] = useState(false);

    // Debounce the search box
    useEffect(() => {
        const t = setTimeout(() => {
            setSearch(searchInput.trim());
            setPage(1);
            setExpandedId(null);
        }, 400);
        return () => clearTimeout(t);
    }, [searchInput]);

    // ── TanStack Queries ──────────────────────────────────────

    // 1. Summary Query
    const { data: summary, isLoading: summaryLoading } = useQuery({
        queryKey: ["remittances", "summary", { department }],
        queryFn: async () => {
            const res = await api.get("/remittances/summary", {
                params: { department },
            });
            return res.data as Summary;
        },
        placeholderData: keepPreviousData,
    });

    // 2. Table Data Query (filter + search + page size handled by backend)
    const { data: tableData, isLoading: loading } = useQuery({
        queryKey: [
            "remittances",
            "list",
            { page, pageSize, filter, search, department },
        ],
        queryFn: async () => {
            const res = await api.get("/remittances", {
                params: {
                    department,
                    per_page: pageSize,
                    page,
                    ...(filter !== "all" ? { status: filter } : {}),
                    ...(search ? { search } : {}),
                },
            });
            return res.data;
        },
        placeholderData: keepPreviousData,
    });

    const rows = tableData?.data ?? [];
    const meta = {
        current_page: tableData?.current_page ?? 1,
        last_page: tableData?.last_page ?? 1,
        total: tableData?.total ?? 0,
    };

    const from = meta.total === 0 ? 0 : (meta.current_page - 1) * pageSize + 1;
    const to = Math.min(from + rows.length - 1, meta.total);

    // ── Handlers ──────────────────────────────────────────────

    const changeFilter = (value: string) => {
        setFilter(value as Filter);
        setPage(1);
        setExpandedId(null);
    };

    const changeDepartment = (value: Department) => {
        if (value === department) return;
        setDepartment(value);
        setPage(1);
        setExpandedId(null);
    };

    const changePageSize = (value: string) => {
        setPageSize(parseInt(value));
        setPage(1);
        setExpandedId(null);
    };

    const changePage = (p: number) => {
        if (p < 1 || p > meta.last_page || p === page) return;
        setExpandedId(null);
        setPage(p);
    };

    // Click a row -> expand / collapse
    const toggleRow = (r: any) => {
        if (expandedId === r.id) {
            if (!submitting) setExpandedId(null);
            return;
        }
        setExpandedId(r.id);
        setReceived(String(r.remit_amount)); // prefill with what staff declared
        setRemarks("");
    };

    const collapse = () => {
        if (!submitting) setExpandedId(null);
    };

    const handleReceive = async (r: any) => {
        const receivedNum = parseFloat(received) || 0;
        const declared = Number(r.remit_amount ?? 0);
        const diff = Math.round((receivedNum - declared) * 100) / 100;

        if (received === "") {
            toast.error("Enter the amount you received.");
            return;
        }
        if (diff !== 0 && !remarks.trim()) {
            toast.error(
                `Amount differs by ${peso(Math.abs(diff))}. Please add a remark.`,
            );
            return;
        }
        try {
            setSubmitting(true);
            await api.put(`/remittances/${r.id}/receive`, {
                received_amount: receivedNum,
                admin_remarks: remarks.trim() || null,
            });
            toast.success(
                diff === 0
                    ? "Remittance received."
                    : "Remittance marked as discrepancy.",
            );
            setExpandedId(null);

            // Refresh data automatically via TanStack Query
            await queryClient.invalidateQueries({
                queryKey: ["remittances"],
            });
        } catch (err: any) {
            const data = err.response?.data;
            const firstError: any = Object.values(data?.errors ?? {})[0];
            toast.error(
                data?.message || firstError?.[0] || "Failed to receive.",
            );
        } finally {
            setSubmitting(false);
        }
    };

    const plural = (n: number, word: string) =>
        `${n} ${word}${n !== 1 ? "s" : ""}`;

    return (
        <div className="mx-auto max-w-7xl">
            {/* Title bar */}
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-xl font-bold text-slate-900">
                        Remittances
                    </h1>
                    <p className="text-xs text-slate-500">
                        Cash handed over by staff after each shift.
                    </p>
                </div>
            </div>

            {/* ───────── Department tabs ───────── */}
            <div className="mb-4 inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
                {DEPARTMENTS.map((d) => (
                    <button
                        key={d.value}
                        onClick={() => changeDepartment(d.value)}
                        className={`rounded-md px-5 py-1.5 text-xs font-semibold transition-colors ${
                            department === d.value
                                ? "bg-white text-emerald-700 shadow-sm"
                                : "text-slate-500 hover:text-slate-700"
                        }`}
                    >
                        {d.label}
                    </button>
                ))}
            </div>

            {/* ───────── Summary cards ───────── */}
            <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {summaryLoading || !summary ? (
                    Array.from({ length: 4 }).map((_, i) => (
                        <div
                            key={i}
                            className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                        >
                            <Skeleton className="size-10 rounded-xl bg-slate-200" />
                            <div className="space-y-2">
                                <Skeleton className="h-3 w-16 bg-slate-200" />
                                <Skeleton className="h-5 w-24 bg-slate-200" />
                                <Skeleton className="h-3 w-14 bg-slate-200" />
                            </div>
                        </div>
                    ))
                ) : (
                    <>
                        <StatCard
                            label="Pending"
                            value={peso(summary.pending.amount)}
                            sub={`${plural(summary.pending.count, "record")} awaiting cash`}
                            icon={Clock}
                            tone="yellow"
                            active={filter === "pending"}
                            onClick={() => changeFilter("pending")}
                        />
                        <StatCard
                            label="Received"
                            value={peso(summary.received.amount)}
                            sub={`${plural(summary.received.count, "record")} matched`}
                            icon={CheckCircle2}
                            tone="emerald"
                            active={filter === "received"}
                            onClick={() => changeFilter("received")}
                        />
                        <StatCard
                            label="Discrepancy"
                            value={peso(summary.discrepancy.amount)}
                            sub={`${plural(summary.discrepancy.count, "record")} with variance`}
                            icon={AlertTriangle}
                            tone="red"
                            active={filter === "discrepancy"}
                            onClick={() => changeFilter("discrepancy")}
                        />
                        <StatCard
                            label="Total Cash Received"
                            value={peso(summary.total_received)}
                            sub="All processed remittances"
                            icon={Wallet}
                            tone="slate"
                            active={filter === "all"}
                            onClick={() => changeFilter("all")}
                        />
                    </>
                )}
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                {/* Banner */}
                <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50/60 px-5 py-3">
                    <div className="min-w-0 flex-1">
                        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                            {department === "inn" ? "Inn" : "Restaurant"}{" "}
                            Remittance Records
                        </h2>
                        <p className="truncate text-xs text-slate-500">
                            Click a row to view details or receive the cash.
                        </p>
                    </div>

                    {/* Search */}
                    <div className="relative w-full sm:w-64">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                            type="text"
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            placeholder="Search staff name or shift no."
                            className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-8 text-xs text-slate-700 shadow-sm placeholder:text-slate-400 hover:border-slate-300 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                        />
                        {searchInput && (
                            <button
                                onClick={() => setSearchInput("")}
                                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
                                aria-label="Clear search"
                            >
                                <X className="size-3.5" />
                            </button>
                        )}
                    </div>

                    {/* Status dropdown */}
                    <Select value={filter} onValueChange={changeFilter}>
                        <SelectTrigger className={selectTriggerCls}>
                            <SelectValue placeholder="Status" />
                        </SelectTrigger>
                        <SelectContent className={selectContentCls}>
                            {STATUS_OPTIONS.map((o) => (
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

                {/* Table */}
                <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                        <thead>
                            <tr className="bg-slate-100/70 text-left">
                                {COLUMNS.map((c, i) => (
                                    <th
                                        key={i}
                                        className={`border-b border-slate-200 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500 ${
                                            i === 0 ? "w-10 pl-3" : "px-3"
                                        }`}
                                    >
                                        {c}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                Array.from({ length: 5 }).map((_, i) => (
                                    <tr
                                        key={i}
                                        className="border-b border-slate-100"
                                    >
                                        {COLUMNS.map((_c, j) => (
                                            <td key={j} className="px-3 py-3">
                                                <Skeleton className="h-4 w-16 bg-slate-200" />
                                            </td>
                                        ))}
                                    </tr>
                                ))
                            ) : rows.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={COLUMNS.length}
                                        className="px-4 py-16 text-center"
                                    >
                                        <p className="font-semibold text-slate-600">
                                            {search
                                                ? `No ${filter !== "all" ? filter + " " : ""}remittances match "${search}"`
                                                : `No ${filter !== "all" ? filter + " " : ""}remittances`}
                                        </p>
                                    </td>
                                </tr>
                            ) : (
                                rows.map((r: any) => {
                                    const isExpanded = expandedId === r.id;
                                    const isPending = r.status === "pending";
                                    const isDiscrepancy =
                                        r.status === "discrepancy";
                                    const receivedNum =
                                        parseFloat(received) || 0;
                                    const declared = Number(
                                        r.remit_amount ?? 0,
                                    );
                                    const diff =
                                        Math.round(
                                            (receivedNum - declared) * 100,
                                        ) / 100;

                                    return (
                                        <Fragment key={r.id}>
                                            {/* Main row */}
                                            <tr
                                                onClick={() => toggleRow(r)}
                                                className={`cursor-pointer border-b border-slate-100 transition-colors hover:bg-emerald-50/40 ${
                                                    isExpanded
                                                        ? "bg-emerald-50/40"
                                                        : ""
                                                }`}
                                            >
                                                <td className="w-10 py-3 pl-3 text-slate-400">
                                                    {isExpanded ? (
                                                        <ChevronLeft className="size-4 text-emerald-600" />
                                                    ) : (
                                                        <ChevronRight className="size-4" />
                                                    )}
                                                </td>
                                                <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                                                    {formatDate(r.created_at)}
                                                </td>
                                                <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-800">
                                                    {fullName(r.staff)}
                                                </td>
                                                <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-900">
                                                    {r.shift?.shift_number ??
                                                        `#${r.shift_id}`}
                                                </td>
                                                <td className="px-3 py-3 tabular-nums">
                                                    {peso(r.expected_cash)}
                                                </td>
                                                <td className="px-3 py-3 tabular-nums">
                                                    {peso(r.counted_cash)}
                                                </td>
                                                <td
                                                    className={`px-3 py-3 font-medium tabular-nums ${
                                                        Number(r.variance) === 0
                                                            ? "text-slate-600"
                                                            : "text-red-600"
                                                    }`}
                                                >
                                                    {peso(
                                                        Math.abs(
                                                            Number(r.variance),
                                                        ),
                                                    )}
                                                </td>
                                                <td className="px-3 py-3 font-medium tabular-nums">
                                                    {peso(r.remit_amount)}
                                                </td>
                                                <td className="px-3 py-3 tabular-nums text-slate-600">
                                                    {peso(r.float_kept)}
                                                </td>
                                                <td className="px-3 py-3 tabular-nums text-slate-600">
                                                    {r.received_amount !=
                                                    null ? (
                                                        peso(r.received_amount)
                                                    ) : (
                                                        <span className="text-slate-300">
                                                            —
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-3 py-3">
                                                    <span
                                                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${
                                                            statusStyle[
                                                                r.status
                                                            ] ?? ""
                                                        }`}
                                                    >
                                                        {r.status}
                                                    </span>
                                                </td>
                                            </tr>

                                            {/* Dropdown details */}
                                            {isExpanded && (
                                                <tr className="border-b border-slate-100 bg-slate-50/60">
                                                    <td
                                                        colSpan={COLUMNS.length}
                                                        className="p-0"
                                                    >
                                                        <div className="space-y-4 px-6 py-5">
                                                            {/* Highlight: remitted vs received */}
                                                            <div className="grid gap-3 sm:grid-cols-2">
                                                                <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 shadow-sm">
                                                                    <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                                                                        Staff
                                                                        remitted
                                                                    </span>
                                                                    <span className="text-xl font-bold tabular-nums text-emerald-700">
                                                                        {peso(
                                                                            declared,
                                                                        )}
                                                                    </span>
                                                                </div>

                                                                {isPending ? (
                                                                    <div className="rounded-xl border border-slate-200 bg-white px-5 py-3 shadow-sm">
                                                                        <label className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                                                            Amount
                                                                            received
                                                                        </label>
                                                                        <div className="relative mt-1">
                                                                            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">
                                                                                ₱
                                                                            </span>
                                                                            <input
                                                                                type="number"
                                                                                min="0"
                                                                                step="0.01"
                                                                                value={
                                                                                    received
                                                                                }
                                                                                onChange={(
                                                                                    e,
                                                                                ) =>
                                                                                    setReceived(
                                                                                        e
                                                                                            .target
                                                                                            .value,
                                                                                    )
                                                                                }
                                                                                className={`${inputCls} pl-7 text-base font-bold`}
                                                                            />
                                                                        </div>
                                                                        {received !==
                                                                            "" &&
                                                                            diff !==
                                                                                0 && (
                                                                                <p className="mt-1.5 text-xs font-medium text-red-600">
                                                                                    Differs
                                                                                    from
                                                                                    remitted
                                                                                    by{" "}
                                                                                    {peso(
                                                                                        Math.abs(
                                                                                            diff,
                                                                                        ),
                                                                                    )}
                                                                                </p>
                                                                            )}
                                                                    </div>
                                                                ) : (
                                                                    <div
                                                                        className={`flex items-center justify-between rounded-xl border px-5 py-3.5 shadow-sm ${
                                                                            isDiscrepancy
                                                                                ? "border-red-200 bg-red-50"
                                                                                : "border-slate-200 bg-white"
                                                                        }`}
                                                                    >
                                                                        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                                                            Amount
                                                                            received
                                                                        </span>
                                                                        <span
                                                                            className={`text-xl font-bold tabular-nums ${
                                                                                isDiscrepancy
                                                                                    ? "text-red-700"
                                                                                    : "text-slate-900"
                                                                            }`}
                                                                        >
                                                                            {peso(
                                                                                r.received_amount,
                                                                            )}
                                                                        </span>
                                                                    </div>
                                                                )}
                                                            </div>

                                                            {/* Breakdown + receipt / remarks */}
                                                            <div className="grid gap-3 sm:grid-cols-2">
                                                                {/* Shift breakdown */}
                                                                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                                                                    <p className="border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                                                        Shift
                                                                        breakdown
                                                                    </p>
                                                                    <dl className="divide-y divide-slate-100 text-sm">
                                                                        {[
                                                                            [
                                                                                "Expected cash",
                                                                                r.expected_cash,
                                                                            ],
                                                                            [
                                                                                "Counted by staff",
                                                                                r.counted_cash,
                                                                            ],
                                                                            [
                                                                                "Variance",
                                                                                r.variance,
                                                                            ],
                                                                            [
                                                                                "Float kept in drawer",
                                                                                r.float_kept,
                                                                            ],
                                                                        ].map(
                                                                            ([
                                                                                label,
                                                                                val,
                                                                            ]: any) => (
                                                                                <div
                                                                                    key={
                                                                                        label
                                                                                    }
                                                                                    className="flex justify-between px-4 py-2"
                                                                                >
                                                                                    <dt className="text-slate-500">
                                                                                        {
                                                                                            label
                                                                                        }
                                                                                    </dt>
                                                                                    <dd
                                                                                        className={`font-medium tabular-nums ${
                                                                                            label ===
                                                                                                "Variance" &&
                                                                                            Number(
                                                                                                val,
                                                                                            ) !==
                                                                                                0
                                                                                                ? "text-red-600"
                                                                                                : "text-slate-800"
                                                                                        }`}
                                                                                    >
                                                                                        {peso(
                                                                                            label ===
                                                                                                "Variance"
                                                                                                ? Math.abs(
                                                                                                      Number(
                                                                                                          val,
                                                                                                      ),
                                                                                                  )
                                                                                                : val,
                                                                                        )}
                                                                                    </dd>
                                                                                </div>
                                                                            ),
                                                                        )}
                                                                    </dl>
                                                                </div>

                                                                {/* Remarks / receipt */}
                                                                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                                                                    <p className="border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                                                        {isPending
                                                                            ? "Remarks"
                                                                            : "Receipt"}
                                                                    </p>

                                                                    {isPending ? (
                                                                        <div className="space-y-3 p-4">
                                                                            <RemarkBox
                                                                                label="Staff remarks"
                                                                                value={
                                                                                    r.staff_remarks
                                                                                }
                                                                            />
                                                                            <div>
                                                                                <label className="mb-1 block text-[11px] font-semibold text-slate-500">
                                                                                    Admin
                                                                                    remarks{" "}
                                                                                    {diff !==
                                                                                    0 ? (
                                                                                        <span className="font-normal text-red-500">
                                                                                            (required)
                                                                                        </span>
                                                                                    ) : (
                                                                                        <span className="font-normal text-slate-400">
                                                                                            (optional)
                                                                                        </span>
                                                                                    )}
                                                                                </label>
                                                                                <textarea
                                                                                    value={
                                                                                        remarks
                                                                                    }
                                                                                    onChange={(
                                                                                        e,
                                                                                    ) =>
                                                                                        setRemarks(
                                                                                            e
                                                                                                .target
                                                                                                .value,
                                                                                        )
                                                                                    }
                                                                                    maxLength={
                                                                                        255
                                                                                    }
                                                                                    rows={
                                                                                        2
                                                                                    }
                                                                                    placeholder="Add a note..."
                                                                                    className={`${inputCls} resize-none text-sm`}
                                                                                />
                                                                            </div>
                                                                        </div>
                                                                    ) : (
                                                                        <div className="space-y-3 p-4">
                                                                            <dl className="divide-y divide-slate-100 text-sm">
                                                                                <div className="flex justify-between pb-2">
                                                                                    <dt className="text-slate-500">
                                                                                        Received
                                                                                        by
                                                                                    </dt>
                                                                                    <dd className="font-medium text-slate-800">
                                                                                        {fullName(
                                                                                            r.receiver,
                                                                                        )}
                                                                                    </dd>
                                                                                </div>
                                                                                <div className="flex justify-between pt-2">
                                                                                    <dt className="text-slate-500">
                                                                                        Received
                                                                                        at
                                                                                    </dt>
                                                                                    <dd className="font-medium text-slate-800">
                                                                                        {formatDate(
                                                                                            r.received_at,
                                                                                        )}
                                                                                    </dd>
                                                                                </div>
                                                                            </dl>

                                                                            <div className="grid gap-3 sm:grid-cols-2">
                                                                                <RemarkBox
                                                                                    label="Staff remarks"
                                                                                    value={
                                                                                        r.staff_remarks
                                                                                    }
                                                                                />
                                                                                <RemarkBox
                                                                                    label="Admin remarks"
                                                                                    value={
                                                                                        r.admin_remarks
                                                                                    }
                                                                                />
                                                                            </div>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>

                                                            {/* Actions (pending only) */}
                                                            {isPending && (
                                                                <div className="flex justify-end gap-2">
                                                                    <button
                                                                        onClick={
                                                                            collapse
                                                                        }
                                                                        disabled={
                                                                            submitting
                                                                        }
                                                                        className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
                                                                    >
                                                                        Cancel
                                                                    </button>
                                                                    <button
                                                                        onClick={() =>
                                                                            handleReceive(
                                                                                r,
                                                                            )
                                                                        }
                                                                        disabled={
                                                                            submitting
                                                                        }
                                                                        className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                                                                    >
                                                                        {submitting && (
                                                                            <Loader2 className="size-3.5 animate-spin" />
                                                                        )}
                                                                        Confirm
                                                                        Received
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </div>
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

                {/* Pagination */}
                {meta.total > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/40 px-5 py-3">
                        {/* Left: record + page info */}
                        <p className="text-xs text-slate-500">
                            Showing{" "}
                            <span className="font-semibold text-slate-700">
                                {from}–{to}
                            </span>{" "}
                            of{" "}
                            <span className="font-semibold text-slate-700">
                                {meta.total}
                            </span>{" "}
                            record{meta.total !== 1 ? "s" : ""}
                            <span className="mx-2 text-slate-300">·</span>
                            Page{" "}
                            <span className="font-semibold text-slate-700">
                                {meta.current_page}
                            </span>{" "}
                            of{" "}
                            <span className="font-semibold text-slate-700">
                                {meta.last_page}
                            </span>
                        </p>

                        {/* Right: per page  +  Prev  1  Next */}
                        <div className="flex flex-wrap items-center gap-3">
                            <Select
                                value={String(pageSize)}
                                onValueChange={changePageSize}
                            >
                                <SelectTrigger className={selectTriggerCls}>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className={selectContentCls}>
                                    {[10, 20, 50, 100].map((n) => (
                                        <SelectItem
                                            key={n}
                                            value={String(n)}
                                            className={selectItemCls}
                                        >
                                            {n} per page
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            <div className="flex items-center gap-1.5">
                                <button
                                    disabled={meta.current_page === 1}
                                    onClick={() => changePage(page - 1)}
                                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    ← Prev
                                </button>
                                <span className="flex size-8 items-center justify-center rounded-lg border border-emerald-500 bg-emerald-50 text-xs font-semibold tabular-nums text-emerald-700">
                                    {meta.current_page}
                                </span>
                                <button
                                    disabled={
                                        meta.current_page === meta.last_page
                                    }
                                    onClick={() => changePage(page + 1)}
                                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    Next →
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
