import { useEffect, useMemo, useState } from "react";
import {
    BedDouble,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Clock,
    DoorOpen,
    Hotel,
    Percent,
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
type RoomRow = {
    id: number;
    date: string;
    room_number: string;
    room_type: any;
    guest_name?: string | null;
    display_status: string;
    display_check_in: string | null;
    display_check_out: string | null;
    display_stay_type: string | null;
};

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

// ─── HELPERS ────────────────────────────────────────────────────────────────────
const formatDate = (value: string | null | undefined) => {
    if (!value) return "—";
    try {
        return dateFmt(value);
    } catch {
        return value;
    }
};

const getStatusColor = (statusName: string) => {
    switch ((statusName || "").toLowerCase()) {
        case "available":
            return "#2e7d64"; // Emerald
        case "reserved":
            return "#fbbf24"; // Amber
        case "occupied":
            return "#3b82f6"; // Blue
        case "maintenance":
            return "#ef4444"; // Red
        default:
            return "#6b7280"; // Slate
    }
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

function StatusBadge({ status }: { status: string }) {
    const s = (status || "").toLowerCase();
    let cls = "border-slate-200 bg-slate-100 text-slate-600";

    if (s === "available")
        cls = "border-emerald-200 bg-emerald-50 text-emerald-700";
    else if (s === "occupied") cls = "border-blue-200 bg-blue-50 text-blue-700";
    else if (s === "reserved")
        cls = "border-amber-200 bg-amber-50 text-amber-700";
    else if (s === "maintenance") cls = "border-red-200 bg-red-50 text-red-700";

    return <span className={`${badgeBase} ${cls}`}>{status || "—"}</span>;
}

// ─── MAIN COMPONENT ─────────────────────────────────────────────────────────────
export default function OccupancyReports({
    start,
    end,
    isPrintPreview,
    currentPreviewPage = 1,
    onPagesCountChange,
    settings = DEFAULT_SETTINGS,
}: ReportProps) {
    const orientation = settings.orientation;
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState<any>(null);
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(50);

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

        fetchJson(`/reports/occupancy?${params.toString()}`)
            .then((d) => !cancelled && setData(d))
            .catch((err) => console.error("Occupancy API error:", err))
            .finally(() => !cancelled && setLoading(false));

        return () => {
            cancelled = true;
        };
    }, [start, end, page, perPage, isPrintPreview]);

    // ─── DERIVED VALUES ──────────────────────────────────────────────────────────
    const initialLoading = loading && !data;
    const isRefreshing = loading && !!data;

    const summary = data?.summary || {
        total_rooms: 0,
        occupied_rooms: 0,
        available_rooms: 0,
        reserved_rooms: 0,
        preparing_rooms: 0,
        ongoing_rooms: 0,
        maintenance_rooms: 0,
        occupancy_rate: 0,
        room_status: [],
    };

    const paginatedRooms = data?.rooms || {
        data: [],
        current_page: 1,
        last_page: 1,
        total: 0,
        per_page: 50,
    };
    const rooms: RoomRow[] = paginatedRooms.data || [];
    const lastPage = paginatedRooms.last_page || 1;
    const totalRecords = paginatedRooms.total || 0;
    const currentPage = paginatedRooms.current_page || page;

    const from = totalRecords === 0 ? 0 : (currentPage - 1) * perPage + 1;
    const to = Math.min(from + rooms.length - 1, totalRecords);

    const dateRangeText =
        start && end ? `${dateFmt(start)} – ${dateFmt(end)}` : "All dates";
    const periodLower =
        dateRangeText.toLowerCase() === "all dates"
            ? "all dates"
            : dateRangeText;

    const summarySentence =
        `Occupancy for ${periodLower}: ${summary.total_rooms} total room${summary.total_rooms === 1 ? "" : "s"}, ` +
        `${summary.occupied_rooms} occupied, ${summary.available_rooms} available, ` +
        `${summary.reserved_rooms} reserved, ${summary.maintenance_rooms} under maintenance. ` +
        `Occupancy rate is ${summary.occupancy_rate}%.`;

    const summaryCards = [
        {
            label: "Total Rooms",
            value: summary.total_rooms || 0,
            sub: "In the system",
            tone: "slate" as const,
            icon: <Hotel className="size-5" />,
        },
        {
            label: "Occupied",
            value: summary.occupied_rooms || 0,
            sub: "Currently stayed in",
            tone: "blue" as const,
            icon: <BedDouble className="size-5" />,
        },
        {
            label: "Available",
            value: summary.available_rooms || 0,
            sub: "Ready for guests",
            tone: "emerald" as const,
            icon: <CheckCircle2 className="size-5" />,
        },
        {
            label: "Occupancy Rate",
            value: `${summary.occupancy_rate || 0}%`,
            sub: "Of total capacity",
            tone: "amber" as const,
            icon: <Percent className="size-5" />,
        },
    ];

    const rowChunks = useMemo(
        () => paginateRows(rooms, orientation, settings.ending),
        [rooms, orientation, settings.ending],
    );
    const previewTotalPages = Math.max(1, rowChunks.length);

    useEffect(() => {
        if (isPrintPreview && onPagesCountChange) {
            onPagesCountChange(previewTotalPages);
        }
    }, [isPrintPreview, previewTotalPages, onPagesCountChange]);

    // ─── HANDLERS ────────────────────────────────────────────────────────────────
    const handlePerPageChange = (value: string) => {
        setPerPage(Number(value));
        setPage(1);
    };

    // ─── PRINT PREVIEW ───────────────────────────────────────────────────────────
    if (isPrintPreview) {
        if (initialLoading) return <Skeleton className="h-64 w-full" />;

        const statusCols: DocColumn<any>[] = [
            { key: "no", label: "No.", weight: 1, render: (_r, i) => i + 1 },
            {
                key: "name",
                label: "Room Status",
                weight: 6,
                render: (r) => r.name,
            },
            {
                key: "value",
                label: "Count",
                weight: 2,
                align: "right",
                render: (r) => r.value || 0,
            },
        ];

        const roomCols: DocColumn<RoomRow>[] = [
            { key: "no", label: "No.", weight: 1, render: (_r, i) => i + 1 },
            {
                key: "date",
                label: "Date",
                weight: 2,
                render: (r) => formatDate(r.date),
            },
            {
                key: "room_number",
                label: "Room",
                weight: 2,
                render: (r) => r.room_number || "—",
            },
            {
                key: "guest_name",
                label: "Guest",
                weight: 4,
                render: (r) => r.guest_name || "—",
            },
            {
                key: "room_type",
                label: "Type",
                weight: 3,
                render: (r) => {
                    if (!r.room_type) return "—";
                    return typeof r.room_type === "object"
                        ? r.room_type.type_name
                        : r.room_type;
                },
            },
            {
                key: "display_status",
                label: "Status",
                weight: 2,
                render: (r) =>
                    r.display_status ? r.display_status.toUpperCase() : "—",
            },
            {
                key: "display_check_in",
                label: "Check-In",
                weight: 2,
                render: (r) => formatDate(r.display_check_in),
            },
            {
                key: "display_check_out",
                label: "Check-Out",
                weight: 2,
                render: (r) => formatDate(r.display_check_out),
            },
            {
                key: "display_stay_type",
                label: "Stay",
                weight: 2,
                render: (r) =>
                    r.display_stay_type
                        ? r.display_stay_type === "short_stay"
                            ? "Short"
                            : "Overnight"
                        : "—",
            },
        ];

        let startIdx = 0;
        return (
            <div className="space-y-4 print:space-y-0">
                {rowChunks.map((chunk, idx) => {
                    const isCurrent = idx + 1 === currentPreviewPage;
                    const isLast = idx === rowChunks.length - 1;
                    const chunkStart = startIdx;
                    startIdx += chunk.length;

                    return (
                        <div
                            key={idx}
                            className="preview-only-pages"
                            style={{ display: isCurrent ? "block" : "none" }}
                        >
                            <DocumentSheet
                                reportTitle="Occupancy Report"
                                periodText={dateRangeText}
                                generatedText={new Date().toLocaleString(
                                    "en-PH",
                                )}
                                pageNumber={idx + 1}
                                totalPages={previewTotalPages}
                                isLastPage={isLast}
                                summarySentence={summarySentence}
                                containsPersonalInfo={false}
                                settings={settings}
                            >
                                <div className="space-y-4">
                                    {idx === 0 && (
                                        <div>
                                            <h4 className="mb-1 text-[11px] font-semibold text-gray-700">
                                                Room Status Summary
                                            </h4>
                                            <DocumentTable<any>
                                                columns={statusCols}
                                                rows={summary.room_status || []}
                                                emptyText="No room data available."
                                            />
                                        </div>
                                    )}
                                    <div>
                                        <h4 className="mb-1 text-[11px] font-semibold text-gray-700">
                                            Room Details
                                        </h4>
                                        <DocumentTable<RoomRow>
                                            columns={roomCols}
                                            rows={chunk}
                                            startIndex={chunkStart}
                                            emptyText="No rooms available."
                                            showEndOfReport={isLast}
                                        />
                                    </div>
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
                    Occupancy Reports
                </h1>
                <p className="text-xs text-slate-500">
                    {dateRangeText} · Generated{" "}
                    {new Date().toLocaleString("en-PH")}
                </p>
            </div>

            {/* ─── SUMMARY CARDS ───────────────────────────────────────────── */}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {initialLoading
                    ? Array.from({ length: 4 }).map((_, i) => (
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

            {/* ─── ROOM STATUS SUMMARY ─────────────────────────────────────── */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-900">
                    Room Status
                </h3>
                <div className="grid gap-3 md:grid-cols-3">
                    {summary.room_status && summary.room_status.length > 0 ? (
                        summary.room_status.map((status: any) => (
                            <div
                                key={status.name}
                                className="flex items-center justify-between border-b border-slate-100 pb-1.5"
                            >
                                <div className="flex items-center gap-2">
                                    <div
                                        className="size-2.5 rounded-full"
                                        style={{
                                            backgroundColor: getStatusColor(
                                                status.name,
                                            ),
                                        }}
                                    />
                                    <span className="text-xs font-medium text-slate-600">
                                        {status.name}
                                    </span>
                                </div>
                                <span className="text-xs font-bold tabular-nums text-slate-900">
                                    {status.value || 0}
                                </span>
                            </div>
                        ))
                    ) : (
                        <div className="col-span-3 py-2 text-center text-xs text-slate-400">
                            No room data available
                        </div>
                    )}
                </div>
            </div>

            {/* ─── ROOM DETAILS CARD ───────────────────────────────────────── */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                {/* BANNER */}
                <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50/60 px-4 py-3">
                    <div className="min-w-0 flex-1">
                        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
                            Room Details
                        </h2>
                        <p className="truncate text-xs text-slate-500">
                            List of all rooms and their current occupancy status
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
                    ) : rooms.length === 0 ? (
                        <div className="py-12 text-center">
                            <p className="text-xs font-semibold text-slate-600">
                                No rooms available.
                            </p>
                        </div>
                    ) : (
                        rooms.map((row) => (
                            <div
                                key={`${row.date}-${row.id}`}
                                className="rounded-xl border border-slate-100 bg-slate-50/60 p-3"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="text-xs font-semibold text-slate-900">
                                            Room {row.room_number}
                                        </p>
                                        <p className="truncate text-[11px] text-slate-500">
                                            {typeof row.room_type ===
                                                "object" &&
                                            row.room_type !== null
                                                ? row.room_type.type_name || "—"
                                                : row.room_type || "—"}
                                        </p>
                                    </div>
                                    <div className="shrink-0">
                                        <StatusBadge
                                            status={row.display_status}
                                        />
                                    </div>
                                </div>

                                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                                    <div>
                                        <dt className="text-slate-400">Date</dt>
                                        <dd className="text-slate-700">
                                            {formatDate(row.date)}
                                        </dd>
                                    </div>

                                    <div className="col-span-2">
                                        <dt className="text-slate-400">
                                            Guest
                                        </dt>
                                        <dd className="font-semibold text-slate-800">
                                            {row.guest_name || "—"}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-slate-400">
                                            Stay Type
                                        </dt>
                                        <dd className="text-slate-700">
                                            {row.display_stay_type
                                                ? row.display_stay_type ===
                                                  "short_stay"
                                                    ? "Short stay"
                                                    : "Overnight"
                                                : "—"}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-slate-400">
                                            Check-In
                                        </dt>
                                        <dd className="text-slate-700">
                                            {formatDate(row.display_check_in)}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-slate-400">
                                            Check-Out
                                        </dt>
                                        <dd className="text-slate-700">
                                            {formatDate(row.display_check_out)}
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
                            <col className="w-[9%]" />
                            <col className="w-[12%]" />
                            <col className="w-[19%]" />
                            <col className="w-[12%]" />
                            <col className="w-[12%]" />
                            <col className="w-[13%]" />
                            <col className="w-[13%]" />
                        </colgroup>
                        <thead className="bg-slate-100/70">
                            <tr className="border-b border-slate-200">
                                <th className={`${thCls} text-left`}>Date</th>
                                <th className={`${thCls} text-left`}>Room</th>
                                <th className={`${thCls} text-left`}>Type</th>
                                <th className={`${thCls} text-left`}>Guest</th>
                                <th className={`${thCls} text-left`}>Status</th>
                                <th className={`${thCls} text-left`}>
                                    Check-In
                                </th>
                                <th className={`${thCls} text-left`}>
                                    Check-Out
                                </th>
                                <th className={`${thCls} text-left`}>
                                    Stay Type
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
                                        {Array.from({ length: 8 }).map(
                                            (_, c) => (
                                                <td key={c} className={tdCls}>
                                                    <Skeleton className="h-4 w-full bg-slate-200" />
                                                </td>
                                            ),
                                        )}
                                    </tr>
                                ))
                            ) : rooms.length === 0 ? (
                                <tr>
                                    <td colSpan={8}>
                                        <div className="py-16 text-center">
                                            <p className="font-semibold text-slate-600">
                                                No rooms available.
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                rooms.map((row, idx) => (
                                    <tr
                                        key={`${row.date}-${row.id}-${idx}`}
                                        className="border-b border-slate-100 hover:bg-emerald-50/40"
                                    >
                                        <td
                                            className={`${tdCls} truncate font-medium text-slate-800`}
                                        >
                                            {formatDate(row.date)}
                                        </td>
                                        <td
                                            className={`${tdCls} truncate font-medium text-slate-900`}
                                        >
                                            {row.room_number}
                                        </td>
                                        <td
                                            className={`${tdCls} truncate text-slate-600`}
                                        >
                                            {typeof row.room_type ===
                                                "object" &&
                                            row.room_type !== null
                                                ? row.room_type.type_name || "—"
                                                : row.room_type || "—"}
                                        </td>

                                        <td
                                            className={`${tdCls} truncate font-medium text-slate-800`}
                                        >
                                            {row.guest_name || "—"}
                                        </td>
                                        <td className={tdCls}>
                                            <StatusBadge
                                                status={row.display_status}
                                            />
                                        </td>
                                        <td
                                            className={`${tdCls} truncate tabular-nums text-slate-600`}
                                        >
                                            {formatDate(row.display_check_in)}
                                        </td>
                                        <td
                                            className={`${tdCls} truncate tabular-nums text-slate-600`}
                                        >
                                            {formatDate(row.display_check_out)}
                                        </td>
                                        <td
                                            className={`${tdCls} truncate capitalize text-slate-600`}
                                        >
                                            {row.display_stay_type
                                                ? row.display_stay_type ===
                                                  "short_stay"
                                                    ? "Short stay"
                                                    : "Overnight"
                                                : "—"}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* FOOTER PAGINATION */}
                {!isPrintPreview && totalRecords > 0 && (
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
