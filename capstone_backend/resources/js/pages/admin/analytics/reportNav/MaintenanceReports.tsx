import { useEffect, useMemo, useState } from "react";
import {
    AlertTriangle,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock,
    Hammer,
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
    paginateRows,
    DocumentSheet,
    DocumentTable,
    type ReportProps,
    type DocColumn,
} from "../Reports";

// ─── TYPES ──────────────────────────────────────────────────────────────────────
type IncidentRow = {
    id: number;
    report_type: "damaged" | "lost" | "found";
    status: "pending" | "repairing" | "resolved";
    note: string;
    damage_cost: number | null;
    reported_at: string | null;
    room_number: string | null;
    room_type: string | null;
    room_status: string | null;
    room_has_damage: boolean | null;
    booking_reference: string | null;
    booking_type: string | null;
    guest_name: string;
    cleaner_name: string | null;
    cleaner_role: string | null;
    resolved_by: string | null;
    resolved_by_role: string | null;
    resolved_at: string | null;
    settled_at: string | null;
    settled_via: string | null;
    payment_status: string | null;
    photo_urls: string[];
    photos: any;
};

type MaintenanceResponse = {
    summary: {
        total_maintenance_rooms: number;
        total_incidents: number;
        pending_incidents: number;
        repairing_incidents: number;
        resolved_incidents: number;
    };
    incidents: {
        data: IncidentRow[];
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
    report: string;
    status: string;
    cost: string;
    reported: string;
    resolved: string;
    settled: string;
};

type SummaryRow = { name: string; value: number };

// ─── SHARED STYLE CONSTANTS (same as CashManagement) ────────────────────────────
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

const FALLBACK_BADGE = "border-slate-200 bg-slate-100 text-slate-600";

const REPORT_BADGE: Record<IncidentRow["report_type"], string> = {
    damaged: "border-red-200 bg-red-50 text-red-700",
    lost: "border-orange-200 bg-orange-50 text-orange-700",
    found: "border-blue-200 bg-blue-50 text-blue-700",
};

const STATUS_BADGE: Record<IncidentRow["status"], string> = {
    pending: "border-amber-200 bg-amber-50 text-amber-700",
    repairing: "border-blue-200 bg-blue-50 text-blue-700",
    resolved: "border-emerald-200 bg-emerald-50 text-emerald-700",
};

// ─── HELPERS ────────────────────────────────────────────────────────────────────
const fmtDate = (v: string | null) =>
    v
        ? new Date(v).toLocaleString("en-PH", {
              dateStyle: "medium",
              timeStyle: "short",
          })
        : "—";

const peso = (v: number | null) =>
    v === null || v === undefined
        ? "—"
        : `₱${Number(v).toLocaleString("en-PH", {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
          })}`;

const titleCase = (s: string | null) =>
    s ? s.charAt(0).toUpperCase() + s.slice(1) : "—";

const settledLabel = (row: IncidentRow) =>
    row.settled_at ? titleCase(row.settled_via) : "Unsettled";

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

function ReportBadge({ type }: { type: IncidentRow["report_type"] }) {
    return (
        <span
            className={`${badgeBase} ${REPORT_BADGE[type] ?? FALLBACK_BADGE}`}
        >
            {titleCase(type)}
        </span>
    );
}

function StatusBadge({ status }: { status: IncidentRow["status"] }) {
    return (
        <span
            className={`${badgeBase} ${STATUS_BADGE[status] ?? FALLBACK_BADGE}`}
        >
            {titleCase(status)}
        </span>
    );
}

function SettledBadge({ row }: { row: IncidentRow }) {
    return (
        <span
            className={`${badgeBase} ${
                row.settled_at
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : FALLBACK_BADGE
            }`}
        >
            {settledLabel(row)}
        </span>
    );
}

// ─── MAIN COMPONENT ─────────────────────────────────────────────────────────────
export default function MaintenanceReports({
    start,
    end,
    isPrintPreview,
    currentPreviewPage = 1,
    onPagesCountChange,
    includeGuestNames,
    settings = DEFAULT_SETTINGS,
}: ReportProps) {
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState<MaintenanceResponse | null>(null);
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(10);

    // Reset page to 1 when filters change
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

        fetchJson<MaintenanceResponse>(
            `/reports/maintenance?${params.toString()}`,
        )
            .then((d) => !cancelled && setData(d))
            .catch((err) => console.error("Maintenance API error:", err))
            .finally(() => !cancelled && setLoading(false));

        return () => {
            cancelled = true;
        };
    }, [start, end, page, perPage, isPrintPreview]);

    // ─── DERIVED VALUES ──────────────────────────────────────────────────────────
    const initialLoading = loading && !data;
    const isRefreshing = loading && !!data;

    const summary = data?.summary ?? {
        total_maintenance_rooms: 0,
        total_incidents: 0,
        pending_incidents: 0,
        repairing_incidents: 0,
        resolved_incidents: 0,
    };

    const incidents = useMemo(() => data?.incidents?.data ?? [], [data]);
    const pagination = data?.incidents;
    const lastPage = pagination?.last_page ?? 1;
    const totalRecords = pagination?.total ?? 0;
    const currentPage = pagination?.current_page ?? page;

    const from = totalRecords === 0 ? 0 : (currentPage - 1) * perPage + 1;
    const to = Math.min(from + incidents.length - 1, totalRecords);

    const periodText =
        start && end ? `${dateFmt(start)} – ${dateFmt(end)}` : "All dates";

    const summaryCards = [
        {
            label: "Maintenance Rooms",
            value: summary.total_maintenance_rooms,
            sub: "Rooms under maintenance",
            tone: "slate" as const,
            icon: <Wrench className="size-5" />,
        },
        {
            label: "Total Incidents",
            value: summary.total_incidents,
            sub: "Damaged, lost & found",
            tone: "red" as const,
            icon: <AlertTriangle className="size-5" />,
        },
        {
            label: "Pending",
            value: summary.pending_incidents,
            sub: "Waiting for action",
            tone: "amber" as const,
            icon: <Clock className="size-5" />,
        },
        {
            label: "Repairing",
            value: summary.repairing_incidents,
            sub: "Work in progress",
            tone: "blue" as const,
            icon: <Hammer className="size-5" />,
        },
        {
            label: "Resolved",
            value: summary.resolved_incidents,
            sub: "Completed",
            tone: "emerald" as const,
            icon: <CheckCircle2 className="size-5" />,
        },
    ];

    const summarySentence =
        `Maintenance report for ${periodText.toLowerCase() === "all dates" ? "all dates" : periodText}: ${summary.total_maintenance_rooms} room${summary.total_maintenance_rooms === 1 ? "" : "s"} under maintenance, ` +
        `${summary.total_incidents} total incident${summary.total_incidents === 1 ? "" : "s"} ` +
        `(${summary.pending_incidents} pending, ${summary.repairing_incidents} repairing, ${summary.resolved_incidents} resolved).`;

    // ─── PRINT DATA ──────────────────────────────────────────────────────────────
    const printRows = useMemo<PrintRow[]>(
        () =>
            incidents.map((inc) => ({
                id: inc.id,
                room: inc.room_number ?? "—",
                type: inc.room_type ?? "—",
                report: titleCase(inc.report_type),
                status: titleCase(inc.status),
                cost: peso(inc.damage_cost),
                reported: fmtDate(inc.reported_at),
                resolved: inc.resolved_at ? fmtDate(inc.resolved_at) : "—",
                settled: settledLabel(inc),
            })),
        [incidents],
    );

    const chunks = useMemo(
        () =>
            paginateRows<PrintRow>(
                printRows,
                settings.orientation,
                settings.ending,
            ),
        [printRows, settings.orientation, settings.ending],
    );

    useEffect(() => {
        if (isPrintPreview) onPagesCountChange?.(chunks.length);
    }, [isPrintPreview, chunks.length, onPagesCountChange]);

    const columns: DocColumn<PrintRow>[] = [
        { key: "no", label: "No.", weight: 1, render: (_r, i) => i + 1 },
        { key: "room", label: "Room", weight: 2, render: (r) => r.room },
        { key: "type", label: "Type", weight: 3, render: (r) => r.type },
        { key: "report", label: "Report", weight: 3, render: (r) => r.report },
        { key: "status", label: "Status", weight: 3, render: (r) => r.status },
        {
            key: "cost",
            label: "Cost",
            weight: 3,
            align: "right",
            render: (r) => r.cost,
        },
        {
            key: "reported",
            label: "Reported",
            weight: 4,
            render: (r) => r.reported,
        },
        {
            key: "resolved",
            label: "Resolved",
            weight: 4,
            render: (r) => r.resolved,
        },
        {
            key: "settled",
            label: "Settled",
            weight: 3,
            render: (r) => r.settled,
        },
    ];

    const summaryRows: SummaryRow[] = summaryCards.map((c) => ({
        name: c.label,
        value: c.value,
    }));

    const summaryColumns: DocColumn<SummaryRow>[] = [
        { key: "no", label: "No.", weight: 1, render: (_r, i) => i + 1 },
        { key: "name", label: "Category", weight: 6, render: (r) => r.name },
        {
            key: "value",
            label: "Count",
            weight: 2,
            align: "right",
            render: (r) => r.value,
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
                                reportTitle="Maintenance Report"
                                periodText={periodText}
                                generatedText={new Date().toLocaleString(
                                    "en-PH",
                                )}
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
                                            Maintenance Summary
                                        </h3>
                                        <DocumentTable<SummaryRow>
                                            columns={summaryColumns}
                                            rows={summaryRows}
                                            emptyText="No maintenance summary available."
                                            includeGuestNames={
                                                includeGuestNames
                                            }
                                        />
                                    </div>
                                )}

                                <div>
                                    <h3 className="mb-1 text-sm font-semibold print:text-[11px]">
                                        Incident Details
                                    </h3>
                                    <DocumentTable<PrintRow>
                                        columns={columns}
                                        rows={chunk}
                                        startIndex={chunkStart}
                                        emptyText="No maintenance incidents for this period."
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
            {" "}
            {/* 👈 Added pt-2 and changed to space-y-5 */}
            {/* ─── TITLE BAR ───────────────────────────────────────────────── */}
            <div className="px-1">
                {" "}
                {/* 👈 Added px-1 for slight side breathing room */}
                <h1 className="text-xl font-bold text-slate-900 mb-1">
                    {" "}
                    {/* 👈 Added mb-1 */}
                    Maintenance Reports
                </h1>
                <p className="text-xs text-slate-500">
                    {periodText} · Generated{" "}
                    {new Date().toLocaleString("en-PH")}
                </p>
            </div>
            {/* ─── SUMMARY CARDS ───────────────────────────────────────────── */}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
                {initialLoading
                    ? Array.from({ length: 5 }).map((_, i) => (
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
            {/* ─── INCIDENT RECORDS CARD ───────────────────────────────────── */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                {/* BANNER */}
                <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50/60 px-4 py-3">
                    <div className="min-w-0 flex-1">
                        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
                            Incident Details
                        </h2>
                        <p className="truncate text-xs text-slate-500">
                            Damaged, lost and found reports per room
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
                    ) : incidents.length === 0 ? (
                        <div className="py-12 text-center">
                            <p className="text-xs font-semibold text-slate-600">
                                No maintenance incidents for this period.
                            </p>
                        </div>
                    ) : (
                        incidents.map((row) => (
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
                                            {row.room_type ?? "—"}
                                            {row.booking_reference
                                                ? ` · ${row.booking_reference}`
                                                : ""}
                                        </p>
                                    </div>
                                    <div className="flex shrink-0 flex-col items-end gap-1">
                                        <ReportBadge type={row.report_type} />
                                        <StatusBadge status={row.status} />
                                    </div>
                                </div>

                                <p className="mt-2 line-clamp-2 text-xs text-slate-600">
                                    {row.note || "—"}
                                </p>

                                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                                    <div>
                                        <dt className="text-slate-400">Cost</dt>
                                        <dd className="font-semibold tabular-nums text-slate-800">
                                            {peso(row.damage_cost)}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-slate-400">
                                            Settled
                                        </dt>
                                        <dd>
                                            <SettledBadge row={row} />
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-slate-400">
                                            Reported
                                        </dt>
                                        <dd className="text-slate-700">
                                            {fmtDate(row.reported_at)}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-slate-400">
                                            Resolved
                                        </dt>
                                        <dd className="text-slate-700">
                                            {row.resolved_at
                                                ? fmtDate(row.resolved_at)
                                                : "—"}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-slate-400">
                                            Cleaner
                                        </dt>
                                        <dd className="truncate text-slate-700">
                                            {row.cleaner_name ?? "—"}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-slate-400">
                                            Resolved by
                                        </dt>
                                        <dd className="truncate text-slate-700">
                                            {row.resolved_by ?? "—"}
                                        </dd>
                                    </div>
                                    {includeGuestNames && (
                                        <div className="col-span-2">
                                            <dt className="text-slate-400">
                                                Guest
                                            </dt>
                                            <dd className="truncate text-slate-700">
                                                {row.guest_name || "—"}
                                            </dd>
                                        </div>
                                    )}
                                </dl>
                            </div>
                        ))
                    )}
                </div>

                {/* DESKTOP / TABLET: compact table (md and up) — NO HORIZONTAL SCROLL */}
                <div className="hidden md:block">
                    <table className="w-full table-fixed text-xs">
                        <colgroup>
                            <col className="w-[8%]" />
                            <col className="w-[10%]" />
                            <col className="w-[9%]" />
                            <col className="w-[9%]" />
                            <col className="w-[20%]" />
                            <col className="w-[9%]" />
                            {includeGuestNames && <col className="w-[12%]" />}
                            <col className="w-[11%]" />
                            <col className="w-[12%]" />
                            <col className="w-[12%]" />
                        </colgroup>
                        <thead className="bg-slate-100/70">
                            <tr className="border-b border-slate-200">
                                <th className={`${thCls} text-left`}>Room</th>
                                <th className={`${thCls} text-left`}>Type</th>
                                <th className={`${thCls} text-left`}>Report</th>
                                <th className={`${thCls} text-left`}>Status</th>
                                <th className={`${thCls} text-left`}>Note</th>
                                <th className={`${thCls} text-right`}>Cost</th>
                                {includeGuestNames && (
                                    <th className={`${thCls} text-left`}>
                                        Guest
                                    </th>
                                )}
                                <th className={`${thCls} text-left`}>
                                    Reported
                                </th>
                                <th className={`${thCls} text-left`}>
                                    Resolved
                                </th>
                                <th className={`${thCls} text-center`}>
                                    Settled
                                </th>
                            </tr>
                        </thead>
                        <tbody className={isRefreshing ? "opacity-60" : ""}>
                            {initialLoading ? (
                                Array.from({ length: 5 }).map((_, r) => (
                                    <tr
                                        key={r}
                                        className="border-b border-slate-100"
                                    >
                                        {Array.from({
                                            length: includeGuestNames ? 10 : 9,
                                        }).map((_, c) => (
                                            <td key={c} className={tdCls}>
                                                <Skeleton className="h-4 w-full bg-slate-200" />
                                            </td>
                                        ))}
                                    </tr>
                                ))
                            ) : incidents.length === 0 ? (
                                <tr>
                                    <td colSpan={includeGuestNames ? 10 : 9}>
                                        <div className="py-16 text-center">
                                            <p className="font-semibold text-slate-600">
                                                No maintenance incidents for
                                                this period.
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                incidents.map((row) => (
                                    <tr
                                        key={row.id}
                                        className="border-b border-slate-100 hover:bg-emerald-50/40"
                                    >
                                        <td
                                            className={`${tdCls} font-medium text-slate-900`}
                                        >
                                            {row.room_number ?? "—"}
                                        </td>
                                        <td
                                            className={`${tdCls} truncate text-slate-600`}
                                        >
                                            {row.room_type ?? "—"}
                                        </td>
                                        <td className={tdCls}>
                                            <ReportBadge
                                                type={row.report_type}
                                            />
                                        </td>
                                        <td className={tdCls}>
                                            <StatusBadge status={row.status} />
                                        </td>
                                        <td
                                            className={`${tdCls} truncate text-slate-600`}
                                            title={row.note ?? undefined}
                                        >
                                            {row.note || "—"}
                                        </td>
                                        <td
                                            className={`${tdCls} text-right font-semibold tabular-nums text-slate-700`}
                                        >
                                            {peso(row.damage_cost)}
                                        </td>
                                        {includeGuestNames && (
                                            <td
                                                className={`${tdCls} truncate text-slate-600`}
                                            >
                                                {row.guest_name || "—"}
                                            </td>
                                        )}
                                        <td
                                            className={`${tdCls} truncate text-slate-600`}
                                        >
                                            {fmtDate(row.reported_at)}
                                        </td>
                                        <td
                                            className={`${tdCls} truncate text-slate-600`}
                                        >
                                            {row.resolved_at
                                                ? fmtDate(row.resolved_at)
                                                : "—"}
                                        </td>
                                        <td className={`${tdCls} text-center`}>
                                            <SettledBadge row={row} />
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
                            <span className="font-semibold text-slate-700">
                                {from}
                            </span>
                            –
                            <span className="font-semibold text-slate-700">
                                {to}
                            </span>{" "}
                            of{" "}
                            <span className="font-semibold text-slate-700">
                                {totalRecords}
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
                                onClick={() =>
                                    setPage((p) => Math.max(1, p - 1))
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
