import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
    HandCoins,
    Loader2,
    Clock,
    CheckCircle2,
    AlertTriangle,
    Wallet,
    Search,
    X,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import api from "@/services/api";
import { Skeleton } from "@/components/ui/skeleton";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";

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

const FILTERS = ["all", "pending", "received", "discrepancy"] as const;
type Filter = (typeof FILTERS)[number];

const COLUMNS = [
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

export default function AdminRemittances() {
    const queryClient = useQueryClient();
    const [page, setPage] = useState(1);
    const [filter, setFilter] = useState<Filter>("all");

    // search (searchInput = what's typed, search = debounced value sent to API)
    const [searchInput, setSearchInput] = useState("");
    const [search, setSearch] = useState("");

    // details / receive modal
    const [selected, setSelected] = useState<any>(null);
    const [received, setReceived] = useState("");
    const [remarks, setRemarks] = useState("");
    const [submitting, setSubmitting] = useState(false);

    // Debounce the search box
    useEffect(() => {
        const t = setTimeout(() => {
            setSearch(searchInput.trim());
            setPage(1);
        }, 400);
        return () => clearTimeout(t);
    }, [searchInput]);

    // ── TanStack Queries ──────────────────────────────────────

    // 1. Summary Query
    const { data: summary, isLoading: summaryLoading } = useQuery({
        queryKey: ["remittances", "summary"],
        queryFn: async () => {
            const res = await api.get("/remittances/summary");
            return res.data as Summary;
        },
    });

    // 2. Table Data Query
    const { data: tableData, isLoading: loading } = useQuery({
        queryKey: ["remittances", "list", { page, filter, search }],
        queryFn: async () => {
            const res = await api.get("/remittances", {
                params: {
                    per_page: 10,
                    page,
                    ...(filter !== "all" ? { status: filter } : {}),
                    ...(search ? { search } : {}),
                },
            });
            return res.data;
        },
    });

    const rows = tableData?.data ?? [];
    const meta = {
        current_page: tableData?.current_page ?? 1,
        last_page: tableData?.last_page ?? 1,
        total: tableData?.total ?? 0,
    };

    // ── Handlers ──────────────────────────────────────────────

    const changeFilter = (f: Filter) => {
        setFilter(f);
        setPage(1);
    };

    // Click a row -> open modal
    const openRow = (r: any) => {
        setSelected(r);
        setReceived(String(r.remit_amount)); // prefill with what staff declared
        setRemarks("");
    };

    const closeModal = () => {
        if (!submitting) setSelected(null);
    };

    const isPending = selected?.status === "pending";
    const receivedNum = parseFloat(received) || 0;
    const declared = Number(selected?.remit_amount ?? 0);
    const diff = Math.round((receivedNum - declared) * 100) / 100;

    const handleReceive = async () => {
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
            await api.put(`/remittances/${selected.id}/receive`, {
                received_amount: receivedNum,
                admin_remarks: remarks.trim() || null,
            });
            toast.success(
                diff === 0
                    ? "Remittance received."
                    : "Remittance marked as discrepancy.",
            );
            setSelected(null);
            
            // Refresh data automatically via TanStack Query
            queryClient.invalidateQueries({ queryKey: ["remittances"] });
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
        <>
            <div className="mx-auto max-w-7xl">
                {/* Title bar */}
                <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="text-xl font-bold text-slate-900">
                            Remittances
                        </h1>
                        <p className="text-xs text-slate-500">
                            Click a row to view details or receive the cash.
                        </p>
                    </div>

                    <div className="flex gap-1.5">
                        {FILTERS.map((f) => (
                            <button
                                key={f}
                                onClick={() => changeFilter(f)}
                                className={`rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors ${
                                    filter === f
                                        ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                                }`}
                            >
                                {f}
                            </button>
                        ))}
                    </div>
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
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 shadow-sm">
                            <HandCoins className="size-4 text-white" />
                        </div>
                        <div className="min-w-0 flex-1">
                            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                                Remittance Records
                            </h2>
                            <p className="truncate text-xs text-slate-500">
                                Cash handed over by staff after each shift.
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
                                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-8 text-xs text-slate-700 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500/30"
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

                        {meta.total > 0 && (
                            <span className="shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-slate-500">
                                {meta.total} record{meta.total !== 1 ? "s" : ""}
                            </span>
                        )}
                    </div>

                    {/* Table */}
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                            <thead>
                                <tr className="bg-slate-100/70 text-left">
                                    {COLUMNS.map((c) => (
                                        <th
                                            key={c}
                                            className="border-b border-slate-200 px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500"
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
                                            {COLUMNS.map((c) => (
                                                <td
                                                    key={c}
                                                    className="px-3 py-3"
                                                >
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
                                    rows.map((r: any) => (
                                        <tr
                                            key={r.id}
                                            onClick={() => openRow(r)}
                                            className="cursor-pointer border-b border-slate-100 transition-colors hover:bg-emerald-50/40"
                                        >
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
                                                {Number(r.variance) > 0
                                                    ? "+"
                                                    : ""}
                                                {peso(r.variance)}
                                            </td>
                                            <td className="px-3 py-3 font-medium tabular-nums">
                                                {peso(r.remit_amount)}
                                            </td>
                                            <td className="px-3 py-3 tabular-nums text-slate-600">
                                                {peso(r.float_kept)}
                                            </td>
                                            <td className="px-3 py-3 tabular-nums text-slate-600">
                                                {r.received_amount != null ? (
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
                                                        statusStyle[r.status] ??
                                                        ""
                                                    }`}
                                                >
                                                    {r.status}
                                                </span>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination */}
                    {meta.total > 0 && (
                        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/40 px-5 py-3">
                            <p className="text-xs text-slate-500">
                                Page{" "}
                                <span className="font-semibold text-slate-700">
                                    {meta.current_page}
                                </span>{" "}
                                of{" "}
                                <span className="font-semibold text-slate-700">
                                    {meta.last_page}
                                </span>
                            </p>
                            <div className="flex gap-1.5">
                                <button
                                    disabled={meta.current_page === 1}
                                    onClick={() => setPage((p) => p - 1)}
                                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    ← Prev
                                </button>
                                <button
                                    disabled={
                                        meta.current_page === meta.last_page
                                    }
                                    onClick={() => setPage((p) => p + 1)}
                                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    Next →
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* DETAILS / RECEIVE MODAL — LANDSCAPE */}
            <Dialog open={!!selected} onOpenChange={(o) => !o && closeModal()}>
                <DialogContent
                    className="max-h-[90vh] w-[95vw] !max-w-4xl overflow-y-auto border border-gray-200 bg-white p-6 shadow-lg outline-none ring-0"
                    onOpenAutoFocus={(e) => e.preventDefault()}
                >
                    <DialogHeader className="mb-2">
                        <div className="flex items-center gap-2">
                            <DialogTitle className="text-xl">
                                Remittance Details
                            </DialogTitle>
                            {selected && (
                                <span
                                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${
                                        statusStyle[selected.status] ?? ""
                                    }`}
                                >
                                    {selected.status}
                                </span>
                            )}
                        </div>
                        <DialogDescription className="text-sm">
                            {selected &&
                                `${fullName(selected.staff)} · ${
                                    selected.shift?.shift_number ??
                                    `#${selected.shift_id}`
                                } · ${formatDate(selected.created_at)}`}
                        </DialogDescription>
                    </DialogHeader>

                    {selected && (
                        <div className="grid gap-6 sm:grid-cols-2">
                            {/* ── LEFT COLUMN: amounts & details ── */}
                            <div className="space-y-4">
                                <div className="overflow-hidden rounded-lg border border-slate-200">
                                    <dl className="divide-y divide-slate-100 text-sm">
                                        {[
                                            ["Expected cash", selected.expected_cash],
                                            ["Counted by staff", selected.counted_cash],
                                            ["Variance", selected.variance],
                                            ["Float kept in drawer", selected.float_kept],
                                        ].map(([label, val]: any) => (
                                            <div
                                                key={label}
                                                className="flex justify-between px-4 py-2.5"
                                            >
                                                <dt className="text-slate-500">
                                                    {label}
                                                </dt>
                                                <dd
                                                    className={`font-medium tabular-nums ${
                                                        label === "Variance" &&
                                                        Number(val) !== 0
                                                            ? "text-red-600"
                                                            : "text-slate-800"
                                                    }`}
                                                >
                                                    {label === "Variance" &&
                                                    Number(val) > 0
                                                        ? "+"
                                                        : ""}
                                                    {peso(val)}
                                                </dd>
                                            </div>
                                        ))}
                                    </dl>
                                </div>

                                <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3">
                                    <span className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                                        Staff remitted
                                    </span>
                                    <span className="text-xl font-bold tabular-nums text-emerald-700">
                                        {peso(declared)}
                                    </span>
                                </div>

                                <div>
                                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                        Staff remarks
                                    </p>
                                    <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-sm text-slate-700">
                                        {selected.staff_remarks || (
                                            <span className="text-slate-400">
                                                No remarks
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* ── RIGHT COLUMN: action area ── */}
                            <div className="flex flex-col">
                                {isPending ? (
                                    <div className="flex h-full flex-col gap-4 rounded-lg border border-slate-200 bg-slate-50/50 p-4">
                                        <div>
                                            <label className="text-sm font-semibold text-slate-700">
                                                Amount received
                                            </label>
                                            <input
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                value={received}
                                                onChange={(e) =>
                                                    setReceived(e.target.value)
                                                }
                                                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500/30 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                            />
                                            {received !== "" && diff !== 0 && (
                                                <p className="mt-1 text-xs text-red-600">
                                                    Differs from remitted by{" "}
                                                    {diff > 0 ? "+" : ""}
                                                    {peso(diff)}
                                                </p>
                                            )}
                                        </div>

                                        <div className="flex-1">
                                            <label className="text-sm font-semibold text-slate-700">
                                                Admin remarks{" "}
                                                {diff !== 0 ? (
                                                    <span className="font-normal text-red-500">
                                                        (required, amount differs)
                                                    </span>
                                                ) : (
                                                    <span className="font-normal text-slate-400">
                                                        (optional)
                                                    </span>
                                                )}
                                            </label>
                                            <textarea
                                                value={remarks}
                                                onChange={(e) =>
                                                    setRemarks(e.target.value)
                                                }
                                                maxLength={255}
                                                rows={4}
                                                className="mt-1 w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500/30"
                                            />
                                        </div>

                                        <div className="mt-4 flex justify-end gap-2">
                                            <button
                                                onClick={closeModal}
                                                disabled={submitting}
                                                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                onClick={handleReceive}
                                                disabled={submitting}
                                                className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                                            >
                                                {submitting && (
                                                    <Loader2 className="size-4 animate-spin" />
                                                )}
                                                Confirm Received
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex h-full flex-col gap-4 rounded-lg border border-slate-200 bg-slate-50/50 p-4">
                                        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                                            <dl className="divide-y divide-slate-100 text-sm">
                                                <div className="flex justify-between px-4 py-2.5">
                                                    <dt className="text-slate-500">
                                                        Amount received
                                                    </dt>
                                                    <dd className="font-medium tabular-nums text-slate-800">
                                                        {peso(
                                                            selected.received_amount,
                                                        )}
                                                    </dd>
                                                </div>
                                                <div className="flex justify-between px-4 py-2.5">
                                                    <dt className="text-slate-500">
                                                        Received by
                                                    </dt>
                                                    <dd className="font-medium text-slate-800">
                                                        {fullName(
                                                            selected.receiver,
                                                        )}
                                                    </dd>
                                                </div>
                                                <div className="flex justify-between px-4 py-2.5">
                                                    <dt className="text-slate-500">
                                                        Received at
                                                    </dt>
                                                    <dd className="font-medium text-slate-800">
                                                        {formatDate(
                                                            selected.received_at,
                                                        )}
                                                    </dd>
                                                </div>
                                            </dl>
                                        </div>

                                        <div className="flex-1">
                                            <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                                Admin remarks
                                            </p>
                                            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
                                                {selected.admin_remarks || (
                                                    <span className="text-slate-400">
                                                        No remarks
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="mt-4 flex justify-end">
                                            <button
                                                onClick={closeModal}
                                                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                                            >
                                                Close
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}