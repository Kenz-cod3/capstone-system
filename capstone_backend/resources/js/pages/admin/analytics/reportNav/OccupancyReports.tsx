import { useEffect, useMemo, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import {
    DEFAULT_SETTINGS,
    dateFmt,
    fetchJson,
    DocumentSheet,
    DocumentTable,
    ScreenHeader,
    Pagination,
    paginateRows,
    type ReportProps,
    type DocColumn,
} from "../Reports";

type RoomRow = {
    id: number;
    date: string;
    room_number: string;
    room_type: any;
    display_status: string;
    guest_name: string;
    display_check_in: string | null;
    display_check_out: string | null;
    display_stay_type: string | null;
};

const statusBadgeClass = (status: string) => {
    switch ((status || "").toLowerCase()) {
        case "available":   return "bg-emerald-50 text-emerald-700 border-emerald-200";
        case "occupied":    return "bg-blue-50 text-blue-700 border-blue-200";
        case "reserved":    return "bg-amber-50 text-amber-700 border-amber-200";
        case "maintenance": return "bg-red-50 text-red-700 border-red-200";
        default:            return "bg-gray-50 text-gray-700 border-gray-200";
    }
};

const getStatusColor = (statusName: string) => {
    switch ((statusName || "").toLowerCase()) {
        case "available":   return "#2e7d64";
        case "reserved":    return "#fbbf24";
        case "occupied":    return "#3b82f6";
        case "maintenance": return "#ef4444";
        default:            return "#6b7280";
    }
};

const formatDate = (value: string | null | undefined) => {
    if (!value) return "—";
    try { return dateFmt(value); } catch { return value; }
};

export default function OccupancyReports({
    start,
    end,
    isPrintPreview,
    currentPreviewPage = 1,
    onPagesCountChange,
    includeGuestNames,
    settings = DEFAULT_SETTINGS,
}: ReportProps) {
    const orientation = settings.orientation;
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState<any>(null);
    const [page, setPage] = useState(1);
    const [perPage, setPerPage] = useState(50);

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
        return () => { cancelled = true; };
    }, [start, end, page, perPage, isPrintPreview]);

    useEffect(() => { setPage(1); }, [start, end]);

    const summary = data?.summary || {
        total_rooms: 0, occupied_rooms: 0, available_rooms: 0, reserved_rooms: 0,
        preparing_rooms: 0, ongoing_rooms: 0, maintenance_rooms: 0, occupancy_rate: 0,
        room_status: [],
    };
    const paginatedRooms = data?.rooms || { data: [], current_page: 1, last_page: 1, total: 0, per_page: 50 };
    const rooms: RoomRow[] = paginatedRooms.data || [];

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

    if (loading && !data) return <Skeleton className="h-64 w-full" />;

    const dateRangeText = start && end ? `${dateFmt(start)} – ${dateFmt(end)}` : "All dates";
    const periodLower = dateRangeText.toLowerCase() === "all dates" ? "all dates" : dateRangeText;

    const summarySentence =
        `Occupancy for ${periodLower}: ${summary.total_rooms} total room${summary.total_rooms === 1 ? "" : "s"}, ` +
        `${summary.occupied_rooms} occupied, ${summary.available_rooms} available, ` +
        `${summary.reserved_rooms} reserved, ${summary.maintenance_rooms} under maintenance. ` +
        `Occupancy rate is ${summary.occupancy_rate}%.`;

    /* ===================================================================== */
    /*  PRINT PREVIEW                                                        */
    /* ===================================================================== */
    if (isPrintPreview) {
        const statusCols: DocColumn<any>[] = [
            { key: "no", label: "No.", weight: 1, render: (_r, i) => i + 1 },
            { key: "name", label: "Room Status", weight: 6, render: (r) => r.name },
            { key: "value", label: "Count", weight: 2, align: "right", render: (r) => r.value || 0 },
        ];

        const roomCols: DocColumn<RoomRow>[] = [
            { key: "no", label: "No.", weight: 1, render: (_r, i) => i + 1 },
            { key: "date", label: "Date", weight: 2, render: (r) => formatDate(r.date) },
            { key: "room_number", label: "Room", weight: 2, render: (r) => r.room_number || "—" },
            { 
                key: "room_type", 
                label: "Type", 
                weight: 3, 
                render: (r) => {
                    if (!r.room_type) return "—";
                    return typeof r.room_type === "object" ? r.room_type.type_name : r.room_type;
                } 
            },
            { key: "display_status", label: "Status", weight: 2, render: (r) => (r.display_status ? r.display_status.toUpperCase() : "—") },
            {
                key: "guest_name",
                label: "Guest",
                weight: 3,
                render: (r) => includeGuestNames ? r.guest_name || "—" : r.guest_name && r.guest_name !== "—" ? "••••" : "—",
            },
            { key: "display_check_in", label: "Check-In", weight: 2, render: (r) => formatDate(r.display_check_in) },
            { key: "display_check_out", label: "Check-Out", weight: 2, render: (r) => formatDate(r.display_check_out) },
            {
                key: "display_stay_type",
                label: "Stay",
                weight: 2,
                render: (r) => r.display_stay_type ? (r.display_stay_type === "short_stay" ? "Short" : "Overnight") : "—",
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
                                generatedText={new Date().toLocaleString("en-PH")}
                                pageNumber={idx + 1}
                                totalPages={previewTotalPages}
                                isLastPage={isLast}
                                summarySentence={summarySentence}
                                containsPersonalInfo={includeGuestNames}
                                settings={settings}
                            >
                                <div className="space-y-4">
                                    {idx === 0 && (
                                        <div>
                                            <h4 className="text-[11px] font-semibold text-gray-700 mb-1">Room Status Summary</h4>
                                            <DocumentTable<any> columns={statusCols} rows={summary.room_status || []} emptyText="No room data available." includeGuestNames={includeGuestNames} />
                                        </div>
                                    )}
                                    <div>
                                        <h4 className="text-[11px] font-semibold text-gray-700 mb-1">Room Details</h4>
                                        <DocumentTable<RoomRow> 
                                            columns={roomCols} 
                                            rows={chunk} 
                                            startIndex={chunkStart}
                                            emptyText="No rooms available." 
                                            showEndOfReport={isLast} 
                                            includeGuestNames={includeGuestNames} 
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

    /* ===================================================================== */
    /*  SCREEN VIEW                                                          */
    /* ===================================================================== */
    return (
        <div className="space-y-4 print:space-y-2">
            <ScreenHeader title="Occupancy Reports" subtitle={`${dateRangeText} · Generated ${new Date().toLocaleString("en-PH")}`} />

            {/* Summary cards */}
            <div className="grid gap-4 grid-cols-2 md:grid-cols-2 lg:grid-cols-4 print:grid-cols-4 print:gap-2">
                <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm print:shadow-none print:border print:border-gray-300 print:bg-white print:p-2">
                    <div className="text-[12px] text-gray-500 font-medium print:text-[9px]">Total Rooms</div>
                    <div className="text-3xl font-semibold text-gray-800 mt-2 print:text-[16px] print:mt-1 tabular-nums">{summary.total_rooms || 0}</div>
                </div>
                <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm print:shadow-none print:border print:border-gray-300 print:bg-white print:p-2">
                    <div className="text-[12px] text-gray-500 font-medium print:text-[9px]">Occupied</div>
                    <div className="text-3xl font-semibold text-gray-800 mt-2 print:text-[16px] print:mt-1 tabular-nums">{summary.occupied_rooms || 0}</div>
                </div>
                <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm print:shadow-none print:border print:border-gray-300 print:bg-white print:p-2">
                    <div className="text-[12px] text-gray-500 font-medium print:text-[9px]">Available</div>
                    <div className="text-3xl font-semibold text-gray-800 mt-2 print:text-[16px] print:mt-1 tabular-nums">{summary.available_rooms || 0}</div>
                </div>
                <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm print:shadow-none print:border print:border-gray-300 print:bg-white print:p-2">
                    <div className="text-[12px] text-gray-500 font-medium print:text-[9px]">Occupancy Rate</div>
                    <div className="text-3xl font-semibold text-gray-800 mt-2 print:text-[16px] print:mt-1 tabular-nums">{summary.occupancy_rate || 0}%</div>
                </div>
            </div>

            {/* Room Status summary */}
            <div className="bg-white border border-gray-200 rounded-lg p-4 shadow-sm print:shadow-none print:border print:border-gray-300 print:bg-white print:p-2 print:page-break-inside-avoid">
                <h3 className="text-[14px] font-semibold text-gray-800 mb-3 print:text-[11px] print:mb-1">Room Status</h3>
                <div className="grid gap-2 md:grid-cols-3 print:grid-cols-3">
                    {summary.room_status && summary.room_status.length > 0 ? (
                        summary.room_status.map((status: any) => (
                            <div key={status.name} className="flex justify-between items-center border-b border-gray-100 pb-1.5 print:pb-0.5">
                                <div className="flex items-center gap-1.5">
                                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: getStatusColor(status.name) }} />
                                    <span className="text-[12.5px] text-gray-600 print:text-[10px]">{status.name}</span>
                                </div>
                                <span className="text-[12.5px] text-gray-800 print:text-[10px] tabular-nums">{status.value || 0}</span>
                            </div>
                        ))
                    ) : (
                        <div className="text-center text-gray-400 py-2 text-[12px] col-span-3 print:text-[10px] print:py-1">No room data available</div>
                    )}
                </div>
            </div>

            {/* Room Details Table */}
            <div className="bg-white border border-gray-200 rounded-lg shadow-sm print:shadow-none print:border print:border-gray-300 print:bg-white print:page-break-inside-avoid flex flex-col">
                <div className="px-4 py-3 border-b border-gray-200 print:px-2 print:py-1">
                    <h3 className="text-[14px] font-semibold text-gray-800 print:text-[11px]">Room Details</h3>
                </div>

                <div className="overflow-x-auto flex-1">
                    <table className="w-full text-[12.5px] print:text-[10px]">
                        <thead className="bg-gray-50 text-gray-600">
                            <tr>
                                <th className="px-4 py-2 text-left font-medium print:px-2 print:py-1 whitespace-nowrap">Date</th>
                                <th className="px-4 py-2 text-left font-medium print:px-2 print:py-1">Room</th>
                                <th className="px-4 py-2 text-left font-medium print:px-2 print:py-1">Type</th>
                                <th className="px-4 py-2 text-left font-medium print:px-2 print:py-1">Status</th>
                                <th className="px-4 py-2 text-left font-medium print:px-2 print:py-1">Guest</th>
                                <th className="px-4 py-2 text-left font-medium print:px-2 print:py-1">Check-In</th>
                                <th className="px-4 py-2 text-left font-medium print:px-2 print:py-1">Check-Out</th>
                                <th className="px-4 py-2 text-left font-medium print:px-2 print:py-1">Stay Type</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rooms.length > 0 ? (
                                rooms.map((room, idx) => (
                                    <tr key={`${room.date}-${room.id}-${idx}`} className="border-t border-gray-100 hover:bg-gray-50 print:hover:bg-transparent">
                                        <td className="px-4 py-2 font-medium text-gray-800 print:px-2 print:py-1 whitespace-nowrap">
                                            {formatDate(room.date)}
                                        </td>
                                        <td className="px-4 py-2 font-medium text-gray-800 print:px-2 print:py-1">{room.room_number}</td>
                                        
                                        <td className="px-4 py-2 text-gray-600 print:px-2 print:py-1">
                                            {typeof room.room_type === "object" && room.room_type !== null
                                                ? room.room_type.type_name || "—"
                                                : room.room_type || "—"}
                                        </td>

                                        <td className="px-4 py-2 print:px-2 print:py-1">
                                            <span className={`inline-block px-2 py-0.5 rounded border text-[11px] capitalize print:text-[9px] ${statusBadgeClass(room.display_status)}`}>
                                                {room.display_status || "—"}
                                            </span>
                                        </td>
                                        
                                        <td className="px-4 py-2 text-gray-600 print:px-2 print:py-1">
                                            {room.guest_name && room.guest_name !== "—" 
                                                ? (isPrintPreview && !includeGuestNames ? "••••" : room.guest_name) 
                                                : "—"}
                                        </td>
                                        
                                        <td className="px-4 py-2 text-gray-600 tabular-nums print:px-2 print:py-1">
                                            {formatDate(room.display_check_in)}
                                        </td>
                                        
                                        <td className="px-4 py-2 text-gray-600 tabular-nums print:px-2 print:py-1">
                                            {formatDate(room.display_check_out)}
                                        </td>
                                        
                                        <td className="px-4 py-2 text-gray-600 capitalize print:px-2 print:py-1">
                                            {room.display_stay_type ? (room.display_stay_type === "short_stay" ? "Short stay" : "Overnight") : "—"}
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan={8} className="px-4 py-6 text-center text-gray-400 print:py-3">No rooms available.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* PAGINATION AS FOOTER */}
                {!isPrintPreview && paginatedRooms.last_page > 1 && (
                    <div className="px-4 py-3 border-t border-gray-200 bg-gray-50 print:hidden rounded-b-lg">
                        <Pagination
                            currentPage={paginatedRooms.current_page}
                            lastPage={paginatedRooms.last_page}
                            total={paginatedRooms.total}
                            perPage={paginatedRooms.per_page}
                            onPageChange={setPage}
                            onPerPageChange={(v) => { setPerPage(v); setPage(1); }}
                        />
                    </div>
                )}
            </div>
        </div>
    );
}