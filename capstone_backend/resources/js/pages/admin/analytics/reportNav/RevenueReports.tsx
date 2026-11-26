import { useEffect, useMemo, useState } from "react";
import {
    ArrowDownRight,
    ArrowUpRight,
    Banknote,
    ChevronLeft,
    ChevronRight,
    DollarSign,
    Receipt,
    TrendingDown,
    TrendingUp,
    Wallet,
} from "lucide-react";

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
const selectTriggerCls =
    "h-8 w-[110px] gap-2 rounded-lg !border !border-slate-200 !bg-white px-3 text-xs font-medium text-slate-700 shadow-sm outline-none transition-colors hover:!border-slate-300 hover:!bg-slate-50 focus:!border-emerald-500 focus:!ring-2 focus:!ring-emerald-500/20 focus-visible:!border-emerald-500 focus-visible:!ring-2 focus-visible:!ring-emerald-500/20 data-[state=open]:!border-emerald-500 data-[state=open]:!ring-2 data-[state=open]:!ring-emerald-500/20";
const selectContentCls =
    "rounded-lg border border-slate-200 bg-white p-1 shadow-md outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0";
const selectItemCls =
    "cursor-pointer rounded-md py-2 pl-2 pr-8 text-xs font-medium text-slate-700 focus:bg-emerald-50 focus:text-emerald-700 data-[state=checked]:font-semibold data-[state=checked]:text-emerald-700";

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
    indigo: "bg-indigo-100 text-indigo-700",
    orange: "bg-orange-100 text-orange-700",
} as const;

// ─── SMALL UI PIECES ────────────────────────────────────────────────────────────
function StatCard({
    icon,
    tone,
    label,
    value,
    sub,
    className = "",
    valueClassName = "",
}: {
    icon: React.ReactNode;
    tone: keyof typeof TONE_CLS;
    label: string;
    value: string | number;
    sub: string;
    className?: string;
    valueClassName?: string;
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
                <p
                    className={`truncate text-lg font-bold tabular-nums ${valueClassName || "text-slate-900"}`}
                >
                    {value}
                </p>
                <p className="truncate text-[11px] text-slate-500">{sub}</p>
            </div>
        </div>
    );
}

// ─── MAIN COMPONENT ─────────────────────────────────────────────────────────────
export default function RevenueReports({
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
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(10);

    useEffect(() => {
        setPage(1);
    }, [start, end, searchQuery]);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        const params = start && end ? `?from=${start}&to=${end}` : "";
        Promise.all([
            fetchJson<DashboardIndexResponse>("/dashboard"),
            params
                ? fetchJson<{ financialRangeTrend: FinancialTrendPoint[] }>(
                      `/dashboard/financial-range${params}`,
                  )
                : Promise.resolve(null),
        ])
            .then(([dash, range]) => {
                if (cancelled) return;
                setStats(dash.stats);
                setTrend(
                    range ? range.financialRangeTrend : dash.financialTrend || [],
                );
            })
            .catch((err) => console.error("Revenue API error:", err))
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, [start, end]);

    // ─── DERIVED VALUES ──────────────────────────────────────────────────────────
    const initialLoading = loading && trend.length === 0;
    const isRefreshing = loading && trend.length > 0;

    const filteredTrend = useMemo(() => {
        if (!searchQuery) return trend;
        const q = searchQuery.toLowerCase();
        return trend.filter(
            (t) => t.name.toLowerCase().includes(q) || t.date.includes(q),
        );
    }, [trend, searchQuery]);

    const totalGrossRevenue = filteredTrend.reduce(
        (s, r) => s + (r.gross_revenue ?? r.revenue),
        0,
    );
    const totalRefunds = filteredTrend.reduce((s, r) => s + (r.refunds ?? 0), 0);
    const totalRevenue = filteredTrend.reduce((s, r) => s + r.revenue, 0);
    const totalExpenses = filteredTrend.reduce((s, r) => s + r.expenses, 0);
    const totalProfit = filteredTrend.reduce((s, r) => s + r.profit, 0);

    const dateRangeText =
        start && end ? `${dateFmt(start)} – ${dateFmt(end)}` : "All dates";
    const periodLower =
        dateRangeText.toLowerCase() === "all dates" ? "all dates" : dateRangeText;

    const marginLabel = (r: FinancialTrendPoint) =>
        r.revenue !== 0 ? `${((r.profit / r.revenue) * 100).toFixed(1)}%` : "—";

    const summarySentence =
        `Gross revenue for ${periodLower} was ₱${currencyPlain(totalGrossRevenue)}, with ` +
        `₱${currencyPlain(totalRefunds)} in refunds, for net revenue of ₱${currencyPlain(totalRevenue)}. ` +
        `Against expenses of ₱${currencyPlain(totalExpenses)}, this resulted in a net profit of ` +
        `₱${currencyPlain(totalProfit)}.`;

    const trendChunks = useMemo(
        () => paginateRows(filteredTrend, orientation, settings.ending),
        [filteredTrend, orientation, settings.ending],
    );
    const totalPreviewPages = Math.max(1, trendChunks.length);

    useEffect(() => {
        if (isPrintPreview && onPagesCountChange) {
            onPagesCountChange(totalPreviewPages);
        }
    }, [isPrintPreview, totalPreviewPages, onPagesCountChange]);

    // ─── PAGINATION (SCREEN) ─────────────────────────────────────────────────────
    // Since the API returns all data at once for trends, we paginate client-side.
    const totalRecords = filteredTrend.length;
    const lastPage = Math.max(1, Math.ceil(totalRecords / perPage));
    const paginatedTrend = useMemo(() => {
        const startIdx = (page - 1) * perPage;
        return filteredTrend.slice(startIdx, startIdx + perPage);
    }, [filteredTrend, page, perPage]);

    const from = totalRecords === 0 ? 0 : (page - 1) * perPage + 1;
    const to = Math.min(from + paginatedTrend.length - 1, totalRecords);

    // ─── PRINT COLUMNS ───────────────────────────────────────────────────────────
    const columns: DocColumn<FinancialTrendPoint>[] = [
        { key: "no", label: "No.", weight: 1, render: (_r, i) => i + 1 },
        { key: "date", label: "Date", weight: 3, render: (r) => r.name },
        {
            key: "gross",
            label: "Gross",
            weight: 3,
            align: "right",
            render: (r) => `₱${currencyPlain(r.gross_revenue ?? r.revenue)}`,
        },
        {
            key: "refunds",
            label: "Refunds",
            weight: 3,
            align: "right",
            render: (r) => `₱${currencyPlain(r.refunds ?? 0)}`,
        },
        {
            key: "revenue",
            label: "Net Revenue",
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
        {
            key: "margin",
            label: "Margin",
            weight: 2,
            align: "right",
            render: (r) => marginLabel(r),
        },
    ];

    // ─── HANDLERS ────────────────────────────────────────────────────────────────
    const handlePerPageChange = (value: string) => {
        setPerPage(Number(value));
        setPage(1);
    };

    // ─── PRINT PREVIEW ───────────────────────────────────────────────────────────
    if (isPrintPreview) {
        if (initialLoading) return <Skeleton className="h-64 w-full" />;

        let startIdx = 0;
        return (
            <div className="space-y-4 print:space-y-0">
                {trendChunks.map((chunk, idx) => {
                    const isCurrent = idx + 1 === currentPreviewPage;
                    const isLast = idx === trendChunks.length - 1;
                    const chunkStart = startIdx;
                    startIdx += chunk.length;
                    return (
                        <div
                            key={idx}
                            className="preview-only-pages"
                            style={{ display: isCurrent ? "block" : "none" }}
                        >
                            <DocumentSheet
                                reportTitle="Revenue Report"
                                periodText={dateRangeText}
                                generatedText={new Date().toLocaleString("en-PH")}
                                pageNumber={idx + 1}
                                totalPages={totalPreviewPages}
                                isLastPage={isLast}
                                summarySentence={summarySentence}
                                containsPersonalInfo={includeGuestNames}
                                settings={settings}
                            >
                                <DocumentTable<FinancialTrendPoint>
                                    columns={columns}
                                    rows={chunk}
                                    startIndex={chunkStart}
                                    showTotal={isLast}
                                    totalLabel="Total Net Revenue"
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
                    Revenue Reports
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
                              label: "Net Revenue",
                              value: currencyCompact(totalRevenue),
                              sub: "Gross minus refunds",
                              tone: "emerald" as const,
                              icon: <Banknote className="size-5" />,
                              valueClass: "text-slate-900",
                          },
                          {
                              label: "Expenses",
                              value: currencyCompact(totalExpenses),
                              sub: "Total operational costs",
                              tone: "orange" as const,
                              icon: <Receipt className="size-5" />,
                              valueClass: "text-slate-900",
                          },
                          {
                              label: "Net Profit",
                              value: currencyCompact(totalProfit),
                              sub: totalProfit >= 0 ? "Profitable period" : "Operating at a loss",
                              tone: totalProfit >= 0 ? "emerald" as const : "red" as const,
                              icon:
                                  totalProfit >= 0 ? (
                                      <TrendingUp className="size-5" />
                                  ) : (
                                      <TrendingDown className="size-5" />
                                  ),
                              valueClass: totalProfit >= 0 ? "text-emerald-600" : "text-red-600",
                          },
                          {
                              label: "Refunds",
                              value: currencyCompact(totalRefunds),
                              sub: "Returned to guests",
                              tone: "red" as const,
                              icon: <ArrowDownRight className="size-5" />,
                              valueClass: "text-red-600",
                          },
                      ].map((card, i) => (
                          <StatCard
                              key={card.label}
                              icon={card.icon}
                              tone={card.tone}
                              label={card.label}
                              value={card.value}
                              sub={card.sub}
                              valueClassName={card.valueClass}
                              className={i === 3 ? "col-span-2 md:col-span-1" : ""}
                          />
                      ))}
            </div>

            {/* ─── REVENUE BREAKDOWN CARD ──────────────────────────────────── */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                {/* BANNER */}
                <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50/60 px-4 py-3">
                    <div className="min-w-0 flex-1">
                        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
                            Revenue Breakdown
                        </h2>
                        <p className="truncate text-xs text-slate-500">
                            Daily breakdown of gross revenue, refunds, and profit
                        </p>
                    </div>
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold tabular-nums text-emerald-700">
                        {totalRecords} day(s)
                    </span>
                </div>

                {/* MOBILE: card list (below md) */}
                <div className={`space-y-2 p-3 md:hidden ${isRefreshing ? "opacity-60" : ""}`}>
                    {initialLoading ? (
                        Array.from({ length: 3 }).map((_, i) => (
                            <Skeleton key={i} className="h-28 w-full rounded-xl bg-slate-200" />
                        ))
                    ) : paginatedTrend.length === 0 ? (
                        <div className="py-12 text-center">
                            <p className="text-xs font-semibold text-slate-600">No revenue data found.</p>
                        </div>
                    ) : (
                        paginatedTrend.map((row) => {
                            const hasMargin = row.revenue !== 0;
                            const margin = hasMargin ? (row.profit / row.revenue) * 100 : 0;
                            return (
                                <div key={row.date} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="text-xs font-semibold text-slate-900">
                                                {row.name}
                                            </p>
                                            <p className="truncate text-[11px] text-slate-500">
                                                {row.date}
                                            </p>
                                        </div>
                                        <div className="shrink-0 text-right">
                                            <p className={`text-sm font-bold tabular-nums ${row.profit >= 0 ? "text-blue-600" : "text-red-600"}`}>
                                                {currency(row.profit)}
                                            </p>
                                            <p className={`text-[10px] tabular-nums ${!hasMargin ? "text-slate-400" : margin >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                                                {hasMargin ? `${margin.toFixed(1)}% margin` : "—"}
                                            </p>
                                        </div>
                                    </div>
                                    <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                                        <div>
                                            <dt className="text-slate-400">Gross</dt>
                                            <dd className="font-semibold tabular-nums text-emerald-600">
                                                {currency(row.gross_revenue ?? row.revenue)}
                                            </dd>
                                        </div>
                                        <div>
                                            <dt className="text-slate-400">Refunds</dt>
                                            <dd className="font-semibold tabular-nums text-red-600">
                                                {row.refunds ? `(${currency(row.refunds)})` : currency(0)}
                                            </dd>
                                        </div>
                                        <div>
                                            <dt className="text-slate-400">Net Revenue</dt>
                                            <dd className={`font-semibold tabular-nums ${row.revenue >= 0 ? "text-slate-800" : "text-red-600"}`}>
                                                {currency(row.revenue)}
                                            </dd>
                                        </div>
                                        <div>
                                            <dt className="text-slate-400">Expenses</dt>
                                            <dd className="font-semibold tabular-nums text-orange-600">
                                                {currency(row.expenses)}
                                            </dd>
                                        </div>
                                    </dl>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* DESKTOP / TABLET: compact table (md and up) — NO HORIZONTAL SCROLL */}
                <div className="hidden md:block">
                    <table className="w-full table-fixed text-xs">
                        <colgroup>
                            <col className="w-[14%]" />
                            <col className="w-[14%]" />
                            <col className="w-[14%]" />
                            <col className="w-[14%]" />
                            <col className="w-[14%]" />
                            <col className="w-[16%]" />
                            <col className="w-[14%]" />
                        </colgroup>
                        <thead className="bg-slate-100/70">
                            <tr className="border-b border-slate-200">
                                <th className={`${thCls} text-left`}>Date</th>
                                <th className={`${thCls} text-right`}>Gross</th>
                                <th className={`${thCls} text-right`}>Refunds</th>
                                <th className={`${thCls} text-right`}>Net Revenue</th>
                                <th className={`${thCls} text-right`}>Expenses</th>
                                <th className={`${thCls} text-right`}>Profit</th>
                                <th className={`${thCls} text-right`}>Margin</th>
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
                            ) : paginatedTrend.length === 0 ? (
                                <tr>
                                    <td colSpan={7}>
                                        <div className="py-16 text-center">
                                            <p className="font-semibold text-slate-600">No revenue data found.</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                paginatedTrend.map((row) => {
                                    const hasMargin = row.revenue !== 0;
                                    const margin = hasMargin ? (row.profit / row.revenue) * 100 : 0;
                                    return (
                                        <tr key={row.date} className="border-b border-slate-100 hover:bg-emerald-50/40">
                                            <td className={`${tdCls} truncate font-medium text-slate-900`}>
                                                {row.name}
                                            </td>
                                            <td className={`${tdCls} text-right font-semibold tabular-nums text-emerald-600`}>
                                                {currency(row.gross_revenue ?? row.revenue)}
                                            </td>
                                            <td className={`${tdCls} text-right font-semibold tabular-nums text-red-600`}>
                                                {row.refunds ? `(${currency(row.refunds)})` : currency(0)}
                                            </td>
                                            <td className={`${tdCls} text-right font-semibold tabular-nums ${row.revenue >= 0 ? "text-slate-900" : "text-red-600"}`}>
                                                {currency(row.revenue)}
                                            </td>
                                            <td className={`${tdCls} text-right font-semibold tabular-nums text-orange-600`}>
                                                {currency(row.expenses)}
                                            </td>
                                            <td className={`${tdCls} text-right font-bold tabular-nums ${row.profit >= 0 ? "text-blue-600" : "text-red-600"}`}>
                                                {currency(row.profit)}
                                            </td>
                                            <td className={`${tdCls} text-right font-semibold tabular-nums ${!hasMargin ? "text-slate-400" : margin >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                                                {hasMargin ? `${margin.toFixed(1)}%` : "—"}
                                            </td>
                                        </tr>
                                    );
                                })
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
                            <span className="font-semibold text-slate-700">{page}</span> of{" "}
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
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                disabled={page <= 1}
                                className={pageBtnCls}
                            >
                                <ChevronLeft className="size-3.5" />
                                Prev
                            </button>
                            <span className="flex h-8 min-w-8 items-center justify-center rounded-lg bg-emerald-600 px-2 text-xs font-semibold tabular-nums text-white">
                                {page}
                            </span>
                            <button
                                type="button"
                                onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
                                disabled={page >= lastPage}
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