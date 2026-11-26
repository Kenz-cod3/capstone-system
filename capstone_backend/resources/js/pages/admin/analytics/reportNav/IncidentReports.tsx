import { useEffect, useMemo, useState } from "react";
import {
    AlertTriangle,
    ChevronLeft,
    ChevronRight,
    HelpCircle,
    Search,
    ShieldAlert,
} from "lucide-react";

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
    dateFmt,
    sentenceCase,
    fetchJson,
    DocumentSheet,
    DocumentTable,
    type ReportProps,
    type IncidentRow,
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
    orange: "bg-orange-100 text-orange-700",
} as const;

// ─── BADGE HELPERS ──────────────────────────────────────────────────────────────
const getTypeBadge = (type: string) => {
    const t = (type || "").toLowerCase();
    let cls = "border-slate-200 bg-slate-100 text-slate-600";
    if (t === "damaged") cls = "border-red-200 bg-red-50 text-red-700";
    else if (t === "lost") cls = "border-orange-200 bg-orange-50 text-orange-700";
    else if (t === "found") cls = "border-blue-200 bg-blue-50 text-blue-700";

    return <span className={`${badgeBase} ${cls}`}>{sentenceCase(type)}</span>;
};

const getStatusBadge = (status: string) => {
    const s = (status || "").toLowerCase();
    let cls = "border-slate-200 bg-slate-100 text-slate-600";
    if (s === "pending") cls = "border-amber-200 bg-amber-50 text-amber-700";
    else if (s === "repairing") cls = "border-blue-200 bg-blue-50 text-blue-700";
    else if (s === "resolved") cls = "border-emerald-200 bg-emerald-50 text-emerald-700";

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
export default function IncidentReports({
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
    const [rows, setRows] = useState<IncidentRow[]>([]);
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

        fetchJson<Paginated<IncidentRow>>(`/reports/incidents?${params.toString()}`)
            .then((data) => {
                if (cancelled) return;
                setRows(data.data);
                setTotalRecords(data.total);
                setLastPage(data.last_page);
            })
            .catch((err) => console.error("Incident API error:", err))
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
                (r.room?.room_number && r.room.room_number.toLowerCase().includes(q)) ||
                r.report_type.toLowerCase().includes(q) ||
                r.status.toLowerCase().includes(q) ||
                r.note.toLowerCase().includes(q),
        );
    }, [rows, searchQuery]);

    const incChunks = useMemo(
        () => paginateRows(filteredRows, orientation, settings.ending),
        [filteredRows, orientation, settings.ending],
    );
    const totalPreviewPages = Math.max(1, incChunks.length);

    useEffect(() => {
        if (isPrintPreview && onPagesCountChange) {
            onPagesCountChange(totalPreviewPages);
        }
    }, [isPrintPreview, totalPreviewPages, onPagesCountChange]);

    const byType = {
        damaged: filteredRows.filter((r) => r.report_type === "damaged").length,
        lost: filteredRows.filter((r) => r.report_type === "lost").length,
        found: filteredRows.filter((r) => r.report_type === "found").length,
    };

    const dateRangeText =
        start && end ? `${dateFmt(start)} – ${dateFmt(end)}` : "All dates";
    const periodLower =
        dateRangeText.toLowerCase() === "all dates" ? "all dates" : dateRangeText;

    const summarySentence =
        `A total of ${filteredRows.length} incident${filteredRows.length === 1 ? "" : "s"} recorded for ${periodLower}: ` +
        `${byType.damaged} damaged, ${byType.lost} lost, and ${byType.found} found.`;

    const from = totalRecords === 0 ? 0 : (currentPage - 1) * perPage + 1;
    const to = Math.min(from + filteredRows.length - 1, totalRecords);

    // ─── PRINT COLUMNS ───────────────────────────────────────────────────────────
    const columns: DocColumn<IncidentRow>[] = [
        { key: "no", label: "No.", weight: 1, render: (_r, i) => i + 1 },
        {
            key: "room",
            label: "Room",
            weight: 2,
            nowrap: true,
            render: (r) => r.room?.room_number ?? "—",
        },
        {
            key: "type",
            label: "Type",
            weight: 2,
            render: (r) => sentenceCase(r.report_type),
        },
        {
            key: "status",
            label: "Status",
            weight: 2,
            render: (r) => sentenceCase(r.status),
        },
        {
            key: "note",
            label: "Note",
            weight: 6,
            wrap: true,
            render: (r) => r.note,
        },
        {
            key: "reportedBy",
            label: "Reported By",
            weight: 3,
            confidential: true,
            render: (r) =>
                r.cleaner
                    ? `${r.cleaner.first_name ?? ""} ${r.cleaner.last_name ?? ""}`.trim()
                    : "—",
        },
        {
            key: "reported",
            label: "Reported",
            weight: 3,
            nowrap: true,
            render: (r) => dateFmt(r.reported_at),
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
                {incChunks.map((chunk, idx) => {
                    const isCurrent = idx + 1 === currentPreviewPage;
                    const isLast = idx === incChunks.length - 1;
                    const chunkStart = startIdx;
                    startIdx += chunk.length;
                    return (
                        <div
                            key={idx}
                            className="preview-only-pages"
                            style={{ display: isCurrent ? "block" : "none" }}
                        >
                            <DocumentSheet
                                reportTitle="Incident Report"
                                periodText={dateRangeText}
                                generatedText={new Date().toLocaleString("en-PH")}
                                pageNumber={idx + 1}
                                totalPages={totalPreviewPages}
                                isLastPage={isLast}
                                summarySentence={summarySentence}
                                containsPersonalInfo={includeGuestNames}
                                settings={settings}
                            >
                                <DocumentTable<IncidentRow>
                                    columns={columns}
                                    rows={chunk}
                                    startIndex={chunkStart}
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
                    Incident Reports
                </h1>
                <p className="text-xs text-slate-500">
                    {dateRangeText} · Generated {new Date().toLocaleString("en-PH")}
                </p>
            </div>

            {/* ─── SUMMARY CARDS ───────────────────────────────────────────── */}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {initialLoading
                    ? Array.from({ length: 3 }).map((_, i) => (
                          <Skeleton key={i} className="h-[90px] rounded-xl bg-slate-200" />
                      ))
                    : [
                          {
                              label: "Damaged",
                              value: byType.damaged,
                              sub: "Items or property broken",
                              tone: "red" as const,
                              icon: <ShieldAlert className="size-5" />,
                          },
                          {
                              label: "Lost",
                              value: byType.lost,
                              sub: "Missing items",
                              tone: "orange" as const,
                              icon: <AlertTriangle className="size-5" />,
                          },
                          {
                              label: "Found",
                              value: byType.found,
                              sub: "Recovered items",
                              tone: "blue" as const,
                              icon: <HelpCircle className="size-5" />,
                          },
                      ].map((card, i) => (
                          <StatCard
                              key={card.label}
                              icon={card.icon}
                              tone={card.tone}
                              label={card.label}
                              value={card.value}
                              sub={card.sub}
                              className={i === 2 ? "col-span-2 md:col-span-1" : ""}
                          />
                      ))}
            </div>

            {/* ─── INCIDENT LIST CARD ──────────────────────────────────────── */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                {/* BANNER & SEARCH */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/60 px-4 py-3">
                    <div className="min-w-0 flex-1">
                        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
                            Incident List
                        </h2>
                        <p className="truncate text-xs text-slate-500">
                            {totalRecords} incident(s) recorded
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
                            <p className="text-xs font-semibold text-slate-600">No incidents found.</p>
                        </div>
                    ) : (
                        filteredRows.map((r) => (
                            <div key={r.id} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="text-xs font-semibold text-slate-900">
                                            Room {r.room?.room_number ?? "—"}
                                        </p>
                                        <p className="truncate text-[11px] text-slate-500">
                                            {dateFmt(r.reported_at)}
                                        </p>
                                    </div>
                                    <div className="flex shrink-0 flex-col items-end gap-1">
                                        {getTypeBadge(r.report_type)}
                                        {getStatusBadge(r.status)}
                                    </div>
                                </div>
                                <p className="mt-2 line-clamp-2 text-xs text-slate-600">
                                    {r.note || "—"}
                                </p>
                                <dl className="mt-2 grid grid-cols-1 gap-x-3 gap-y-1.5 text-[11px]">
                                    <div>
                                        <dt className="text-slate-400">Reported by</dt>
                                        <dd className="truncate font-medium text-slate-700">
                                            {r.cleaner
                                                ? `${r.cleaner.first_name ?? ""} ${r.cleaner.last_name ?? ""}`.trim()
                                                : "—"}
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
                            <col className="w-[10%]" />
                            <col className="w-[12%]" />
                            <col className="w-[12%]" />
                            <col className="w-[30%]" />
                            <col className="w-[18%]" />
                            <col className="w-[18%]" />
                        </colgroup>
                        <thead className="bg-slate-100/70">
                            <tr className="border-b border-slate-200">
                                <th className={`${thCls} text-left`}>Room</th>
                                <th className={`${thCls} text-left`}>Type</th>
                                <th className={`${thCls} text-left`}>Status</th>
                                <th className={`${thCls} text-left`}>Note</th>
                                <th className={`${thCls} text-left`}>Reported by</th>
                                <th className={`${thCls} text-left`}>Reported</th>
                            </tr>
                        </thead>
                        <tbody className={isRefreshing ? "opacity-60" : ""}>
                            {initialLoading ? (
                                Array.from({ length: 5 }).map((_, r) => (
                                    <tr key={r} className="border-b border-slate-100">
                                        {Array.from({ length: 6 }).map((_, c) => (
                                            <td key={c} className={tdCls}>
                                                <Skeleton className="h-4 w-full bg-slate-200" />
                                            </td>
                                        ))}
                                    </tr>
                                ))
                            ) : filteredRows.length === 0 ? (
                                <tr>
                                    <td colSpan={6}>
                                        <div className="py-16 text-center">
                                            <p className="font-semibold text-slate-600">No incidents found.</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                filteredRows.map((r) => (
                                    <tr key={r.id} className="border-b border-slate-100 hover:bg-emerald-50/40">
                                        <td className={`${tdCls} truncate font-medium text-slate-900`}>
                                            {r.room?.room_number ?? "—"}
                                        </td>
                                        <td className={tdCls}>
                                            {getTypeBadge(r.report_type)}
                                        </td>
                                        <td className={tdCls}>
                                            {getStatusBadge(r.status)}
                                        </td>
                                        <td
                                            className={`${tdCls} truncate text-slate-600`}
                                            title={r.note ?? undefined}
                                        >
                                            {r.note || "—"}
                                        </td>
                                        <td className={`${tdCls} truncate text-slate-600`}>
                                            {r.cleaner
                                                ? `${r.cleaner.first_name ?? ""} ${r.cleaner.last_name ?? ""}`.trim()
                                                : "—"}
                                        </td>
                                        <td className={`${tdCls} truncate tabular-nums text-slate-600`}>
                                            {dateFmt(r.reported_at)}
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