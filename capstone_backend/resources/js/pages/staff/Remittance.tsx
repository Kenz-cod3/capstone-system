import { useCallback, useContext, useEffect, useState } from "react";
import { toast } from "sonner";
import { HandCoins, Plus, Loader2 } from "lucide-react";
import api from "@/services/api";
import ShiftContext from "@/components/StaffComponents/ShiftContext";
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

const formatDate = (value?: string) => {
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

interface Meta {
    current_page: number;
    last_page: number;
    total: number;
    from: number | null;
    to: number | null;
}

export default function Remittance() {
    const shiftCtx: any = useContext(ShiftContext);

    // table
    const [rows, setRows] = useState<any[]>([]);
    const [meta, setMeta] = useState<Meta | null>(null);
    const [page, setPage] = useState(1);
    const [tableLoading, setTableLoading] = useState(true);

    // current shift preview (for the modal)
    const [preview, setPreview] = useState<any>(null);
    const [noShift, setNoShift] = useState(false);
    const [alreadyRemitted, setAlreadyRemitted] = useState(false);
    const [previewLoading, setPreviewLoading] = useState(true);

    // modal + form
    const [open, setOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [counted, setCounted] = useState("");
    const [remit, setRemit] = useState("");
    const [remarks, setRemarks] = useState("");

    // selected row for details modal
    const [selectedRow, setSelectedRow] = useState<any>(null);

    // ── Loaders ───────────────────────────────────────────────

    const loadTable = useCallback(async (p: number) => {
        setTableLoading(true);
        try {
            const res = await api.get("/remittances", {
                params: { per_page: 10, page: p },
            });
            setRows(res.data?.data ?? []);
            setMeta({
                current_page: res.data?.current_page ?? 1,
                last_page: res.data?.last_page ?? 1,
                total: res.data?.total ?? 0,
                from: res.data?.from ?? null,
                to: res.data?.to ?? null,
            });
        } catch {
            toast.error("Failed to load remittances.");
        } finally {
            setTableLoading(false);
        }
    }, []);

    const loadPreview = useCallback(async () => {
        setPreviewLoading(true);
        try {
            const p = await api.get("/remittances/preview");
            setPreview(p.data);
            setNoShift(false);

            // is the current shift already remitted? (latest remittance)
            try {
                const l = await api.get("/remittances", {
                    params: { per_page: 1, mine: 1 },
                });
                const last = l.data?.data?.[0];
                setAlreadyRemitted(!!last && last.shift_id === p.data.shift_id);
            } catch {
                setAlreadyRemitted(false);
            }
        } catch {
            setPreview(null);
            setNoShift(true);
            setAlreadyRemitted(false);
        } finally {
            setPreviewLoading(false);
        }
    }, []);

    useEffect(() => {
        loadTable(page);
    }, [page, loadTable]);

    useEffect(() => {
        loadPreview();
    }, [loadPreview, shiftCtx?.hasShift]);

    // ── Computed ──────────────────────────────────────────────

    const countedNum = parseFloat(counted) || 0;
    const remitNum = parseFloat(remit) || 0;
    const expected = Number(preview?.expected_cash ?? 0);
    const variance = Math.round((countedNum - expected) * 100) / 100;
    const floatKept = Math.round((countedNum - remitNum) * 100) / 100;

    const canRemit = !previewLoading && !noShift && !alreadyRemitted;

    // ── Modal helpers ─────────────────────────────────────────

    const openModal = async () => {
        setRemit("");
        setRemarks("");

        setPreviewLoading(true);
        try {
            const p = await api.get("/remittances/preview");
            setPreview(p.data);
            setNoShift(false);

            const expectedVal = Number(p.data?.expected_cash ?? 0);

            // Auto-fill counted cash with the expected cash
            setCounted(expectedVal ? String(expectedVal) : "");

            // Auto-fill remit = counted (staff hands over the full drawer by default)
            setRemit(expectedVal ? String(expectedVal) : "");
        } catch {
            setPreview(null);
            setNoShift(true);
            setCounted("");
            setRemit("");
        } finally {
            setPreviewLoading(false);
            setOpen(true);
        }
    };

    const closeModal = () => {
        if (submitting) return;
        setOpen(false);
    };

    const handleSubmit = async () => {
        if (counted === "" || remit === "") {
            toast.error("Enter the counted cash and the amount to remit.");
            return;
        }
        if (remitNum > countedNum) {
            toast.error("Remit amount can't be more than the counted cash.");
            return;
        }
        if (variance !== 0 && !remarks.trim()) {
            toast.error(
                `Your count is off by ${peso(Math.abs(variance))}. Please add a remark.`,
            );
            return;
        }

        try {
            setSubmitting(true);
            await api.post("/remittances", {
                counted_cash: countedNum,
                remit_amount: remitNum,
                staff_remarks: remarks.trim() || null,
            });
            toast.success(
                "Remittance submitted. Waiting for admin to receive.",
            );
            setOpen(false);
            setPage(1);
            await Promise.all([loadTable(1), loadPreview()]);
        } catch (err: any) {
            const data = err.response?.data;
            const firstError: any = Object.values(data?.errors ?? {})[0];
            toast.error(
                data?.message ||
                    firstError?.[0] ||
                    "Failed to submit remittance.",
            );
        } finally {
            setSubmitting(false);
        }
    };

    // ── Pagination ────────────────────────────────────────────

    const getPageNumbers = (): (number | "…")[] => {
        if (!meta) return [];
        const total = meta.last_page;
        const cur = meta.current_page;
        if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
        const pages: (number | "…")[] = [1];
        if (cur > 3) pages.push("…");
        for (
            let i = Math.max(2, cur - 1);
            i <= Math.min(total - 1, cur + 1);
            i++
        )
            pages.push(i);
        if (cur < total - 2) pages.push("…");
        pages.push(total);
        return pages;
    };

    // ── Small pieces ──────────────────────────────────────────

    const SkeletonRow = () => (
        <tr className="border-b border-slate-100">
            {COLUMNS.map((c) => (
                <td key={c} className="px-3 py-3">
                    <Skeleton className="h-4 w-20 bg-slate-200" />
                </td>
            ))}
        </tr>
    );

    const subtitle = previewLoading
        ? "Checking your shift..."
        : noShift
          ? "No open shift. Open a shift first to remit cash."
          : alreadyRemitted
            ? `Shift ${preview?.shift_number} is already remitted. Close your shift when you are done.`
            : `Current shift: ${preview?.shift_number}`;

    // ── Render ────────────────────────────────────────────────

    return (
        <>
            <div className="mx-auto max-w-7xl">
                {/* ── PAGE TITLE BAR (outside card) ── */}
                <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="text-xl font-bold text-slate-900">
                            Remittances
                        </h1>
                        <p className="text-xs text-slate-500">{subtitle}</p>
                    </div>
                    <button
                        onClick={openModal}
                        disabled={!canRemit}
                        className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-emerald-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <Plus className="size-3.5" />
                        Remit Cash
                    </button>
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    {/* ── CARD HEADER (formal banner strip on top of table) ── */}
                    <div className="flex items-center gap-3 border-b border-slate-200 bg-slate-50/60 px-5 py-3">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 shadow-sm">
                            <HandCoins className="size-4 text-white" />
                        </div>
                        <div className="min-w-0 flex-1">
                            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                                Remittance History
                            </h2>
                            <p className="truncate text-xs text-slate-500">
                                Click a row to view details.
                            </p>
                        </div>
                        {meta && meta.total > 0 && (
                            <span className="ml-auto shrink-0 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-slate-500">
                                {meta.total} record
                                {meta.total !== 1 ? "s" : ""}
                            </span>
                        )}
                    </div>

                    {/* ── TABLE ── */}
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                            <thead className="sticky top-0 z-10">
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
                                {tableLoading ? (
                                    Array.from({ length: 5 }).map((_, i) => (
                                        <SkeletonRow key={i} />
                                    ))
                                ) : rows.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={COLUMNS.length}
                                            className="px-4 py-16 text-center"
                                        >
                                            <p className="font-semibold text-slate-600">
                                                No remittances yet
                                            </p>
                                            <p className="mt-1 text-xs text-slate-400">
                                                Click "Remit Cash" to hand over
                                                your shift cash
                                            </p>
                                        </td>
                                    </tr>
                                ) : (
                                    rows.map((r) => (
                                        <tr
                                            key={r.id}
                                            onClick={() => setSelectedRow(r)}
                                            className="cursor-pointer border-b border-slate-100 transition-colors hover:bg-emerald-50/40"
                                        >
                                            <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                                                {formatDate(r.created_at)}
                                            </td>
                                            <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-800">
                                                {fullName(r.staff)}
                                                {r.is_mine && (
                                                    <span className="ml-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700">
                                                        You
                                                    </span>
                                                )}
                                            </td>
                                            <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-900">
                                                {r.shift?.shift_number ??
                                                    `#${r.shift_id}`}
                                            </td>
                                            <td className="px-3 py-3 font-medium tabular-nums text-slate-800">
                                                {peso(r.expected_cash)}
                                            </td>
                                            <td className="px-3 py-3 font-medium tabular-nums text-slate-800">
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
                                            <td className="px-3 py-3 font-medium tabular-nums text-slate-800">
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

                    {/* ── FOOTER / PAGINATION ── */}
                    {meta && meta.total > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/40 px-5 py-3">
                            <p className="text-xs text-slate-500">
                                Showing{" "}
                                <span className="font-semibold text-slate-700">
                                    {meta.from}–{meta.to}
                                </span>{" "}
                                of{" "}
                                <span className="font-semibold text-slate-700">
                                    {meta.total}
                                </span>{" "}
                                entries
                            </p>

                            <div className="flex items-center gap-1.5">
                                <button
                                    disabled={meta.current_page === 1}
                                    onClick={() => setPage((p) => p - 1)}
                                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    ← Prev
                                </button>

                                {getPageNumbers().map((p, i) =>
                                    p === "…" ? (
                                        <span
                                            key={`e-${i}`}
                                            className="px-1 text-slate-400"
                                        >
                                            …
                                        </span>
                                    ) : (
                                        <button
                                            key={p}
                                            onClick={() => setPage(p as number)}
                                            className={`min-w-[32px] rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors ${
                                                p === meta.current_page
                                                    ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                                                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                                            }`}
                                        >
                                            {p}
                                        </button>
                                    ),
                                )}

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

            {/* ── REMIT MODAL — LANDSCAPE ── */}
            <Dialog open={open} onOpenChange={(o) => !o && closeModal()}>
                <DialogContent
                    /* FORCED WIDE WIDTH (!max-w-4xl) TO OVERRIDE DEFAULT max-w-lg */
                    className="max-h-[90vh] w-[95vw] !max-w-4xl overflow-y-auto border border-gray-200 bg-white p-6 shadow-lg outline-none ring-0 focus:outline-none focus-visible:outline-none focus-visible:ring-0"
                    onOpenAutoFocus={(e) => e.preventDefault()}
                >
                    <DialogHeader className="mb-2">
                        <DialogTitle className="text-xl">
                            Remit Shift Cash
                        </DialogTitle>
                        <DialogDescription className="text-sm">
                            {preview?.shift_number
                                ? `Shift ${preview.shift_number}. `
                                : ""}
                            Count your drawer, then enter what you are handing
                            to the admin.
                        </DialogDescription>
                    </DialogHeader>

                    {previewLoading || !preview ? (
                        <div className="py-10 text-center text-sm text-slate-400">
                            <Loader2 className="mx-auto mb-2 size-5 animate-spin" />
                            Loading...
                        </div>
                    ) : (
                        /* GRID LAYOUT FOR LANDSCAPE MODAL */
                        <div className="grid gap-6 sm:grid-cols-2">
                            {/* ── LEFT COLUMN: Breakdown & Totals ── */}
                            <div className="space-y-4">
                                <div className="overflow-hidden rounded-lg border border-slate-200">
                                    <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-2">
                                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                            Cash Breakdown
                                        </p>
                                    </div>
                                    <dl className="divide-y divide-slate-100 text-sm">
                                        {[
                                            [
                                                "Starting cash",
                                                preview.starting_cash,
                                            ],
                                            ...(preview.department ===
                                            "restaurant"
                                                ? [
                                                      [
                                                          "Order cash",
                                                          preview.order_cash,
                                                      ],
                                                  ]
                                                : [
                                                      [
                                                          "Booking cash",
                                                          preview.booking_cash,
                                                      ],
                                                      [
                                                          "Refunds",
                                                          -preview.cash_refunds,
                                                      ],
                                                  ]),
                                            ["Pay in", preview.pay_in],
                                            ["Pay out", -preview.pay_out],
                                        ].map(([label, val]: any) => (
                                            <div
                                                key={label}
                                                className="flex items-center justify-between px-4 py-2.5"
                                            >
                                                <dt className="text-slate-500">
                                                    {label}
                                                </dt>
                                                <dd
                                                    className={`font-medium tabular-nums ${
                                                        Number(val) < 0
                                                            ? "text-red-600"
                                                            : "text-slate-800"
                                                    }`}
                                                >
                                                    {peso(val)}
                                                </dd>
                                            </div>
                                        ))}
                                    </dl>
                                </div>

                                {/* Expected cash total */}
                                <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3">
                                    <span className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                                        Expected cash in drawer
                                    </span>
                                    <span className="text-xl font-bold tabular-nums text-emerald-700">
                                        {peso(expected)}
                                    </span>
                                </div>
                            </div>

                            {/* ── RIGHT COLUMN: Inputs & Submit ── */}
                            <div className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-slate-50/50 p-4">
                                {/* Counted Cash Input */}
                                <div className="flex flex-col">
                                    <label className="text-xs font-semibold text-slate-700 mb-1">
                                        Counted cash (actual)
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={counted}
                                        onChange={(e) =>
                                            setCounted(e.target.value)
                                        }
                                        placeholder="0.00"
                                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500/30 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                    />
                                </div>

                                {/* Amount to Remit Input */}
                                <div className="flex flex-col">
                                    <div className="mb-1 flex items-center justify-between">
                                        <label className="text-xs font-semibold text-slate-700">
                                            Amount to remit
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setCounted(String(expected));
                                                setRemit(String(expected));
                                            }}
                                            className="text-[10px] font-bold uppercase tracking-wide text-emerald-600 hover:text-emerald-700"
                                        >
                                            Use expected
                                        </button>
                                    </div>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={remit}
                                        onChange={(e) =>
                                            setRemit(e.target.value)
                                        }
                                        placeholder="0.00"
                                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500/30 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                    />
                                </div>

                                {counted !== "" && (
                                    <div className="grid grid-cols-2 gap-2 text-xs">
                                        <div
                                            className={`rounded-lg border px-3 py-2 ${
                                                variance === 0
                                                    ? "border-emerald-100 bg-emerald-50 text-emerald-700"
                                                    : "border-red-100 bg-red-50 text-red-700"
                                            }`}
                                        >
                                            <span className="flex items-center justify-between">
                                                <span>Variance</span>
                                                <b className="tabular-nums">
                                                    {variance > 0 ? "+" : ""}
                                                    {peso(variance)}
                                                </b>
                                            </span>
                                        </div>
                                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-700">
                                            <span className="flex items-center justify-between">
                                                <span>Float kept</span>
                                                <b className="tabular-nums">
                                                    {peso(floatKept)}
                                                </b>
                                            </span>
                                        </div>
                                    </div>
                                )}

                                <div className="flex-1">
                                    <label className="text-xs font-semibold text-slate-700">
                                        Remarks{" "}
                                        {variance !== 0 && counted !== "" ? (
                                            <span className="font-normal text-red-500">
                                                (required, count is off)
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
                                        rows={3}
                                        className="mt-1 w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500/30"
                                    />
                                </div>

                                {/* ── Footer Actions ── */}
                                <div className="flex justify-end gap-2 pt-2 mt-auto">
                                    <button
                                        type="button"
                                        onClick={closeModal}
                                        disabled={submitting}
                                        className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleSubmit}
                                        disabled={submitting}
                                        className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                                    >
                                        {submitting && (
                                            <Loader2 className="size-4 animate-spin" />
                                        )}
                                        Submit Remittance
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            {/* ── DETAILS MODAL — LANDSCAPE (Click a row to open) ── */}
            <Dialog
                open={!!selectedRow}
                onOpenChange={(o) => !o && setSelectedRow(null)}
            >
                <DialogContent
                    className="max-h-[90vh] w-[95vw] !max-w-4xl overflow-y-auto border border-gray-200 bg-white p-6 shadow-lg outline-none ring-0 focus:outline-none focus-visible:outline-none focus-visible:ring-0"
                    onOpenAutoFocus={(e) => e.preventDefault()}
                >
                    <DialogHeader className="mb-2">
                        <div className="flex items-center gap-2">
                            <DialogTitle className="text-xl">
                                Remittance Details
                            </DialogTitle>
                            {selectedRow && (
                                <span
                                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${
                                        statusStyle[selectedRow.status] ?? ""
                                    }`}
                                >
                                    {selectedRow.status}
                                </span>
                            )}
                        </div>
                        <DialogDescription className="text-sm">
                            {selectedRow &&
                                `${fullName(selectedRow.staff)} · Shift ${
                                    selectedRow.shift?.shift_number ??
                                    `#${selectedRow.shift_id}`
                                } · ${formatDate(selectedRow.created_at)}`}
                        </DialogDescription>
                    </DialogHeader>

                    {selectedRow && (
                        <div className="grid gap-6 sm:grid-cols-2">
                            {/* ── LEFT COLUMN: amounts & details ── */}
                            <div className="space-y-4">
                                <div className="overflow-hidden rounded-lg border border-slate-200">
                                    <dl className="divide-y divide-slate-100 text-sm">
                                        {[
                                            [
                                                "Expected cash",
                                                selectedRow.expected_cash,
                                            ],
                                            [
                                                "Counted by staff",
                                                selectedRow.counted_cash,
                                            ],
                                            ["Variance", selectedRow.variance],
                                            [
                                                "Float kept in drawer",
                                                selectedRow.float_kept,
                                            ],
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
                                        {peso(selectedRow.remit_amount)}
                                    </span>
                                </div>

                                <div>
                                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                        Staff remarks
                                    </p>
                                    <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-sm text-slate-700">
                                        {selectedRow.staff_remarks || (
                                            <span className="text-slate-400">
                                                No remarks
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* ── RIGHT COLUMN: Received info (if processed) ── */}
                            <div className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-slate-50/50 p-4">
                                {selectedRow.status !== "pending" ? (
                                    <>
                                        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                                            <dl className="divide-y divide-slate-100 text-sm">
                                                <div className="flex justify-between px-4 py-2.5">
                                                    <dt className="text-slate-500">
                                                        Amount received
                                                    </dt>
                                                    <dd className="font-medium tabular-nums text-slate-800">
                                                        {peso(
                                                            selectedRow.received_amount,
                                                        )}
                                                    </dd>
                                                </div>
                                                <div className="flex justify-between px-4 py-2.5">
                                                    <dt className="text-slate-500">
                                                        Received by
                                                    </dt>
                                                    <dd className="font-medium text-slate-800">
                                                        {selectedRow.receiver
                                                            ?.first_name
                                                            ? `${selectedRow.receiver.first_name} ${selectedRow.receiver.last_name}`
                                                            : "—"}
                                                    </dd>
                                                </div>
                                                <div className="flex justify-between px-4 py-2.5">
                                                    <dt className="text-slate-500">
                                                        Received at
                                                    </dt>
                                                    <dd className="font-medium text-slate-800">
                                                        {formatDate(
                                                            selectedRow.received_at,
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
                                                {selectedRow.admin_remarks || (
                                                    <span className="text-slate-400">
                                                        No remarks
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </>
                                ) : (
                                    <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-100/50 p-6 text-center">
                                        <HandCoins className="mb-2 size-8 text-slate-400" />
                                        <p className="text-sm font-semibold text-slate-600">
                                            Awaiting Admin Receipt
                                        </p>
                                        <p className="mt-1 text-xs text-slate-500">
                                            The admin has not yet confirmed
                                            receiving this cash.
                                        </p>
                                    </div>
                                )}

                                <div className="mt-auto flex justify-end pt-2">
                                    <button
                                        onClick={() => setSelectedRow(null)}
                                        className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                                    >
                                        Close
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}
