import { useCallback, useEffect, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
    ChevronLeft,
    ChevronRight,
    Layers,
    Loader2,
    Receipt,
    Search,
    Wallet,
    X,
} from "lucide-react";
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";

import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";

import api from "@/services/api";

// ─── INTERFACES ─────────────────────────────────────────────────────────────────
interface Stay {
    room_number: string;
    room_type?: string | null;
    check_in_date?: string | null;
    check_out_date?: string | null;
    stay_type?: string | null;
    subtotal?: number | string | null;
    status?: string | null;
}

interface TxPayment {
    amount: number | string;
    payment_status?: string | null;
    payment_method?: string | null;
    payment_date?: string | null;
    reference?: string | null;
}

interface Transaction {
    id: number;
    booking_reference: string;
    booking_type: string;
    guest?: string | null;
    rooms: string;
    total_rooms: number;
    total_price: number;
    amount: number;
    paid_amount: number;
    refunded_amount: number;
    cancelled_amount: number;
    payment_method?: string | null;
    payment_reference?: string | null;
    date?: string | null;
    stays?: Stay[];
    payments?: TxPayment[];
}

interface PaginatedTransactions {
    data: Transaction[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
}

// ─── SHARED STYLE CONSTANTS ─────────────────────────────────────────────────────
const selectTriggerCls =
    "h-9 w-[140px] gap-2 rounded-lg !border !border-slate-200 !bg-white px-3 text-xs font-medium text-slate-700 shadow-sm outline-none transition-colors hover:!border-slate-300 hover:!bg-slate-50 focus:!border-emerald-500 focus:!ring-2 focus:!ring-emerald-500/20 focus-visible:!border-emerald-500 focus-visible:!ring-2 focus-visible:!ring-emerald-500/20 data-[state=open]:!border-emerald-500 data-[state=open]:!ring-2 data-[state=open]:!ring-emerald-500/20";
const selectContentCls =
    "rounded-lg border border-slate-200 bg-white p-1 shadow-md outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0";
const selectItemCls =
    "cursor-pointer rounded-md py-2 pl-2 pr-8 text-xs font-medium text-slate-700 focus:bg-emerald-50 focus:text-emerald-700 data-[state=checked]:font-semibold data-[state=checked]:text-emerald-700";
const searchInputCls =
    "h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-8 text-xs text-slate-700 shadow-sm placeholder:text-slate-400 hover:border-slate-300 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20";

const badgeBase =
    "inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize";
const thCls =
    "px-3 py-3 text-[10px] font-semibold uppercase tracking-wide text-slate-500";
const pageBtnCls =
    "inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";
const primaryBtnCls =
    "inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60";
const labelCls =
    "text-[10px] font-semibold uppercase tracking-wide text-slate-500";

const PER_PAGE_OPTIONS = ["10", "20", "50", "100"];

const TYPE_OPTIONS = [
    { value: "all", label: "All Types" },
    { value: "online", label: "Online" },
    { value: "walk_in", label: "Walk-in" },
];

const COLUMNS = [
    { label: "Booking Ref", align: "text-left" },
    { label: "Guest", align: "text-left" },
    { label: "Booking Type", align: "text-center" },
    { label: "Rooms", align: "text-center" },
    { label: "Total Rooms", align: "text-center" },
    { label: "Amount Received", align: "text-right" },
    { label: "Date", align: "text-left" },
];
const COL_COUNT = COLUMNS.length;

const bookingTypeStyle: Record<string, string> = {
    Online: "border-emerald-200 bg-emerald-50 text-emerald-700",
    "Walk-in": "border-yellow-200 bg-yellow-50 text-yellow-700",
};

const paymentStyle: Record<string, string> = {
    cash: "border-slate-200 bg-slate-100 text-slate-600",
    gcash: "border-blue-200 bg-blue-50 text-blue-700",
    maya: "border-emerald-200 bg-emerald-50 text-emerald-700",
};

// ─── HELPERS ────────────────────────────────────────────────────────────────────
const peso = (n: number | string | null | undefined): string => {
    const v = Number(n ?? 0);
    const abs = Math.abs(v).toLocaleString("en-PH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
    return `${v < 0 ? "-" : ""}₱${abs}`;
};

const formatDate = (v?: string | null): string => {
    if (!v) return "—";
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
    });
};

// Date-only (used by Check In / Check Out in the details sheet, same as before)
const formatDay = (v?: string | null): string => {
    if (!v) return "—";
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("en-PH");
};

const errMsg = (e: any, fallback = "Something went wrong"): string => {
    const data = e?.response?.data;
    if (data?.errors) {
        const first = Object.values(data.errors)[0];
        if (Array.isArray(first) && first[0]) return String(first[0]);
    }
    return data?.message || fallback;
};

const normalizeList = (payload: any): PaginatedTransactions => {
    if (Array.isArray(payload)) {
        return {
            data: payload,
            current_page: 1,
            last_page: 1,
            per_page: payload.length,
            total: payload.length,
        };
    }
    return {
        data: payload?.data ?? [],
        current_page: payload?.current_page ?? 1,
        last_page: payload?.last_page ?? 1,
        per_page: payload?.per_page ?? 10,
        total: payload?.total ?? 0,
    };
};

// ─── SMALL UI PIECES ────────────────────────────────────────────────────────────
function StatCard({
    icon,
    tone,
    label,
    value,
    sub,
}: {
    icon: React.ReactNode;
    tone: "emerald" | "blue";
    label: string;
    value: string;
    sub: string;
}) {
    const toneCls =
        tone === "emerald"
            ? "bg-emerald-100 text-emerald-700"
            : "bg-blue-100 text-blue-700";

    return (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div
                className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${toneCls}`}
            >
                {icon}
            </div>
            <div className="min-w-0">
                <p className={labelCls}>{label}</p>
                <p className="truncate text-lg font-bold tabular-nums text-slate-900">
                    {value}
                </p>
                <p className="text-[11px] text-slate-500">{sub}</p>
            </div>
        </div>
    );
}

function TypeBadge({ type }: { type: string }) {
    return (
        <span
            className={`${badgeBase} ${
                bookingTypeStyle[type] ??
                "border-slate-200 bg-slate-100 text-slate-600"
            }`}
        >
            {type}
        </span>
    );
}

function SheetDivider({ className = "my-4" }: { className?: string }) {
    return <div className={`border-t border-slate-200 ${className}`} />;
}

// ─── SHEET BODY (same layout as the old drawer) ─────────────────────────────────
function TransactionDetail({ tx }: { tx: Transaction }) {
    return (
        <div className="text-sm">
            {/* Booking Reference */}
            <div className="mb-4">
                <p className={`mb-1 ${labelCls}`}>Booking Reference</p>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                    {tx.booking_reference}
                </span>
            </div>

            {/* Guest */}
            <div className="mb-4">
                <p className={`mb-1 ${labelCls}`}>Guest</p>
                <p className="font-medium text-slate-800">{tx.guest || "—"}</p>
            </div>

            {/* Booking Type */}
            <div className="mb-5 grid grid-cols-2 gap-4">
                <div>
                    <p className={`mb-1 ${labelCls}`}>Booking Type</p>
                    <TypeBadge type={tx.booking_type} />
                </div>
            </div>

            <SheetDivider />

            {/* Stay Information */}
            <p className={`mb-3 ${labelCls}`}>Stay Information</p>

            <div className="mb-5 space-y-3">
                {tx.stays?.map((stay, index) => {
                    const refunded = stay.status === "refunded";
                    const cancelled = stay.status === "cancelled";

                    return (
                        <div
                            key={index}
                            className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-4"
                        >
                            {(refunded || cancelled) && (
                                <div
                                    className="pointer-events-none absolute inset-0 flex items-center justify-center"
                                    style={{ zIndex: 20 }}
                                >
                                    <div
                                        style={{
                                            width: 180,
                                            height: 180,
                                            borderRadius: "50%",
                                            border: refunded
                                                ? "6px double #cf1322"
                                                : "6px double #595959",
                                            boxShadow: refunded
                                                ? "0 0 0 3px rgba(207,19,34,.15)"
                                                : "0 0 0 3px rgba(89,89,89,.15)",
                                            display: "flex",
                                            flexDirection: "column",
                                            justifyContent: "center",
                                            alignItems: "center",
                                            color: refunded
                                                ? "#cf1322"
                                                : "#595959",
                                            opacity: 0.22,
                                            transform: "rotate(-18deg)",
                                        }}
                                    >
                                        <div
                                            style={{
                                                fontSize: 13,
                                                letterSpacing: 4,
                                                fontWeight: 700,
                                            }}
                                        >
                                            {"LYNN ENNIA'S"}
                                        </div>
                                        <div
                                            style={{
                                                fontSize: 28,
                                                fontWeight: 900,
                                                letterSpacing: 4,
                                                lineHeight: 1.15,
                                            }}
                                        >
                                            {refunded ? "REFUNDED" : "CANCELLED"}
                                        </div>
                                        <div
                                            style={{
                                                fontSize: 12,
                                                letterSpacing: 3,
                                                marginTop: 4,
                                            }}
                                        >
                                            TRAVELERS INN
                                        </div>
                                    </div>
                                </div>
                            )}

                            <div className="relative z-10">
                                <div className="mb-4 flex items-start justify-between">
                                    <div>
                                        <p
                                            className={`font-semibold ${
                                                refunded
                                                    ? "text-red-500 line-through"
                                                    : "text-slate-900"
                                            }`}
                                        >
                                            Room {stay.room_number}
                                        </p>
                                        <p className="mt-1 text-sm text-slate-500">
                                            {stay.room_type}
                                        </p>
                                    </div>
                                    <span
                                        className={`${badgeBase} ${
                                            stay.stay_type === "short_stay"
                                                ? "border-yellow-200 bg-yellow-50 text-yellow-700"
                                                : "border-blue-200 bg-blue-50 text-blue-700"
                                        }`}
                                    >
                                        {stay.stay_type === "short_stay"
                                            ? "Short Stay"
                                            : "Overnight"}
                                    </span>
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <p className="text-xs text-slate-500">
                                            Check In
                                        </p>
                                        <p className="font-medium text-slate-800">
                                            {formatDay(stay.check_in_date)}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-slate-500">
                                            Check Out
                                        </p>
                                        <p className="font-medium text-slate-800">
                                            {formatDay(stay.check_out_date)}
                                        </p>
                                    </div>
                                </div>

                                <SheetDivider className="my-3" />

                                <div className="flex items-center justify-between">
                                    <span className="text-xs text-slate-500">
                                        Room Amount
                                    </span>
                                    <span className="font-bold tabular-nums text-emerald-600">
                                        {peso(stay.subtotal)}
                                    </span>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            <SheetDivider />

            {/* Payment Information */}
            <p className={`mb-3 ${labelCls}`}>Payment Information</p>

            <div className="mb-5 space-y-3">
                <div className="flex justify-between">
                    <span className="text-xs text-slate-500">Method</span>
                    <span
                        className={`${badgeBase} uppercase ${
                            paymentStyle[tx.payment_method ?? ""] ??
                            "border-slate-200 bg-slate-100 text-slate-600"
                        }`}
                    >
                        {tx.payment_method?.toUpperCase() ?? "N/A"}
                    </span>
                </div>
                <div className="flex justify-between">
                    <span className="text-xs text-slate-500">Reference</span>
                    <span className="font-mono text-xs text-slate-700">
                        {tx.payment_reference || "N/A"}
                    </span>
                </div>
                <div className="flex justify-between">
                    <span className="text-xs text-slate-500">Paid Amount</span>
                    <span className="font-bold tabular-nums text-emerald-600">
                        {peso(tx.paid_amount)}
                    </span>
                </div>
            </div>

            {/* Rooms */}
            <p className={`mb-3 ${labelCls}`}>Rooms</p>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="mb-3 flex justify-between">
                    <span className="text-xs text-slate-500">Total Rooms</span>
                    <span className="font-semibold tabular-nums text-slate-800">
                        {tx.total_rooms}
                    </span>
                </div>
                <SheetDivider className="my-2.5" />
                <div>
                    <span className="text-xs text-slate-500">Room Numbers</span>
                    <p className="mt-1 text-lg font-bold text-slate-900">
                        {tx.rooms}
                    </p>
                </div>
            </div>

            <SheetDivider className="my-[18px]" />

            {/* Payment History */}
            <p className={`mb-3 ${labelCls}`}>Payment History</p>

            <div className="mb-5 space-y-2">
                {tx.payments?.length ? (
                    tx.payments.map((p, i) => {
                        const isRefund = p.payment_status === "refunded";
                        return (
                            <div
                                key={i}
                                className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                            >
                                <div>
                                    <p className="text-xs font-semibold text-slate-800">
                                        {p.payment_method?.toUpperCase() ??
                                            "N/A"}
                                        {isRefund && (
                                            <span className="ml-2 text-red-600">
                                                (Refunded)
                                            </span>
                                        )}
                                    </p>
                                    <p className="text-[10px] text-slate-500">
                                        {p.payment_date
                                            ? new Date(
                                                  p.payment_date,
                                              ).toLocaleString("en-PH")
                                            : "—"}
                                        {p.reference ? ` • ${p.reference}` : ""}
                                    </p>
                                </div>
                                <span
                                    className={`font-bold tabular-nums ${
                                        isRefund
                                            ? "text-red-600"
                                            : "text-emerald-600"
                                    }`}
                                >
                                    {isRefund ? "-" : ""}
                                    {peso(p.amount)}
                                </span>
                            </div>
                        );
                    })
                ) : (
                    <p className="text-xs text-slate-500">
                        No payments recorded
                    </p>
                )}
            </div>

            <SheetDivider />

            {/* Payment Summary */}
            <p className={`mb-3 ${labelCls}`}>Payment Summary</p>

            <div className="space-y-3">
                <div className="flex justify-between">
                    <span className="text-slate-600">Total Booking</span>
                    <span className="tabular-nums text-slate-800">
                        {peso(tx.total_price)}
                    </span>
                </div>
                <div className="flex justify-between">
                    <span className="text-slate-600">Amount Paid</span>
                    <span className="tabular-nums text-emerald-600">
                        {peso(tx.paid_amount)}
                    </span>
                </div>
                {Number(tx.refunded_amount || 0) > 0 && (
                    <div className="flex justify-between">
                        <span className="font-medium text-red-600">
                            Refunded
                        </span>
                        <span className="font-bold tabular-nums text-red-600">
                            -{peso(tx.refunded_amount)}
                        </span>
                    </div>
                )}
                {Number(tx.cancelled_amount || 0) > 0 && (
                    <div className="flex justify-between">
                        <span className="font-medium text-slate-600">
                            Cancelled
                        </span>
                        <span className="font-bold tabular-nums text-slate-600">
                            -{peso(tx.cancelled_amount)}
                        </span>
                    </div>
                )}
                <SheetDivider className="my-2" />
                <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800">
                        Amount Received
                    </span>
                    <span className="text-lg font-bold tabular-nums text-emerald-600">
                        {peso(tx.amount)}
                    </span>
                </div>
                <div className="flex justify-between text-xs text-slate-500">
                    <span>Date</span>
                    <span>{formatDate(tx.date)}</span>
                </div>
            </div>
        </div>
    );
}

// ─── MAIN COMPONENT ─────────────────────────────────────────────────────────────
export default function TransactionsPage() {
    const [search, setSearch] = useState<string>("");
    const [debouncedSearch, setDebouncedSearch] = useState<string>("");
    const [type, setType] = useState<string>("all");
    const [page, setPage] = useState<number>(1);
    const [perPage, setPerPage] = useState<number>(10);
    const [selected, setSelected] = useState<Transaction | null>(null);
    const [sheetOpen, setSheetOpen] = useState(false);
    const [exporting, setExporting] = useState(false);

    // Debounce search (400ms) and reset to page 1
    useEffect(() => {
        const t = setTimeout(() => {
            setDebouncedSearch(search.trim());
            setPage(1);
        }, 400);
        return () => clearTimeout(t);
    }, [search]);

    // ─── QUERIES ─────────────────────────────────────────────────────────────────
    const transactionsQuery = useQuery({
        queryKey: ["transactions", page, perPage, type, debouncedSearch],
        placeholderData: keepPreviousData,
        queryFn: async ({ signal }) => {
            const params: Record<string, string | number> = {
                page,
                per_page: perPage,
            };
            if (debouncedSearch) params.search = debouncedSearch;
            if (type !== "all") params.type = type;

            const res = await api.get("/transactions", { params, signal });
            return normalizeList(res.data);
        },
    });

    const summaryQuery = useQuery({
        queryKey: ["transactions-summary"],
        queryFn: async ({ signal }) => {
            const res = await api.get("/transactions/summary", { signal });
            return {
                total_records: Number(res.data.total_records ?? 0),
                total_revenue: Number(res.data.total_revenue ?? 0),
            };
        },
    });

    useEffect(() => {
        if (transactionsQuery.error) {
            console.error(transactionsQuery.error);
            toast.error(
                errMsg(transactionsQuery.error, "Failed to load transactions."),
            );
        }
    }, [transactionsQuery.error]);

    useEffect(() => {
        if (summaryQuery.error) {
            console.error(summaryQuery.error);
            toast.error(errMsg(summaryQuery.error, "Failed to load summary."));
        }
    }, [summaryQuery.error]);

    // ─── DERIVED VALUES ──────────────────────────────────────────────────────────
    const listData = transactionsQuery.data;
    const rows = useMemo(() => listData?.data ?? [], [listData]);
    const total = listData?.total ?? 0;
    const lastPage = listData?.last_page ?? 1;
    const currentPage = listData?.current_page ?? page;

    const summary = summaryQuery.data ?? { total_records: 0, total_revenue: 0 };

    const pageAmount = useMemo(
        () => rows.reduce((sum, row) => sum + Number(row.amount || 0), 0),
        [rows],
    );

    const from = total === 0 ? 0 : (currentPage - 1) * perPage + 1;
    const to = Math.min(from + rows.length - 1, total);

    const cardsLoading = summaryQuery.isLoading || transactionsQuery.isLoading;

    // ─── HANDLERS ────────────────────────────────────────────────────────────────
    const handleTypeChange = (value: string) => {
        setType(value);
        setPage(1);
    };

    const handlePerPageChange = (value: string) => {
        setPerPage(Number(value));
        setPage(1);
    };

    const openDetails = (row: Transaction) => {
        setSelected(row);
        setSheetOpen(true);
    };

    // ─── EXPORT ──────────────────────────────────────────────────────────────────
    const fetchAllForExport = useCallback(async (): Promise<Transaction[]> => {
        const count = summary.total_records;
        const res = await api.get("/transactions", {
            params: { per_page: Math.max(count, 1) },
        });
        return Array.isArray(res.data) ? res.data : res.data.data || [];
    }, [summary.total_records]);

    const exportToExcel = useCallback(async (exportRows: Transaction[]) => {
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet("Transactions");

        const headers = [
            "Booking Ref",
            "Guest",
            "Booking Type",
            "Rooms",
            "Total Rooms",
            "Amount Received",
            "Payment",
            "Date",
        ];

        const colCount = headers.length;
        const lastColLetter = String.fromCharCode(64 + colCount);

        worksheet.columns = headers.map(() => ({ width: 20 }));
        worksheet.mergeCells(`A1:${lastColLetter}1`);

        const titleCell = worksheet.getCell("A1");
        titleCell.value = "HOTEL TRANSACTIONS REPORT";
        titleCell.font = { size: 14, bold: true };
        titleCell.alignment = { horizontal: "center", vertical: "middle" };
        worksheet.getRow(1).height = 25;

        const headerRow = worksheet.getRow(2);
        headerRow.values = headers;

        headerRow.eachCell((cell, colNumber) => {
            const border: any = {
                top: { style: "medium" },
                bottom: { style: "medium" },
            };
            if (colNumber === 1) border.left = { style: "medium" };
            if (colNumber === colCount) border.right = { style: "medium" };
            cell.border = border;
            cell.font = { bold: true };
            cell.alignment = { horizontal: "center" };
            cell.fill = {
                type: "pattern",
                pattern: "solid",
                fgColor: { argb: "FFEFEFEF" },
            };
        });

        let totalAmount = 0;

        exportRows.forEach((item, index) => {
            const rowIndex = index + 3;
            const row = worksheet.getRow(rowIndex);

            const amount = Number(item.amount || 0);
            totalAmount += amount;

            const dateStr = item.date ? formatDate(item.date) : "";

            row.getCell(1).value = item.booking_reference;
            row.getCell(2).value = item.guest;
            row.getCell(3).value = item.booking_type;
            row.getCell(4).value = item.rooms;
            row.getCell(5).value = item.total_rooms;
            row.getCell(6).value = amount;
            row.getCell(7).value = item.payment_method?.toUpperCase() ?? "N/A";
            row.getCell(8).value = dateStr;

            row.eachCell((cell, colNumber) => {
                const border: any = {
                    top: { style: "thin" },
                    bottom: { style: "thin" },
                    left: { style: "thin" },
                    right: { style: "thin" },
                };
                if (colNumber === 1) border.left = { style: "medium" };
                if (colNumber === colCount) border.right = { style: "medium" };
                cell.border = border;
                if (colNumber === 6) cell.numFmt = "₱#,##0.00";
                cell.alignment = {
                    vertical: "middle",
                    horizontal:
                        colNumber === 6
                            ? "right"
                            : colNumber === 5
                              ? "center"
                              : "left",
                };
            });
        });

        const totalRowIndex = exportRows.length + 3;
        const totalRow = worksheet.getRow(totalRowIndex);

        worksheet.mergeCells(`A${totalRowIndex}:E${totalRowIndex}`);
        totalRow.getCell(1).value = "TOTAL";
        totalRow.getCell(1).font = { bold: true, size: 12 };
        totalRow.getCell(1).alignment = {
            horizontal: "right",
            vertical: "middle",
        };

        totalRow.getCell(6).value = totalAmount;
        totalRow.getCell(6).numFmt = "₱#,##0.00";
        totalRow.getCell(6).font = { bold: true, size: 12 };
        totalRow.getCell(6).alignment = {
            horizontal: "right",
            vertical: "middle",
        };

        totalRow.eachCell((cell, colNumber) => {
            const border: any = {
                top: { style: "double" },
                bottom: { style: "medium" },
                left: { style: "thin" },
                right: { style: "thin" },
            };
            if (colNumber === 1) border.left = { style: "medium" };
            if (colNumber === colCount) border.right = { style: "medium" };
            cell.border = border;
        });

        totalRow.eachCell((cell) => {
            cell.fill = {
                type: "pattern",
                pattern: "solid",
                fgColor: { argb: "FFF0F8F4" },
            };
        });

        const summaryRowIndex = totalRowIndex + 2;
        const summaryRow = worksheet.getRow(summaryRowIndex);
        worksheet.mergeCells(`A${summaryRowIndex}:E${summaryRowIndex}`);
        summaryRow.getCell(1).value = `Total Transactions: ${exportRows.length}`;
        summaryRow.getCell(1).font = { size: 11 };
        summaryRow.getCell(1).alignment = { horizontal: "left" };

        worksheet.mergeCells(`F${summaryRowIndex}:H${summaryRowIndex}`);
        summaryRow.getCell(6).value = `Total Income: ₱${totalAmount.toLocaleString()}`;
        summaryRow.getCell(6).font = { bold: true, size: 11 };
        summaryRow.getCell(6).alignment = { horizontal: "right" };

        if (exportRows.length > 0) {
            const lastRow = worksheet.getRow(exportRows.length + 2);
            lastRow.eachCell((cell, colNumber) => {
                const border: any = {
                    top: { style: "thin" },
                    bottom: { style: "medium" },
                    left: { style: "thin" },
                    right: { style: "thin" },
                };
                if (colNumber === 1) border.left = { style: "medium" };
                if (colNumber === colCount) border.right = { style: "medium" };
                cell.border = border;
            });
        }

        const buffer = await workbook.xlsx.writeBuffer();

        saveAs(
            new Blob([buffer], {
                type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            }),
            "Hotel_Transactions_Report.xlsx",
        );
    }, []);

    const handleExport = useCallback(async () => {
        try {
            setExporting(true);
            const allRows = await fetchAllForExport();
            const typeLabel =
                TYPE_OPTIONS.find((o) => o.value === type)?.label ?? "";
            const exportRows =
                type === "all"
                    ? allRows
                    : allRows.filter((r) => r.booking_type === typeLabel);
            await exportToExcel(exportRows);
        } catch (err) {
            console.error("Export failed:", err);
            toast.error(errMsg(err, "Export failed."));
        } finally {
            setExporting(false);
        }
    }, [fetchAllForExport, exportToExcel, type]);

    // ─── RENDER ──────────────────────────────────────────────────────────────────
    return (
        <div className="mx-auto max-w-7xl">
            {/* ─── TITLE BAR ───────────────────────────────────────────────── */}
            <div className="mb-4">
                <h1 className="text-xl font-bold text-slate-900">
                    Transactions
                </h1>
                <p className="text-xs text-slate-500">
                    View and export all booking transaction records.
                </p>
            </div>

            {/* ─── SUMMARY CARDS ───────────────────────────────────────────── */}
            <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {cardsLoading ? (
                    Array.from({ length: 3 }).map((_, i) => (
                        <Skeleton
                            key={i}
                            className="h-[90px] rounded-xl bg-slate-200"
                        />
                    ))
                ) : (
                    <>
                        <StatCard
                            icon={<Receipt className="size-5" />}
                            tone="blue"
                            label="Total Records"
                            value={summary.total_records.toLocaleString()}
                            sub="All bookings"
                        />
                        <StatCard
                            icon={<Wallet className="size-5" />}
                            tone="emerald"
                            label="Total Revenue"
                            value={peso(summary.total_revenue)}
                            sub="Paid minus refunds"
                        />
                        <StatCard
                            icon={<Layers className="size-5" />}
                            tone="emerald"
                            label="Page Total"
                            value={peso(pageAmount)}
                            sub={`${rows.length} record(s) on this page`}
                        />
                    </>
                )}
            </div>

            {/* ─── TABLE CARD ──────────────────────────────────────────────── */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                {/* BANNER */}
                <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50/60 px-5 py-3">
                    <div className="min-w-0 flex-1">
                        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
                            Transaction History
                        </h2>
                        <p className="truncate text-xs text-slate-500">
                            Click a row to see full booking details
                        </p>
                    </div>

                    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                        <div className="relative w-full sm:w-64">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search ref, guest, rooms..."
                                className={searchInputCls}
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => setSearch("")}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                    aria-label="Clear search"
                                >
                                    <X className="size-3.5" />
                                </button>
                            )}
                        </div>

                        <Select value={type} onValueChange={handleTypeChange}>
                            <SelectTrigger className={selectTriggerCls}>
                                <SelectValue placeholder="All Types" />
                            </SelectTrigger>
                            <SelectContent className={selectContentCls}>
                                {TYPE_OPTIONS.map((o) => (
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

                        <button
                            type="button"
                            onClick={handleExport}
                            disabled={exporting}
                            className={`${primaryBtnCls} !h-9 !py-0`}
                        >
                            {exporting && (
                                <Loader2 className="size-3.5 animate-spin" />
                            )}
                            {exporting ? "Exporting…" : "Export Excel"}
                        </button>
                    </div>
                </div>

                {/* TABLE */}
                <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                        <thead className="bg-slate-100/70">
                            <tr className="border-b border-slate-200">
                                {COLUMNS.map((c) => (
                                    <th
                                        key={c.label}
                                        className={`${thCls} ${c.align}`}
                                    >
                                        {c.label}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody
                            className={
                                transactionsQuery.isPlaceholderData
                                    ? "opacity-60"
                                    : ""
                            }
                        >
                            {transactionsQuery.isLoading ? (
                                Array.from({ length: 5 }).map((_, r) => (
                                    <tr
                                        key={r}
                                        className="border-b border-slate-100"
                                    >
                                        {Array.from({ length: COL_COUNT }).map(
                                            (_, c) => (
                                                <td
                                                    key={c}
                                                    className="px-3 py-3"
                                                >
                                                    <Skeleton className="h-4 w-16 bg-slate-200" />
                                                </td>
                                            ),
                                        )}
                                    </tr>
                                ))
                            ) : rows.length === 0 ? (
                                <tr>
                                    <td colSpan={COL_COUNT}>
                                        <div className="py-16 text-center">
                                            <p className="font-semibold text-slate-600">
                                                {debouncedSearch
                                                    ? `No transactions match "${debouncedSearch}"`
                                                    : "No transactions found"}
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                rows.map((row) => (
                                    <tr
                                        key={row.id}
                                        onClick={() => openDetails(row)}
                                        className="cursor-pointer border-b border-slate-100 transition-colors hover:bg-emerald-50/40"
                                    >
                                        <td className="px-3 py-3">
                                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                                                {row.booking_reference}
                                            </span>
                                        </td>
                                        <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-900">
                                            {row.guest || "—"}
                                        </td>
                                        <td className="px-3 py-3 text-center">
                                            <TypeBadge type={row.booking_type} />
                                        </td>
                                        <td className="px-3 py-3 text-center font-semibold text-slate-900">
                                            {row.rooms}
                                        </td>
                                        <td className="px-3 py-3 text-center font-semibold tabular-nums text-slate-800">
                                            {row.total_rooms}
                                        </td>
                                        <td className="whitespace-nowrap px-3 py-3 text-right font-bold tabular-nums text-emerald-700">
                                            {peso(row.amount)}
                                        </td>
                                        <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                                            {formatDate(row.date)}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* FOOTER PAGINATION */}
                {total > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/40 px-5 py-3">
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
                                {total}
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
                                <SelectTrigger
                                    className={`${selectTriggerCls} !h-8 !w-[110px]`}
                                >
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
                                    setPage(Math.max(1, currentPage - 1))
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
                                    setPage(Math.min(lastPage, currentPage + 1))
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

            {/* ─── DETAILS SHEET (340px, same as old drawer) ───────────────── */}
            <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
                <SheetContent
                    side="right"
                    onOpenAutoFocus={(e) => e.preventDefault()}
                    className="flex w-[340px] max-w-[100vw] flex-col gap-0 border-l border-slate-200 bg-white p-0 shadow-lg outline-none ring-0 sm:!max-w-[340px]"
                >
                    <SheetHeader className="space-y-0 border-b border-slate-200 px-6 py-[18px] text-left">
                        <SheetTitle className="text-base font-bold text-slate-900">
                            Transaction Details
                        </SheetTitle>
                        <SheetDescription className="sr-only">
                            Full details of the selected booking transaction
                        </SheetDescription>
                    </SheetHeader>

                    <div className="flex-1 overflow-y-auto px-6 py-5">
                        {selected && <TransactionDetail tx={selected} />}
                    </div>
                </SheetContent>
            </Sheet>
        </div>
    );
}