import { useEffect, useMemo, useState } from "react";
import {
    BedDouble,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock,
    Hotel,
    Loader2,
    ShieldAlert,
    Wrench,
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
    dateFmt,
    fetchJson,
    paginateRows as originalPaginateRows, // renamed to avoid conflict
    DocumentSheet,
    DocumentTable,
    type ReportProps,
    type DocColumn,
} from "../Reports";

// ─── TYPES ──────────────────────────────────────────────────────────────────────
type CleaningLogRow = {
    id: number;
    room_number: string | null;
    room_type: string | null;
    housekeeper_name: string | null;
    started_at: string | null;
    completed_at: string | null;
    duration_minutes: number | null;
    booking_id: number | null;
    has_damage: boolean;
    incident_count: number;
    pending_count: number;
    repairing_count: number;
    resolved_count: number;
    damage_summary: {
        report_type: string;
        note: string;
        status: string;
        damage_cost: number | null;
        resolved_by: string | null;
        resolved_at: string | null;
    } | null;
    incidents: Array<{
        id: number;
        report_type: string;
        note: string;
        status: string;
        damage_cost: number | null;
        resolved_by: string | null;
        resolved_by_role: string | null;
        resolved_at: string | null;
        reported_at: string | null;
    }>;
};

type HousekeepingResponse = {
    summary: {
        total_preparing_rooms: number;
        total_ongoing_rooms: number;
        total_available_rooms: number;
        total_reserved_rooms: number;
        total_occupied_rooms: number;
        total_maintenance_rooms: number;
    };
    cleaning_logs: {
        data: CleaningLogRow[];
        current_page: number;
        last_page: number;
        per_page: number;
        total: number;
    };
};

type PrintRow = {
    id: number;
    room: string;
    type: string;
    housekeeper: string;
    started: string;
    completed: string;
    duration: string;
    damage: string;
    incidentWords: string;
    status: string;
};

type SummaryRow = { name: string; value: number };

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
    purple: "bg-purple-100 text-purple-700",
} as const;

// ─── HELPERS ────────────────────────────────────────────────────────────────────
const fmtDate = (v: string | null) =>
    v
        ? new Date(v).toLocaleString("en-PH", {
              dateStyle: "medium",
              timeStyle: "short",
          })
        : "—";

const fmtDuration = (mins: number | null) => {
    if (mins === null || mins === undefined) return "—";
    if (mins < 60) return `${mins}m`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `${h}h ${m}m` : `${h}h`;
};

const titleCase = (s: string | null) =>
    s ? s.charAt(0).toUpperCase() + s.slice(1) : "—";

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

function StatusBadge({ completed, hasDamage }: { completed: boolean; hasDamage: boolean }) {
    if (!completed) {
        return (
            <span className={`${badgeBase} border-amber-200 bg-amber-50 text-amber-700`}>
                Ongoing
            </span>
        );
    }
    if (hasDamage) {
        return (
            <span className={`${badgeBase} border-red-200 bg-red-50 text-red-700`}>
                Cleaned (Damage)
            </span>
        );
    }
    return (
        <span className={`${badgeBase} border-emerald-200 bg-emerald-50 text-emerald-700`}>
            Cleaned
        </span>
    );
}

// ─── MAIN COMPONENT ─────────────────────────────────────────────────────────────
export default function HousekeepingReports({
    start,
    end,
    isPrintPreview,
    currentPreviewPage = 1,
    onPagesCountChange,
    includeGuestNames,
    settings = DEFAULT_SETTINGS,
}: ReportProps) {
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState<HousekeepingResponse | null>(null);
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(10);

    useEffect(() => {
        setPage(1);
    }, [start, end]);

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
            params.set("page", String(page));
            params.set("per_page", String(perPage));
        }

        fetchJson<HousekeepingResponse>(`/reports/housekeeping?${params.toString()}`)
            .then((d) => !cancelled && setData(d))
            .catch((err) => console.error("Housekeeping API error:", err))
            .finally(() => !cancelled && setLoading(false));

        return () => {
            cancelled = true;
        };
    }, [start, end, page, perPage, isPrintPreview]);

    // ─── DERIVED VALUES ──────────────────────────────────────────────────────────
    const initialLoading = loading && !data;
    const isRefreshing = loading && !!data;

    const summary = data?.summary ?? {
        total_preparing_rooms: 0,
        total_ongoing_rooms: 0,
        total_available_rooms: 0,
        total_reserved_rooms: 0,
        total_occupied_rooms: 0,
        total_maintenance_rooms: 0,
    };

    const logs = useMemo(() => data?.cleaning_logs?.data ?? [], [data]);
    const pagination = data?.cleaning_logs;
    const lastPage = pagination?.last_page ?? 1;
    const totalRecords = pagination?.total ?? 0;
    const currentPage = pagination?.current_page ?? page;

    const from = totalRecords === 0 ? 0 : (currentPage - 1) * perPage + 1;
    const to = Math.min(from + logs.length - 1, totalRecords);

    const dateRangeText =
        start && end ? `${dateFmt(start)} – ${dateFmt(end)}` : "All dates";
    const periodLower =
        dateRangeText.toLowerCase() === "all dates" ? "all dates" : dateRangeText;

    const summaryCards = [
        {
            label: "Preparing",
            value: summary.total_preparing_rooms,
            sub: "Being prepped",
            tone: "amber" as const,
            icon: <Clock className="size-5" />,
        },
        {
            label: "Ongoing",
            value: summary.total_ongoing_rooms,
            sub: "Cleaning ongoing",
            tone: "blue" as const,
            icon: <Loader2 className="size-5" />,
        },
        {
            label: "Available",
            value: summary.total_available_rooms,
            sub: "Ready for guests",
            tone: "emerald" as const,
            icon: <CheckCircle2 className="size-5" />,
        },
        {
            label: "Reserved",
            value: summary.total_reserved_rooms,
            sub: "Booked for today",
            tone: "purple" as const,
            icon: <Hotel className="size-5" />,
        },
        {
            label: "Occupied",
            value: summary.total_occupied_rooms,
            sub: "Currently stayed in",
            tone: "slate" as const,
            icon: <BedDouble className="size-5" />,
        },
        {
            label: "Maintenance",
            value: summary.total_maintenance_rooms,
            sub: "Out of service",
            tone: "red" as const,
            icon: <Wrench className="size-5" />,
        },
    ];

    const summarySentence =
        `Housekeeping status for ${periodLower}: ` +
        `${summary.total_preparing_rooms} preparing, ${summary.total_ongoing_rooms} ongoing, ` +
        `${summary.total_available_rooms} available, ${summary.total_reserved_rooms} reserved, ` +
        `${summary.total_occupied_rooms} occupied, and ${summary.total_maintenance_rooms} under maintenance. ` +
        `Total cleaning logs: ${totalRecords}.`;

    // ─── PRINT DATA ──────────────────────────────────────────────────────────────
    const printRows = useMemo<PrintRow[]>(() => {
        return logs.map((log) => {
            let incidentWords = "—";
            if (log.incidents && log.incidents.length > 0) {
                incidentWords = log.incidents
                    .map((i) => {
                        const type = titleCase(i.report_type);
                        return `${type}: ${i.note}`;
                    })
                    .join(", ");
            }

            return {
                id: log.id,
                room: log.room_number ?? "—",
                type: log.room_type ?? "—",
                housekeeper: log.housekeeper_name ?? "—",
                started: fmtDate(log.started_at),
                completed: log.completed_at ? fmtDate(log.completed_at) : "In progress",
                duration: fmtDuration(log.duration_minutes),
                damage: log.has_damage ? "Yes" : "No",
                incidentWords: incidentWords,
                status: log.completed_at
                    ? log.has_damage
                        ? "Cleaned (w/ damage)"
                        : "Cleaned"
                    : "Ongoing",
            };
        });
    }, [logs]);

    const chunks = useMemo(
        () => originalPaginateRows<PrintRow>(printRows, settings.orientation, settings.ending),
        [printRows, settings.orientation, settings.ending],
    );

    useEffect(() => {
        if (isPrintPreview) onPagesCountChange?.(chunks.length);
    }, [isPrintPreview, chunks.length, onPagesCountChange]);

    // ─── PRINT COLUMNS ───────────────────────────────────────────────────────────
    const columns: DocColumn<PrintRow>[] = [
        { key: "no", label: "No.", weight: 1, render: (_r, i) => i + 1 },
        { key: "room", label: "Room", weight: 2, render: (r) => r.room },
        { key: "type", label: "Type", weight: 3, render: (r) => r.type },
        { key: "housekeeper", label: "Housekeeper", weight: 4, render: (r) => r.housekeeper },
        { key: "started", label: "Started", weight: 4, render: (r) => r.started },
        { key: "completed", label: "Completed", weight: 4, render: (r) => r.completed },
        { key: "duration", label: "Duration", weight: 2, align: "right", render: (r) => r.duration },
        { key: "damage", label: "Damage", weight: 2, align: "center", render: (r) => r.damage },
        { key: "incidentWords", label: "Incidents", weight: 5, render: (r) => r.incidentWords },
        { key: "status", label: "Status", weight: 4, render: (r) => r.status },
    ];

    const summaryRows: SummaryRow[] = summaryCards.map((c) => ({
        name: c.label,
        value: c.value,
    }));

    const summaryColumns: DocColumn<SummaryRow>[] = [
        { key: "no", label: "No.", weight: 1, render: (_r, i) => i + 1 },
        { key: "name", label: "Category", weight: 6, render: (r) => r.name },
        { key: "value", label: "Count", weight: 2, align: "right", render: (r) => r.value },
    ];

    // ─── HANDLERS ────────────────────────────────────────────────────────────────
    const handlePerPageChange = (value: string) => {
        setPerPage(Number(value));
        setPage(1);
    };

    // ─── PRINT PREVIEW ───────────────────────────────────────────────────────────
    if (isPrintPreview) {
        if (initialLoading) return <Skeleton className="h-64 w-full" />;

        return (
            <div className="space-y-4 print:space-y-0">
                {chunks.map((chunk, idx) => {
                    const isCurrent = idx + 1 === currentPreviewPage;
                    const isLast = idx === chunks.length - 1;
                    const chunkStart = chunks
                        .slice(0, idx)
                        .reduce((n, c) => n + c.length, 0);

                    return (
                        <div
                            key={idx}
                            className="preview-only-pages"
                            style={{ display: isCurrent ? "block" : "none" }}
                        >
                            <DocumentSheet
                                reportTitle="Housekeeping Report"
                                periodText={dateRangeText}
                                generatedText={new Date().toLocaleString("en-PH")}
                                pageNumber={idx + 1}
                                totalPages={chunks.length}
                                isLastPage={isLast}
                                summarySentence={summarySentence}
                                containsPersonalInfo={includeGuestNames}
                                settings={settings}
                            >
                                {idx === 0 && (
                                    <div className="mb-4">
                                        <h3 className="mb-1 text-sm font-semibold print:text-[11px]">
                                            Current Room Status
                                        </h3>
                                        <DocumentTable<SummaryRow>
                                            columns={summaryColumns}
                                            rows={summaryRows}
                                            emptyText="No housekeeping summary available."
                                            includeGuestNames={includeGuestNames}
                                        />
                                    </div>
                                )}

                                <div>
                                    <h3 className="mb-1 text-sm font-semibold print:text-[11px]">
                                        Cleaning Logs
                                    </h3>
                                    <DocumentTable<PrintRow>
                                        columns={columns}
                                        rows={chunk}
                                        startIndex={chunkStart}
                                        emptyText="No cleaning logs for this period."
                                        showEndOfReport={isLast}
                                        includeGuestNames={includeGuestNames}
                                    />
                                </div>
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
                    Housekeeping Reports
                </h1>
                <p className="text-xs text-slate-500">
                    {dateRangeText} · Generated {new Date().toLocaleString("en-PH")}
                </p>
            </div>

            {/* ─── SUMMARY CARDS ───────────────────────────────────────────── */}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                {initialLoading
                    ? Array.from({ length: 6 }).map((_, i) => (
                          <Skeleton
                              key={i}
                              className="h-[90px] rounded-xl bg-slate-200"
                          />
                      ))
                    : summaryCards.map((card, i) => (
                          <StatCard
                              key={card.label}
                              icon={card.icon}
                              tone={card.tone}
                              label={card.label}
                              value={card.value}
                              sub={card.sub}
                              className={
                                  i === summaryCards.length - 1
                                      ? "col-span-2 md:col-span-1"
                                      : ""
                              }
                          />
                      ))}
            </div>

            {/* ─── CLEANING LOGS CARD ──────────────────────────────────────── */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                {/* BANNER */}
                <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50/60 px-4 py-3">
                    <div className="min-w-0 flex-1">
                        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
                            Cleaning Logs
                        </h2>
                        <p className="truncate text-xs text-slate-500">
                            Record of room cleanings and incidents
                        </p>
                    </div>
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold tabular-nums text-emerald-700">
                        {totalRecords} record(s)
                    </span>
                </div>

                {/* MOBILE: card list (below md) */}
                <div
                    className={`space-y-2 p-3 md:hidden ${isRefreshing ? "opacity-60" : ""}`}
                >
                    {initialLoading ? (
                        Array.from({ length: 3 }).map((_, i) => (
                            <Skeleton
                                key={i}
                                className="h-28 w-full rounded-xl bg-slate-200"
                            />
                        ))
                    ) : logs.length === 0 ? (
                        <div className="py-12 text-center">
                            <p className="text-xs font-semibold text-slate-600">
                                No cleaning logs for this period.
                            </p>
                        </div>
                    ) : (
                        logs.map((row) => {
                            let incidentWords = "—";
                            if (row.incidents && row.incidents.length > 0) {
                                incidentWords = row.incidents
                                    .map((i) => `${titleCase(i.report_type)}: ${i.note}`)
                                    .join(", ");
                            }

                            return (
                                <div
                                    key={row.id}
                                    className="rounded-xl border border-slate-100 bg-slate-50/60 p-3"
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="text-xs font-semibold text-slate-900">
                                                Room {row.room_number ?? "—"}
                                            </p>
                                            <p className="truncate text-[11px] text-slate-500">
                                                {row.room_type ?? "—"} · {row.housekeeper_name ?? "Unassigned"}
                                            </p>
                                        </div>
                                        <div className="flex shrink-0 flex-col items-end gap-1">
                                            <StatusBadge
                                                completed={!!row.completed_at}
                                                hasDamage={row.has_damage}
                                            />
                                        </div>
                                    </div>

                                    <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                                        <div>
                                            <dt className="text-slate-400">Started</dt>
                                            <dd className="text-slate-700">{fmtDate(row.started_at)}</dd>
                                        </div>
                                        <div>
                                            <dt className="text-slate-400">Completed</dt>
                                            <dd className="text-slate-700">
                                                {row.completed_at ? fmtDate(row.completed_at) : "In progress"}
                                            </dd>
                                        </div>
                                        <div>
                                            <dt className="text-slate-400">Duration</dt>
                                            <dd className="font-semibold tabular-nums text-slate-800">
                                                {fmtDuration(row.duration_minutes)}
                                            </dd>
                                        </div>
                                        <div>
                                            <dt className="text-slate-400">Damage</dt>
                                            <dd className="font-semibold text-slate-800">
                                                {row.has_damage ? "Yes" : "No"}
                                            </dd>
                                        </div>
                                    </dl>

                                    {row.incidents && row.incidents.length > 0 && (
                                        <div className="mt-2 rounded-lg border border-red-100 bg-red-50 p-2">
                                            <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-red-600 mb-1">
                                                <ShieldAlert className="size-3" /> Incidents
                                            </p>
                                            <p className="text-[11px] text-red-800">{incidentWords}</p>
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>

                {/* DESKTOP / TABLET: compact table (md and up) — NO HORIZONTAL SCROLL */}
                <div className="hidden md:block">
                    <table className="w-full table-fixed text-xs">
                        <colgroup>
                            <col className="w-[8%]" />
                            <col className="w-[10%]" />
                            <col className="w-[12%]" />
                            <col className="w-[12%]" />
                            <col className="w-[12%]" />
                            <col className="w-[8%]" />
                            <col className="w-[8%]" />
                            <col className="w-[18%]" />
                            <col className="w-[12%]" />
                        </colgroup>
                        <thead className="bg-slate-100/70">
                            <tr className="border-b border-slate-200">
                                <th className={`${thCls} text-left`}>Room</th>
                                <th className={`${thCls} text-left`}>Type</th>
                                <th className={`${thCls} text-left`}>Housekeeper</th>
                                <th className={`${thCls} text-left`}>Started</th>
                                <th className={`${thCls} text-left`}>Completed</th>
                                <th className={`${thCls} text-right`}>Duration</th>
                                <th className={`${thCls} text-center`}>Damage</th>
                                <th className={`${thCls} text-left`}>Incident Details</th>
                                <th className={`${thCls} text-left`}>Status</th>
                            </tr>
                        </thead>
                        <tbody className={isRefreshing ? "opacity-60" : ""}>
                            {initialLoading ? (
                                Array.from({ length: 5 }).map((_, r) => (
                                    <tr key={r} className="border-b border-slate-100">
                                        {Array.from({ length: 9 }).map((_, c) => (
                                            <td key={c} className={tdCls}>
                                                <Skeleton className="h-4 w-full bg-slate-200" />
                                            </td>
                                        ))}
                                    </tr>
                                ))
                            ) : logs.length === 0 ? (
                                <tr>
                                    <td colSpan={9}>
                                        <div className="py-16 text-center">
                                            <p className="font-semibold text-slate-600">
                                                No cleaning logs for this period.
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                logs.map((row) => {
                                    let incidentWords = "—";
                                    if (row.incidents && row.incidents.length > 0) {
                                        incidentWords = row.incidents
                                            .map((i) => `${titleCase(i.report_type)}: ${i.note}`)
                                            .join(", ");
                                    }

                                    return (
                                        <tr
                                            key={row.id}
                                            className="border-b border-slate-100 hover:bg-emerald-50/40"
                                        >
                                            <td className={`${tdCls} font-medium text-slate-900`}>
                                                {row.room_number ?? "—"}
                                            </td>
                                            <td className={`${tdCls} truncate text-slate-600`}>
                                                {row.room_type ?? "—"}
                                            </td>
                                            <td className={`${tdCls} truncate text-slate-600`}>
                                                {row.housekeeper_name ?? "—"}
                                            </td>
                                            <td className={`${tdCls} truncate text-slate-600`}>
                                                {fmtDate(row.started_at)}
                                            </td>
                                            <td className={`${tdCls} truncate text-slate-600`}>
                                                {row.completed_at ? fmtDate(row.completed_at) : "In progress"}
                                            </td>
                                            <td className={`${tdCls} text-right font-semibold tabular-nums text-slate-700`}>
                                                {fmtDuration(row.duration_minutes)}
                                            </td>
                                            <td className={`${tdCls} text-center`}>
                                                {row.has_damage ? (
                                                    <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-medium text-red-700">
                                                        Yes
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                                                        No
                                                    </span>
                                                )}
                                            </td>
                                            <td
                                                className={`${tdCls} truncate text-xs text-slate-700`}
                                                title={incidentWords}
                                            >
                                                {incidentWords}
                                            </td>
                                            <td className={tdCls}>
                                                <StatusBadge
                                                    completed={!!row.completed_at}
                                                    hasDamage={row.has_damage}
                                                />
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
                                onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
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