import { useEffect, useMemo, useState } from "react";
import {
    Banknote,
    ChevronLeft,
    ChevronRight,
    Download,
    FileText,
    Search,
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
    currencyCompact,
    dateFmt,
    sentenceCase,
    fetchJson,
    DocumentSheet,
    DocumentTable,
    type ReportProps,
    type TransactionRow,
    type TransactionSummary,
    type Paginated,
    type DocColumn,
} from "../Reports";

// ─── SHARED STYLE CONSTANTS (Same as CashManagement / Maintenance) ──────────────
const selectTriggerCls =
    "h-8 w-[110px] gap-2 rounded-lg !border !border-slate-200 !bg-white px-3 text-xs font-medium text-slate-700 shadow-sm outline-none transition-colors hover:!border-slate-300 hover:!bg-slate-50 focus:!border-emerald-500 focus:!ring-2 focus:!ring-emerald-500/20 focus-visible:!border-emerald-500 focus-visible:!ring-2 focus-visible:!ring-emerald-500/20 data-[state=open]:!border-emerald-500 data-[state=open]:!ring-2 data-[state=open]:!ring-emerald-500/20";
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
export default function TransactionReports({
    start,
    end,
    searchQuery,
    onSearchChange,
    isPrintPreview,
    includeGuestNames,
    settings = DEFAULT_SETTINGS,
    currentPreviewPage = 1,
    onPagesCountChange,
}: ReportProps) {
    const orientation = settings.orientation;
    const [loading, setLoading] = useState(true);
    const [rows, setRows] = useState<TransactionRow[]>([]);
    const [summary, setSummary] = useState<TransactionSummary | null>(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [perPage, setPerPage] = useState(10);
    const [totalRecords, setTotalRecords] = useState(0);
    const [lastPage, setLastPage] = useState(1);

    useEffect(() => {
        setCurrentPage(1);
    }, [start, end, searchQuery]);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        const params = new URLSearchParams();
        if (start) params.set("start_date", start);
        if (end) params.set("end_date", end);
        if (isPrintPreview) {
            params.set("page", "1");
            params.set("per_page", "1000");
        } else {
            params.set("page", String(currentPage));
            params.set("per_page", String(perPage));
        }

        Promise.all([
            fetchJson<Paginated<TransactionRow>>(
                `/reports/transactions?${params.toString()}`,
            ),
            fetchJson<TransactionSummary>("/reports/transactions/summary"),
        ])
            .then(([list, sum]) => {
                if (cancelled) return;
                setRows(list.data);
                setTotalRecords(list.total);
                setLastPage(list.last_page);
                setSummary(sum);
            })
            .catch((err) => console.error("Transaction API error:", err))
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, [start, end, currentPage, perPage, isPrintPreview]);

    // ─── DERIVED VALUES ──────────────────────────────────────────────────────────
    const initialLoading = loading && rows.length === 0;
    const isRefreshing = loading && rows.length > 0;

    const filteredRows = useMemo(() => {
        if (!searchQuery) return rows;
        const q = searchQuery.toLowerCase();
        return rows.filter(
            (r) =>
                r.booking_reference.toLowerCase().includes(q) ||
                r.guest.toLowerCase().includes(q) ||
                (r.payment_method && r.payment_method.toLowerCase().includes(q)) ||
                r.booking_type.toLowerCase().includes(q),
        );
    }, [rows, searchQuery]);

    const txChunks = useMemo(
        () => paginateRows(filteredRows, orientation, settings.ending),
        [filteredRows, orientation, settings.ending],
    );
    const totalPreviewPages = Math.max(1, txChunks.length);

    useEffect(() => {
        if (isPrintPreview && onPagesCountChange) {
            onPagesCountChange(totalPreviewPages);
        }
    }, [isPrintPreview, totalPreviewPages, onPagesCountChange]);

    const dateRangeText =
        start && end ? `${dateFmt(start)} – ${dateFmt(end)}` : "All dates";
    const periodLower =
        dateRangeText.toLowerCase() === "all dates" ? "all dates" : dateRangeText;

    const totalPaid = filteredRows.reduce(
        (s, r) => s + (r.payment_status === "paid" ? Number(r.amount ?? 0) : 0),
        0,
    );

    const summarySentence =
        `A total of ${summary?.total_records ?? filteredRows.length} transaction` +
        `${(summary?.total_records ?? filteredRows.length) === 1 ? "" : "s"} recorded for ${periodLower}, ` +
        `with a total collected revenue of ₱${currencyPlain(summary?.total_revenue ?? totalPaid)}.`;

    const from = totalRecords === 0 ? 0 : (currentPage - 1) * perPage + 1;
    const to = Math.min(from + filteredRows.length - 1, totalRecords);

    // ─── PRINT COLUMNS ───────────────────────────────────────────────────────────
    const columns: DocColumn<TransactionRow>[] = [
        { key: "no", label: "No.", weight: 1, render: (_r, i) => i + 1 },
        {
            key: "ref",
            label: "Reference",
            weight: 4,
            nowrap: true,
            render: (r) => r.booking_reference,
        },
        {
            key: "type",
            label: "Type",
            weight: 2,
            nowrap: true,
            render: (r) => sentenceCase(r.booking_type),
        },
        {
            key: "guest",
            label: "Guest",
            weight: 4,
            confidential: true,
            render: (r) => r.guest,
        },
        {
            key: "method",
            label: "Method",
            weight: 2,
            render: (r) => r.payment_method ?? "—",
        },
        {
            key: "amount",
            label: "Amount",
            weight: 3,
            align: "right",
            nowrap: true,
            render: (r) =>
                `₱${currencyPlain(r.payment_status === "paid" ? r.amount : 0)}`,
        },
        {
            key: "refunded",
            label: "Refunded",
            weight: 2,
            align: "right",
            nowrap: true,
            render: (r) =>
                r.refunded_amount > 0
                    ? `₱${currencyPlain(r.refunded_amount)}`
                    : "—",
        },
        {
            key: "date",
            label: "Date",
            weight: 3,
            nowrap: true,
            render: (r) => dateFmt(r.date),
        },
    ];

    // ─── HANDLERS ────────────────────────────────────────────────────────────────
    const handlePerPageChange = (value: string) => {
        setPerPage(Number(value));
        setCurrentPage(1);
    };

    // ─── PRINT PREVIEW ───────────────────────────────────────────────────────────
    if (isPrintPreview) {
        if (initialLoading) return <Skeleton className="h-64 w-full" />;

        let startIdx = 0;
        return (
            <div
                className="space-y-4 print:space-y-0"
                data-loading={loading ? "true" : "false"}
            >
                {txChunks.map((chunk, idx) => {
                    const isCurrent = idx + 1 === currentPreviewPage;
                    const isLast = idx === txChunks.length - 1;
                    const chunkStart = startIdx;
                    startIdx += chunk.length;
                    return (
                        <div
                            key={idx}
                            className="preview-only-pages"
                            style={{ display: isCurrent ? "block" : "none" }}
                        >
                            <DocumentSheet
                                reportTitle="Transaction Report"
                                periodText={dateRangeText}
                                generatedText={new Date().toLocaleString("en-PH")}
                                pageNumber={idx + 1}
                                totalPages={totalPreviewPages}
                                isLastPage={isLast}
                                summarySentence={summarySentence}
                                containsPersonalInfo={includeGuestNames}
                                settings={settings}
                            >
                                <DocumentTable<TransactionRow>
                                    columns={columns}
                                    rows={chunk}
                                    startIndex={chunkStart}
                                    showTotal={isLast}
                                    totalLabel="Total Amount"
                                    totalValue={totalPaid}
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
                    Transaction Reports
                </h1>
                <p className="text-xs text-slate-500">
                    {dateRangeText} · Generated {new Date().toLocaleString("en-PH")}
                </p>
            </div>

            {/* ─── SUMMARY CARDS ───────────────────────────────────────────── */}
            <div className="grid grid-cols-2 gap-3">
                {initialLoading
                    ? Array.from({ length: 2 }).map((_, i) => (
                          <Skeleton key={i} className="h-[90px] rounded-xl bg-slate-200" />
                      ))
                    : [
                          {
                              label: "Total Transactions",
                              value: summary?.total_records ?? 0,
                              sub: "For the selected period",
                              tone: "slate" as const,
                              icon: <FileText className="size-5" />,
                          },
                          {
                              label: "Total Revenue",
                              value: currencyCompact(summary?.total_revenue),
                              sub: "Collected amount",
                              tone: "emerald" as const,
                              icon: <Banknote className="size-5" />,
                          },
                      ].map((card) => (
                          <StatCard
                              key={card.label}
                              icon={card.icon}
                              tone={card.tone}
                              label={card.label}
                              value={card.value}
                              sub={card.sub}
                          />
                      ))}
            </div>

            {/* ─── TRANSACTION LIST CARD ───────────────────────────────────── */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                {/* BANNER & FILTERS */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/60 px-4 py-3">
                    <div className="min-w-0 flex-1">
                        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
                            Transaction List
                        </h2>
                        <p className="truncate text-xs text-slate-500">
                            {totalRecords} transaction(s) found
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
                    ) : filteredRows.length === 0 ? (
                        <div className="py-12 text-center">
                            <p className="text-xs font-semibold text-slate-600">No transactions found.</p>
                        </div>
                    ) : (
                        filteredRows.map((r) => (
                            <div key={r.id} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="text-xs font-semibold text-slate-900 font-mono">
                                            {r.booking_reference}
                                        </p>
                                        <p className="truncate text-[11px] text-slate-500">
                                            {r.guest} · {sentenceCase(r.booking_type)}
                                        </p>
                                    </div>
                                    <div className="shrink-0">
                                        <p className="text-sm font-bold tabular-nums text-slate-900">
                                            {currency(r.payment_status === "paid" ? r.amount : 0)}
                                        </p>
                                    </div>
                                </div>
                                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                                    <div>
                                        <dt className="text-slate-400">Method</dt>
                                        <dd className="font-medium text-slate-700">
                                            {r.payment_method ?? "—"}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-slate-400">Date</dt>
                                        <dd className="text-slate-700">{dateFmt(r.date)}</dd>
                                    </div>
                                    <div>
                                        <dt className="text-slate-400">Refunded</dt>
                                        <dd className="font-medium tabular-nums text-slate-700">
                                            {r.refunded_amount > 0 ? currency(r.refunded_amount) : "—"}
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
                            <col className="w-[16%]" />
                            <col className="w-[10%]" />
                            <col className="w-[18%]" />
                            <col className="w-[12%]" />
                            <col className="w-[14%]" />
                            <col className="w-[14%]" />
                            <col className="w-[16%]" />
                        </colgroup>
                        <thead className="bg-slate-100/70">
                            <tr className="border-b border-slate-200">
                                <th className={`${thCls} text-left`}>Reference</th>
                                <th className={`${thCls} text-left`}>Type</th>
                                <th className={`${thCls} text-left`}>Guest</th>
                                <th className={`${thCls} text-left`}>Method</th>
                                <th className={`${thCls} text-right`}>Amount</th>
                                <th className={`${thCls} text-right`}>Refunded</th>
                                <th className={`${thCls} text-left`}>Date</th>
                            </tr>
                        </thead>
                        <tbody className={isRefreshing ? "opacity-60" : ""}>
                            {initialLoading ? (
                                Array.from({ length: 5 }).map((_, r) => (
                                    <tr key={r} className="border-b border-slate-100">
                                        {Array.from({ length: 7 }).map((_, c) => (
                                            <td key={c} className={tdCls}>
                                                <Skeleton className="h-4 w-full bg-slate-200" />
                                            </td>
                                        ))}
                                    </tr>
                                ))
                            ) : filteredRows.length === 0 ? (
                                <tr>
                                    <td colSpan={7}>
                                        <div className="py-16 text-center">
                                            <p className="font-semibold text-slate-600">No transactions found.</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                filteredRows.map((r) => (
                                    <tr key={r.id} className="border-b border-slate-100 hover:bg-emerald-50/40">
                                        <td className={`${tdCls} truncate font-mono text-xs font-medium text-slate-900`}>
                                            {r.booking_reference}
                                        </td>
                                        <td className={`${tdCls} truncate text-slate-600`}>
                                            {sentenceCase(r.booking_type)}
                                        </td>
                                        <td className={`${tdCls} truncate font-medium text-slate-900`}>
                                            {r.guest}
                                        </td>
                                        <td className={`${tdCls} truncate text-slate-600`}>
                                            {r.payment_method ?? "—"}
                                        </td>
                                        <td className={`${tdCls} text-right font-semibold tabular-nums text-slate-800`}>
                                            {currency(r.payment_status === "paid" ? r.amount : 0)}
                                        </td>
                                        <td className={`${tdCls} text-right font-semibold tabular-nums text-red-500`}>
                                            {r.refunded_amount > 0 ? currency(r.refunded_amount) : "—"}
                                        </td>
                                        <td className={`${tdCls} truncate tabular-nums text-slate-600`}>
                                            {dateFmt(r.date)}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* FOOTER PAGINATION */}
                {totalRecords > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/40 px-4 py-3">
                        <p className="text-xs text-slate-500">
                            Showing{" "}
                            <span className="font-semibold text-slate-700">{from}</span>–
                            <span className="font-semibold text-slate-700">{to}</span> of{" "}
                            <span className="font-semibold text-slate-700">{totalRecords}</span>{" "}
                            records · Page{" "}
                            <span className="font-semibold text-slate-700">{currentPage}</span> of{" "}
                            <span className="font-semibold text-slate-700">{lastPage}</span>
                        </p>

                        <div className="flex items-center gap-2">
                            <Select
                                value={String(perPage)}
                                onValueChange={handlePerPageChange}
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