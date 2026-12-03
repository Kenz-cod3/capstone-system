import { Fragment, useEffect, useState } from "react";
import { toast } from "sonner";
import {
    CheckCircle2,
    Search,
    X,
    ChevronRight,
    ChevronLeft,
} from "lucide-react";
import {
    keepPreviousData,
    useQuery,
    useQueryClient,
} from "@tanstack/react-query";
import api, { API_BASE } from "@/services/api";
import { Skeleton } from "@/components/ui/skeleton";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";

/* ───────────── Types ───────────── */
interface RoomIncident {
    id: number;
    room_id: number;
    cleaner_id: number | null;
    booking_id: number | null;
    report_type: "damaged" | "lost" | "found";
    status: "pending" | "repairing" | "resolved";
    note: string | null;
    damage_cost: string | number | null;
    settled_at: string | null;
    settled_via?: "cash" | "qrph" | "booking" | null;
    payment?: {
        id: number;
        receipt_number: string | null;
        amount: string | number;
        payment_method: string;
        gcash_reference: string | null;
        bank_reference?: string | null;
        payment_date: string | null;
        receiver: {
            id: number;
            first_name: string;
            last_name: string;
        } | null;
    } | null;
    guest_notified?: boolean;
    photos: string[];
    reported_at: string | null;
    resolved_at: string | null;
    created_at: string;
    updated_at: string;
    room: {
        id: number;
        room_number: string;
    } | null;
    cleaner: {
        id: number;
        first_name: string;
        last_name: string;
    } | null;
    resolvedBy: {
        id: number;
        first_name: string;
        last_name: string;
    } | null;
    booking: {
        id: number;
        booking_reference: string;
        guest_name: string | null;
        user: {
            id: number;
            first_name: string;
            last_name: string;
            email: string | null;
        } | null;
        walkInGuest: {
            id: number;
            first_name: string;
            middle_name: string | null;
            last_name: string;
        } | null;
    } | null;
}

/* ───────────── Helpers / constants ───────────── */
const peso = (n: number | string | null | undefined) => {
    const num = Number(n || 0);
    const abs = Math.abs(num).toLocaleString("en-PH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
    return `${num < 0 ? "-" : ""}₱${abs}`;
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

const getGuestName = (r: RoomIncident): string | null => {
    const b = r.booking;
    if (!b) return null;
    if (b.guest_name) return b.guest_name;
    if (b.user) return `${b.user.first_name} ${b.user.last_name}`;
    if (b.walkInGuest) {
        const wg = b.walkInGuest;
        return `${wg.first_name} ${wg.middle_name ? wg.middle_name + " " : ""}${wg.last_name}`;
    }
    return null;
};

const getCleanerName = (r: RoomIncident): string | null =>
    r.cleaner ? `${r.cleaner.first_name} ${r.cleaner.last_name}` : null;

const typeStyle: Record<string, string> = {
    damaged: "bg-red-50 text-red-700 border-red-200",
    lost: "bg-yellow-50 text-yellow-700 border-yellow-200",
    found: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

const statusStyle: Record<string, string> = {
    pending: "bg-yellow-50 text-yellow-700 border-yellow-200",
    repairing: "bg-blue-50 text-blue-700 border-blue-200",
    resolved: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

const methodLabel = (m?: string | null) =>
    m === "qrph"
        ? "QR Ph"
        : m === "cash"
          ? "Cash"
          : m === "gcash"
            ? "GCash"
            : m === "bank"
              ? "Bank"
              : null;

const STATUS_OPTIONS = [
    { value: "all", label: "All Status" },
    { value: "pending", label: "Pending" },
    { value: "repairing", label: "Repairing" },
    { value: "resolved", label: "Resolved" },
] as const;

const TYPE_OPTIONS = [
    { value: "all", label: "All Types" },
    { value: "damaged", label: "Damaged" },
    { value: "lost", label: "Lost" },
    { value: "found", label: "Found" },
] as const;

/* Shared select styles */
const selectTriggerCls =
    "h-9 w-[140px] gap-2 rounded-lg !border !border-slate-200 !bg-white px-3 text-xs font-medium text-slate-700 shadow-sm outline-none transition-colors hover:!border-slate-300 hover:!bg-slate-50 focus:!border-emerald-500 focus:!ring-2 focus:!ring-emerald-500/20 focus-visible:!border-emerald-500 focus-visible:!ring-2 focus-visible:!ring-emerald-500/20 data-[state=open]:!border-emerald-500 data-[state=open]:!ring-2 data-[state=open]:!ring-emerald-500/20";

const selectContentCls =
    "rounded-lg border border-slate-200 bg-white p-1 shadow-md outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0";

const selectItemCls =
    "cursor-pointer rounded-md py-2 pl-2 pr-8 text-xs font-medium text-slate-700 focus:bg-emerald-50 focus:text-emerald-700 data-[state=checked]:font-semibold data-[state=checked]:text-emerald-700";

/* Open / close animation shared by every dialog */
const dialogAnim =
    "data-[state=open]:animate-in data-[state=closed]:animate-out fade-in-0 fade-out-0 zoom-in-95 zoom-out-95 slide-in-from-bottom-2 duration-200";

type StatusFilter = (typeof STATUS_OPTIONS)[number]["value"];
type TypeFilter = (typeof TYPE_OPTIONS)[number]["value"];

const COLUMNS = [
    "",
    "Room",
    "Type",
    "Status",
    "Reported By",
    "Date",
    "Guest",
    "Booking Ref",
    "Damage Cost",
];

/* Circular spinner made of bars + blurred dialog overlay */
const spinnerCss = `
  .dr-spinner i {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 2px;
    height: 4px;
    margin: -2px 0 0 -1px;
    border-radius: 1px;
    background: currentColor;
    opacity: 0.15;
    animation: dr-bar-fade 1s linear infinite;
  }
  @keyframes dr-bar-fade {
    0%   { opacity: 1; }
    100% { opacity: 0.15; }
  }
  [data-slot="dialog-overlay"],
  [data-slot="alert-dialog-overlay"] {
    background: rgba(15,23,42,.45) !important;
    backdrop-filter: blur(6px);
  }
`;

const Spinner = () => (
    <span
        className="dr-spinner relative inline-block size-3.5 shrink-0"
        aria-hidden="true"
    >
        {Array.from({ length: 12 }).map((_, i) => (
            <i
                key={i}
                style={{
                    transform: `rotate(${i * 30}deg) translateY(-5px)`,
                    animationDelay: `${(i - 12) / 12}s`,
                }}
            />
        ))}
    </span>
);

/* ───────────── Payment card ───────────── */
const Field = ({
    label,
    children,
    mono = false,
}: {
    label: string;
    children: React.ReactNode;
    mono?: boolean;
}) => (
    <div className="min-w-0">
        <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            {label}
        </p>
        <div
            className={`truncate text-xs font-medium text-slate-800 ${
                mono ? "font-mono" : ""
            }`}
        >
            {children}
        </div>
    </div>
);

function PaymentCard({
    r,
    settling,
    onSettle,
}: {
    r: RoomIncident;
    settling: boolean;
    onSettle: (id: number) => void;
}) {
    const p = r.payment;
    const isBooking = r.settled_via === "booking";
    const baseMethod = methodLabel(p?.payment_method ?? r.settled_via);
    const method = isBooking
        ? `With booking${baseMethod ? ` · ${baseMethod}` : ""}`
        : baseMethod;
    // Ang amount ng booking payment ay kasama ang room, kaya damage cost ang ipakita
    const amount = isBooking ? r.damage_cost : (p?.amount ?? r.damage_cost);
    const isQr = (p?.payment_method ?? r.settled_via) === "qrph";
    const isCash = (p?.payment_method ?? r.settled_via) === "cash";

    // A receiver means a staff member handled it (cash, or a QR Ph they
    // generated for the guest). No receiver on QR Ph = the guest paid on
    // their own online.
    const staffName = p?.receiver
        ? `${p.receiver.first_name} ${p.receiver.last_name}`
        : null;

    const payerLabel = staffName
        ? isQr
            ? "Assisted by"
            : "Received by"
        : "Paid by";

    const payerName =
        staffName ?? (isQr ? (getGuestName(r) ?? "Guest (online)") : "—");

    /* ── Settled ── */
    if (r.settled_at) {
        return (
            <div className="overflow-hidden rounded-xl border border-emerald-200 bg-white">
                <div className="flex items-center justify-between gap-3 border-b border-emerald-100 bg-emerald-50/60 px-4 py-2.5">
                    <div className="flex items-center gap-2">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                            Payment
                        </p>
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            <CheckCircle2 className="size-3" /> Settled
                        </span>
                    </div>
                    <p className="text-sm font-bold tabular-nums text-emerald-700">
                        {peso(amount)}
                    </p>
                </div>

                <div className="grid gap-x-6 gap-y-3 px-4 py-3 sm:grid-cols-3">
                    <Field label="Method">{method ?? "—"}</Field>
                    <Field label={payerLabel}>{payerName}</Field>
                    <Field label="Paid on">
                        {formatDate(p?.payment_date ?? r.settled_at)}
                    </Field>
                    <Field label="Receipt no." mono>
                        {p?.receipt_number ?? "—"}
                    </Field>
                    {!isCash && (
                        <div className="sm:col-span-2">
                            <Field label="Reference" mono>
                                {p?.gcash_reference ||
                                    p?.bank_reference ||
                                    "—"}
                            </Field>
                        </div>
                    )}
                </div>
            </div>
        );
    }

    /* ── Unsettled ── */
    return (
        <div className="overflow-hidden rounded-xl border border-red-200 bg-white">
            <div className="flex items-center justify-between gap-3 border-b border-red-100 bg-red-50/60 px-4 py-2.5">
                <div className="flex items-center gap-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Payment
                    </p>
                    <span className="rounded-full border border-red-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-red-700">
                        Unsettled
                    </span>
                </div>
                <p className="text-sm font-bold tabular-nums text-red-700">
                    {r.damage_cost !== null && r.damage_cost !== undefined
                        ? peso(r.damage_cost)
                        : "Cost not set"}
                </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <p className="text-xs text-slate-500">
                    Waiting for the guest to pay the damage fee.
                </p>
                {r.booking_id && (
                    <button
                        onClick={() => onSettle(r.id)}
                        disabled={settling}
                        className="flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-red-600 hover:bg-red-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {settling && <Spinner />}
                        Receive Cash
                    </button>
                )}
            </div>
        </div>
    );
}

/* ───────────── Page ───────────── */
export default function DamagedRooms() {
    const queryClient = useQueryClient();

    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
    const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
    const [search, setSearch] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");

    // dropdown rows + selected photo per row
    const [expandedIds, setExpandedIds] = useState<number[]>([]);
    const [activePhoto, setActivePhoto] = useState<Record<number, number>>({});

    // action states
    const [preview, setPreview] = useState<{
        photos: string[];
        index: number;
        title: string;
    } | null>(null);
    const [repairingId, setRepairingId] = useState<number | null>(null);
    const [settlingId, setSettlingId] = useState<number | null>(null);
    const [editingCostId, setEditingCostId] = useState<number | null>(null);
    const [costInput, setCostInput] = useState("");
    const [savingCostId, setSavingCostId] = useState<number | null>(null);

    // QR Ph payment for damage fee
    const [qrLoadingId, setQrLoadingId] = useState<number | null>(null);
    const [qr, setQr] = useState<{
        incidentId: number;
        amount: number;
        imageUrl: string | null;
        testUrl: string | null;
        room: string;
    } | null>(null);

    // notify guest modal
    const [notifyTarget, setNotifyTarget] = useState<RoomIncident | null>(null);
    const [notifyCost, setNotifyCost] = useState("");
    const [notifyMessage, setNotifyMessage] = useState("");
    const [notifyError, setNotifyError] = useState<string | null>(null);
    const [sendingNotify, setSendingNotify] = useState(false);

    // next / previous photo in the viewer (wraps around)
    const stepPreview = (dir: 1 | -1) =>
        setPreview((p) =>
            p && p.photos.length > 1
                ? {
                      ...p,
                      index:
                          (p.index + dir + p.photos.length) % p.photos.length,
                  }
                : p,
        );

    useEffect(() => {
        if (!preview) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "ArrowRight") stepPreview(1);
            if (e.key === "ArrowLeft") stepPreview(-1);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [!!preview]);

    // ── TanStack Query ─────────────────────────────────────
    // debounce search so the API isn't hit on every keystroke
    useEffect(() => {
        const t = setTimeout(() => {
            setDebouncedSearch(search.trim());
            setPage(1);
            setExpandedIds([]);
        }, 400);
        return () => clearTimeout(t);
    }, [search]);

    const { data: tableData, isLoading: loading } = useQuery({
        queryKey: [
            "incidents",
            "list",
            {
                page,
                pageSize,
                statusFilter,
                typeFilter,
                search: debouncedSearch,
            },
        ],
        queryFn: async () => {
            const res = await api.get("/housekeeper/incidents", {
                params: {
                    page,
                    per_page: pageSize,
                    status: statusFilter === "all" ? undefined : statusFilter,
                    type: typeFilter === "all" ? undefined : typeFilter,
                    search: debouncedSearch || undefined,
                },
            });
            return res.data;
        },
        placeholderData: keepPreviousData,
    });

    const allRows: RoomIncident[] = Array.isArray(tableData)
        ? tableData
        : (tableData?.data ?? []);

    const meta = {
        current_page: tableData?.current_page ?? page,
        last_page: tableData?.last_page ?? 1,
        total: tableData?.total ?? allRows.length,
    };

    const refresh = () =>
        queryClient.invalidateQueries({ queryKey: ["incidents"] });

    const from = meta.total === 0 ? 0 : (meta.current_page - 1) * pageSize + 1;
    const to = Math.min(from + allRows.length - 1, meta.total);

    // Filtering + search now happen on the backend
    const rows = allRows;

    // ── Handlers ───────────────────────────────────────────
    const toggleExpanded = (id: number) =>
        setExpandedIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
        );

    const changeStatus = (value: string) => {
        setStatusFilter(value as StatusFilter);
        setPage(1);
        setExpandedIds([]);
    };

    const changeType = (value: string) => {
        setTypeFilter(value as TypeFilter);
        setPage(1);
        setExpandedIds([]);
    };

    const changePage = (p: number) => {
        if (p < 1 || p > meta.last_page || p === page) return;
        setExpandedIds([]);
        setPage(p);
    };

    const changePageSize = (value: string) => {
        setPageSize(parseInt(value));
        setPage(1);
        setExpandedIds([]);
    };

    const errMsg = (err: any, fallback: string) => {
        const data = err?.response?.data;
        const firstError: any = Object.values(data?.errors ?? {})[0];
        return data?.message || firstError?.[0] || fallback;
    };

    const markResolved = async (id: number) => {
        try {
            setRepairingId(id);
            await api.put(`/housekeeper/incidents/${id}/status`, {
                status: "resolved",
            });
            toast.success("Incident marked as resolved.");
            await refresh();
        } catch (err) {
            toast.error(errMsg(err, "Failed to update status."));
        } finally {
            setRepairingId(null);
        }
    };

    const startEditCost = (report: RoomIncident) => {
        setEditingCostId(report.id);
        setCostInput(
            report.damage_cost !== null && report.damage_cost !== undefined
                ? String(Number(report.damage_cost))
                : "",
        );
    };

    const saveCost = async (id: number) => {
        try {
            setSavingCostId(id);
            await api.put(`/incidents/${id}/cost`, {
                damage_cost: costInput === "" ? null : Number(costInput),
            });
            setEditingCostId(null);
            toast.success("Damage cost saved.");
            await refresh();
        } catch (err) {
            toast.error(errMsg(err, "Failed to save cost."));
        } finally {
            setSavingCostId(null);
        }
    };

    const markSettled = async (id: number) => {
        if (
            !window.confirm(
                "Receive cash payment for this damage fee? Gawin lang ito kung natanggap mo na ang bayad ng guest.",
            )
        )
            return;
        try {
            setSettlingId(id);
            await api.put(`/incidents/${id}/settle`);
            toast.success("Cash payment recorded.");
            await refresh();
        } catch (err) {
            toast.error(errMsg(err, "Failed to record payment."));
        } finally {
            setSettlingId(null);
        }
    };

    // ── QR Ph payment for damage fee ───────────────────────
    const startQr = async (r: RoomIncident) => {
        try {
            setQrLoadingId(r.id);
            const res = await api.post(`/incidents/${r.id}/pay-qr`);
            setQr({
                incidentId: r.id,
                amount: Number(r.damage_cost) || 0,
                imageUrl: res.data.qr_image_url ?? null,
                testUrl: res.data.test_url ?? null,
                room: r.room?.room_number ?? "—",
            });
        } catch (err) {
            toast.error(errMsg(err, "Failed to generate QR."));
        } finally {
            setQrLoadingId(null);
        }
    };

    // Poll the DB (read-only). Only the PayMongo webhook marks it paid.
    useEffect(() => {
        if (!qr) return;
        const t = window.setInterval(async () => {
            try {
                const res = await api.get(
                    `/incidents/${qr.incidentId}/payment-status`,
                );
                if (res.data?.paid === true) {
                    window.clearInterval(t);
                    setQr(null);
                    toast.success("Damage fee paid via QR Ph.");
                    await refresh();
                }
            } catch {
                /* ignore, try again next tick */
            }
        }, 4000);
        return () => window.clearInterval(t);
    }, [qr?.incidentId]);

    const openNotify = (report: RoomIncident) => {
        setNotifyTarget(report);
        setNotifyCost(
            report.damage_cost !== null && report.damage_cost !== undefined
                ? String(Number(report.damage_cost))
                : "",
        );
        setNotifyMessage("");
        setNotifyError(null);
    };

    const closeNotify = () => {
        if (!sendingNotify) setNotifyTarget(null);
    };

    const sendNotify = async () => {
        if (!notifyTarget) return;

        const isDamaged = notifyTarget.report_type === "damaged";
        if (isDamaged && (notifyCost === "" || Number(notifyCost) <= 0)) {
            setNotifyError("Please enter the damage fee before sending.");
            return;
        }

        try {
            setSendingNotify(true);
            setNotifyError(null);
            await api.post(`/incidents/${notifyTarget.id}/notify-guest`, {
                ...(isDamaged ? { damage_cost: Number(notifyCost) } : {}),
                message: notifyMessage.trim() || undefined,
                resend: !!notifyTarget.guest_notified,
            });
            toast.success(
                notifyTarget.guest_notified
                    ? "Email resent to guest."
                    : "Email sent to guest.",
            );
            setNotifyTarget(null);
            await refresh();
        } catch (err: any) {
            setNotifyError(
                err?.response?.data?.message ??
                    "Failed to send. Please try again.",
            );
        } finally {
            setSendingNotify(false);
        }
    };

    /* ───────────── Render ───────────── */
    return (
        <>
            <style>{spinnerCss}</style>

            <div className="mx-auto max-w-7xl">
                {/* Title bar */}
                <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="text-xl font-bold text-slate-900">
                            Room Incidents
                        </h1>
                        <p className="text-xs text-slate-500">
                            Damaged, lost and found items reported by
                            housekeeping.
                        </p>
                    </div>
                </div>

                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                    {/* Banner */}
                    <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50/60 px-5 py-3">
                        <div className="min-w-0 flex-1">
                            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                                Incident Records
                            </h2>
                            <p className="truncate text-xs text-slate-500">
                                Click a row to view photos and details.
                            </p>
                        </div>

                        {/* Search */}
                        <div className="relative w-full sm:w-64">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search room, guest, staff, ref..."
                                className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-8 text-xs text-slate-700 shadow-sm placeholder:text-slate-400 hover:border-slate-300 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                            />
                            {search && (
                                <button
                                    onClick={() => setSearch("")}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
                                    aria-label="Clear search"
                                >
                                    <X className="size-3.5" />
                                </button>
                            )}
                        </div>

                        <Select
                            value={statusFilter}
                            onValueChange={changeStatus}
                        >
                            <SelectTrigger className={selectTriggerCls}>
                                <SelectValue placeholder="Status" />
                            </SelectTrigger>
                            <SelectContent className={selectContentCls}>
                                {STATUS_OPTIONS.map((o) => (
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

                        <Select value={typeFilter} onValueChange={changeType}>
                            <SelectTrigger className={selectTriggerCls}>
                                <SelectValue placeholder="Type" />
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
                    </div>

                    {/* Table */}
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                            <thead>
                                <tr className="bg-slate-100/70 text-left">
                                    {COLUMNS.map((c, i) => (
                                        <th
                                            key={i}
                                            className={`border-b border-slate-200 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500 ${
                                                i === 0 ? "w-10 pl-3" : "px-3"
                                            }`}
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
                                            {COLUMNS.map((_c, j) => (
                                                <td
                                                    key={j}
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
                                                {debouncedSearch
                                                    ? `No incidents match "${debouncedSearch}"`
                                                    : "No room incidents found"}
                                            </p>
                                        </td>
                                    </tr>
                                ) : (
                                    rows.map((r) => {
                                        const isExpanded = expandedIds.includes(
                                            r.id,
                                        );
                                        const isDamaged =
                                            r.report_type === "damaged";
                                        const hasCost =
                                            r.damage_cost !== null &&
                                            r.damage_cost !== undefined;
                                        const photos = r.photos ?? [];
                                        const activeIdx = Math.min(
                                            activePhoto[r.id] ?? 0,
                                            Math.max(photos.length - 1, 0),
                                        );
                                        const guestName = getGuestName(r);
                                        const cleanerName = getCleanerName(r);

                                        return (
                                            <Fragment key={r.id}>
                                                {/* Main row */}
                                                <tr
                                                    onClick={() =>
                                                        toggleExpanded(r.id)
                                                    }
                                                    className={`cursor-pointer border-b border-slate-100 transition-colors hover:bg-emerald-50/40 ${
                                                        isExpanded
                                                            ? "bg-emerald-50/40"
                                                            : ""
                                                    }`}
                                                >
                                                    <td className="w-10 py-3 pl-3 text-slate-400">
                                                        {isExpanded ? (
                                                            <ChevronLeft className="size-4 text-emerald-600" />
                                                        ) : (
                                                            <ChevronRight className="size-4" />
                                                        )}
                                                    </td>
                                                    <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-900">
                                                        {r.room?.room_number ??
                                                            "—"}
                                                    </td>
                                                    <td className="px-3 py-3">
                                                        <span
                                                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${
                                                                typeStyle[
                                                                    r
                                                                        .report_type
                                                                ] ?? ""
                                                            }`}
                                                        >
                                                            {r.report_type}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 py-3">
                                                        <span
                                                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize ${
                                                                statusStyle[
                                                                    r.status
                                                                ] ?? ""
                                                            }`}
                                                        >
                                                            {r.status}
                                                        </span>
                                                    </td>
                                                    <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-800">
                                                        {cleanerName ?? (
                                                            <span className="text-slate-300">
                                                                —
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                                                        {formatDate(
                                                            r.reported_at,
                                                        )}
                                                    </td>
                                                    <td className="whitespace-nowrap px-3 py-3 font-medium text-slate-800">
                                                        {guestName ?? (
                                                            <span className="text-slate-300">
                                                                —
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-3">
                                                        {r.booking
                                                            ?.booking_reference ? (
                                                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                                                                {
                                                                    r.booking
                                                                        .booking_reference
                                                                }
                                                            </span>
                                                        ) : (
                                                            <span className="text-slate-300">
                                                                —
                                                            </span>
                                                        )}
                                                    </td>

                                                    {/* Damage cost + inline edit */}
                                                    <td className="px-3 py-3">
                                                        {!isDamaged ? (
                                                            <span className="text-slate-300">
                                                                —
                                                            </span>
                                                        ) : editingCostId ===
                                                          r.id ? (
                                                            <div
                                                                className="flex items-center gap-1.5"
                                                                onClick={(e) =>
                                                                    e.stopPropagation()
                                                                }
                                                            >
                                                                <input
                                                                    type="number"
                                                                    min="0"
                                                                    step="0.01"
                                                                    autoFocus
                                                                    placeholder="0.00"
                                                                    value={
                                                                        costInput
                                                                    }
                                                                    onChange={(
                                                                        e,
                                                                    ) =>
                                                                        setCostInput(
                                                                            e
                                                                                .target
                                                                                .value,
                                                                        )
                                                                    }
                                                                    onKeyDown={(
                                                                        e,
                                                                    ) => {
                                                                        if (
                                                                            e.key ===
                                                                            "Enter"
                                                                        )
                                                                            saveCost(
                                                                                r.id,
                                                                            );
                                                                        if (
                                                                            e.key ===
                                                                            "Escape"
                                                                        )
                                                                            setEditingCostId(
                                                                                null,
                                                                            );
                                                                    }}
                                                                    className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500/30 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                                                />
                                                                <button
                                                                    onClick={() =>
                                                                        saveCost(
                                                                            r.id,
                                                                        )
                                                                    }
                                                                    disabled={
                                                                        savingCostId ===
                                                                        r.id
                                                                    }
                                                                    className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                                                                >
                                                                    {savingCostId ===
                                                                        r.id && (
                                                                        <Spinner />
                                                                    )}
                                                                    Save
                                                                </button>
                                                                <button
                                                                    onClick={() =>
                                                                        setEditingCostId(
                                                                            null,
                                                                        )
                                                                    }
                                                                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-500 hover:bg-slate-50"
                                                                    aria-label="Cancel"
                                                                >
                                                                    <X className="size-3" />
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <div
                                                                className="flex items-center gap-2"
                                                                onClick={(e) =>
                                                                    e.stopPropagation()
                                                                }
                                                            >
                                                                {hasCost ? (
                                                                    <span className="font-medium tabular-nums text-slate-800">
                                                                        {peso(
                                                                            r.damage_cost,
                                                                        )}
                                                                    </span>
                                                                ) : (
                                                                    <span className="text-slate-400">
                                                                        Not set
                                                                    </span>
                                                                )}
                                                                {!r.settled_at && (
                                                                    <button
                                                                        onClick={() =>
                                                                            startEditCost(
                                                                                r,
                                                                            )
                                                                        }
                                                                        className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:border-emerald-500 hover:text-emerald-600"
                                                                    >
                                                                        {hasCost
                                                                            ? "Edit"
                                                                            : "Set cost"}
                                                                    </button>
                                                                )}
                                                            </div>
                                                        )}
                                                    </td>
                                                </tr>

                                                {/* Dropdown details */}
                                                {isExpanded && (
                                                    <tr className="border-b border-slate-100 bg-slate-50/60">
                                                        <td
                                                            colSpan={
                                                                COLUMNS.length
                                                            }
                                                            className="p-0"
                                                        >
                                                            <div className="grid gap-6 px-6 py-5 sm:grid-cols-[260px_1fr]">
                                                                {/* Left: photos */}
                                                                <div className="space-y-2">
                                                                    {photos.length >
                                                                    0 ? (
                                                                        <>
                                                                            <img
                                                                                src={`${API_BASE}/storage/${photos[activeIdx]}`}
                                                                                alt="Incident"
                                                                                onClick={() =>
                                                                                    setPreview(
                                                                                        {
                                                                                            photos,
                                                                                            index: activeIdx,
                                                                                            title: `Room ${r.room?.room_number ?? "—"} · ${r.report_type}`,
                                                                                        },
                                                                                    )
                                                                                }
                                                                                className="aspect-[4/3] w-full cursor-zoom-in rounded-xl border border-slate-200 bg-slate-100 object-cover transition-all hover:border-emerald-400 hover:ring-2 hover:ring-emerald-200"
                                                                            />
                                                                            {photos.length >
                                                                                1 && (
                                                                                <div className="flex gap-2 overflow-x-auto pb-1">
                                                                                    {photos.map(
                                                                                        (
                                                                                            photo,
                                                                                            index,
                                                                                        ) => (
                                                                                            <img
                                                                                                key={
                                                                                                    index
                                                                                                }
                                                                                                src={`${API_BASE}/storage/${photo}`}
                                                                                                alt={`Photo ${index + 1}`}
                                                                                                onClick={() =>
                                                                                                    setActivePhoto(
                                                                                                        (
                                                                                                            prev,
                                                                                                        ) => ({
                                                                                                            ...prev,
                                                                                                            [r.id]: index,
                                                                                                        }),
                                                                                                    )
                                                                                                }
                                                                                                className={`size-12 shrink-0 cursor-pointer rounded-lg border-2 object-cover transition-all ${
                                                                                                    index ===
                                                                                                    activeIdx
                                                                                                        ? "border-emerald-500 opacity-100"
                                                                                                        : "border-transparent opacity-60 hover:opacity-100"
                                                                                                }`}
                                                                                            />
                                                                                        ),
                                                                                    )}
                                                                                </div>
                                                                            )}
                                                                            <p className="text-[11px] text-slate-500">
                                                                                {activeIdx +
                                                                                    1}{" "}
                                                                                /{" "}
                                                                                {
                                                                                    photos.length
                                                                                }{" "}
                                                                                {photos.length ===
                                                                                1
                                                                                    ? "photo"
                                                                                    : "photos"}
                                                                            </p>
                                                                        </>
                                                                    ) : (
                                                                        <div className="flex aspect-[4/3] items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white text-xs text-slate-400">
                                                                            No
                                                                            photos
                                                                        </div>
                                                                    )}
                                                                </div>

                                                                {/* Right: details */}
                                                                <div className="flex min-w-0 flex-col gap-4">
                                                                    {/* Note */}
                                                                    <div>
                                                                        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                                                            Note
                                                                        </p>
                                                                        <div className="w-fit max-w-full break-words rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
                                                                            {r.note ? (
                                                                                <span className="italic">
                                                                                    "
                                                                                    {
                                                                                        r.note
                                                                                    }

                                                                                    "
                                                                                </span>
                                                                            ) : (
                                                                                <span className="text-slate-400">
                                                                                    No
                                                                                    note
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    </div>

                                                                    {/* Payment (full width) */}
                                                                    {isDamaged && (
                                                                        <PaymentCard
                                                                            r={
                                                                                r
                                                                            }
                                                                            settling={
                                                                                settlingId ===
                                                                                r.id
                                                                            }
                                                                            onSettle={
                                                                                markSettled
                                                                            }
                                                                        />
                                                                    )}

                                                                    {/* Actions */}
                                                                    <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4">
                                                                        {isDamaged &&
                                                                            !r.settled_at &&
                                                                            r.booking_id &&
                                                                            hasCost &&
                                                                            Number(
                                                                                r.damage_cost,
                                                                            ) >
                                                                                0 && (
                                                                                <button
                                                                                    onClick={() =>
                                                                                        startQr(
                                                                                            r,
                                                                                        )
                                                                                    }
                                                                                    disabled={
                                                                                        qrLoadingId ===
                                                                                        r.id
                                                                                    }
                                                                                    className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-white px-4 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                                                                                >
                                                                                    {qrLoadingId ===
                                                                                        r.id && (
                                                                                        <Spinner />
                                                                                    )}
                                                                                    Pay
                                                                                    via
                                                                                    QR
                                                                                    Ph
                                                                                </button>
                                                                            )}

                                                                        {r.status !==
                                                                        "resolved" ? (
                                                                            <button
                                                                                onClick={() =>
                                                                                    markResolved(
                                                                                        r.id,
                                                                                    )
                                                                                }
                                                                                disabled={
                                                                                    repairingId ===
                                                                                    r.id
                                                                                }
                                                                                className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                                                                            >
                                                                                {repairingId ===
                                                                                    r.id && (
                                                                                    <Spinner />
                                                                                )}
                                                                                Mark
                                                                                Resolved
                                                                            </button>
                                                                        ) : (
                                                                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                                                                <CheckCircle2 className="size-4" />{" "}
                                                                                Resolved
                                                                            </span>
                                                                        )}

                                                                        {r.report_type !==
                                                                            "lost" &&
                                                                            r
                                                                                .booking
                                                                                ?.user
                                                                                ?.email && (
                                                                                <button
                                                                                    onClick={() =>
                                                                                        openNotify(
                                                                                            r,
                                                                                        )
                                                                                    }
                                                                                    className="rounded-lg border border-blue-300 bg-white px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-600 hover:text-white"
                                                                                >
                                                                                    {r.guest_notified
                                                                                        ? "✉ Resend Notice"
                                                                                        : "✉ Notify Guest"}
                                                                                </button>
                                                                            )}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                )}
                                            </Fragment>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination */}
                    {meta.total > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/40 px-5 py-3">
                            {/* Left: record + page info */}
                            <p className="text-xs text-slate-500">
                                Showing{" "}
                                <span className="font-semibold text-slate-700">
                                    {from}–{to}
                                </span>{" "}
                                of{" "}
                                <span className="font-semibold text-slate-700">
                                    {meta.total}
                                </span>{" "}
                                record{meta.total !== 1 ? "s" : ""}
                                <span className="mx-2 text-slate-300">·</span>
                                Page{" "}
                                <span className="font-semibold text-slate-700">
                                    {meta.current_page}
                                </span>{" "}
                                of{" "}
                                <span className="font-semibold text-slate-700">
                                    {meta.last_page}
                                </span>
                            </p>

                            {/* Right: per page  +  Prev  1  Next */}
                            <div className="flex flex-wrap items-center gap-3">
                                <Select
                                    value={String(pageSize)}
                                    onValueChange={changePageSize}
                                >
                                    <SelectTrigger className={selectTriggerCls}>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className={selectContentCls}>
                                        {[10, 20, 50, 100].map((n) => (
                                            <SelectItem
                                                key={n}
                                                value={String(n)}
                                                className={selectItemCls}
                                            >
                                                {n} per page
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>

                                <div className="flex items-center gap-1.5">
                                    <button
                                        disabled={meta.current_page === 1}
                                        onClick={() => changePage(page - 1)}
                                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                                    >
                                        ← Prev
                                    </button>
                                    <span className="flex size-8 items-center justify-center rounded-lg border border-emerald-500 bg-emerald-50 text-xs font-semibold tabular-nums text-emerald-700">
                                        {meta.current_page}
                                    </span>
                                    <button
                                        disabled={
                                            meta.current_page === meta.last_page
                                        }
                                        onClick={() => changePage(page + 1)}
                                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                                    >
                                        Next →
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* NOTIFY GUEST MODAL */}
            <Dialog
                open={!!notifyTarget}
                onOpenChange={(o) => !o && closeNotify()}
            >
                <DialogContent
                    className={`max-h-[90vh] w-[95vw] !max-w-lg overflow-y-auto border border-gray-200 bg-white p-6 shadow-lg outline-none ring-0 ${dialogAnim}`}
                    onOpenAutoFocus={(e) => e.preventDefault()}
                >
                    {notifyTarget && (
                        <>
                            <DialogHeader className="mb-2">
                                <DialogTitle className="text-xl">
                                    {notifyTarget.guest_notified
                                        ? "Resend"
                                        : "Send"}{" "}
                                    {notifyTarget.report_type === "damaged"
                                        ? "Damage Notice"
                                        : "Found Item Notice"}
                                </DialogTitle>
                                <DialogDescription className="text-sm">
                                    An email will be sent to the guest.
                                </DialogDescription>
                            </DialogHeader>

                            {notifyTarget.guest_notified && (
                                <div className="mb-3 rounded-lg border border-yellow-200 bg-yellow-50 px-3 py-2 text-xs text-yellow-700">
                                    This guest was already notified. Sending
                                    again will email them a second time.
                                </div>
                            )}

                            <div className="mb-4 overflow-hidden rounded-lg border border-slate-200">
                                <dl className="divide-y divide-slate-100 text-sm">
                                    {[
                                        [
                                            "To",
                                            `${notifyTarget.booking?.user?.first_name ?? ""} ${notifyTarget.booking?.user?.last_name ?? ""} (${notifyTarget.booking?.user?.email ?? "—"})`,
                                        ],
                                        [
                                            "Room",
                                            notifyTarget.room?.room_number ??
                                                "—",
                                        ],
                                        [
                                            "Booking",
                                            notifyTarget.booking
                                                ?.booking_reference ?? "—",
                                        ],
                                        ["Details", notifyTarget.note ?? "—"],
                                    ].map(([label, val]) => (
                                        <div
                                            key={label}
                                            className="flex justify-between gap-4 px-4 py-2.5"
                                        >
                                            <dt className="shrink-0 text-slate-500">
                                                {label}
                                            </dt>
                                            <dd className="text-right font-medium text-slate-800">
                                                {val}
                                            </dd>
                                        </div>
                                    ))}
                                </dl>
                            </div>

                            {notifyTarget.report_type === "damaged" && (
                                <div className="mb-4">
                                    <label className="text-sm font-semibold text-slate-700">
                                        Damage fee (₱)
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={notifyCost}
                                        onChange={(e) =>
                                            setNotifyCost(e.target.value)
                                        }
                                        placeholder="0.00"
                                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500/30 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                    />
                                </div>
                            )}

                            <div className="mb-4">
                                <label className="text-sm font-semibold text-slate-700">
                                    Message to guest{" "}
                                    <span className="font-normal text-slate-400">
                                        (optional)
                                    </span>
                                </label>
                                <textarea
                                    value={notifyMessage}
                                    onChange={(e) =>
                                        setNotifyMessage(e.target.value)
                                    }
                                    maxLength={1000}
                                    rows={3}
                                    placeholder="e.g. Please settle at the front desk before your next booking."
                                    className="mt-1 w-full resize-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500/30"
                                />
                            </div>

                            {notifyError && (
                                <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                                    {notifyError}
                                </div>
                            )}

                            <div className="flex justify-end gap-2">
                                <button
                                    onClick={closeNotify}
                                    disabled={sendingNotify}
                                    className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={sendNotify}
                                    disabled={sendingNotify}
                                    className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    {sendingNotify && <Spinner />}
                                    Send Email
                                </button>
                            </div>
                        </>
                    )}
                </DialogContent>
            </Dialog>

            {/* QR PAYMENT */}
            <Dialog open={!!qr} onOpenChange={(o) => !o && setQr(null)}>
                <DialogContent
                    className={`w-[95vw] !max-w-sm border border-slate-200 bg-white p-6 text-center shadow-lg outline-none ring-0 ${dialogAnim}`}
                    onOpenAutoFocus={(e) => e.preventDefault()}
                >
                    {qr && (
                        <>
                            <DialogHeader>
                                <DialogTitle>Pay damage fee</DialogTitle>
                                <DialogDescription>
                                    Room {qr.room}
                                </DialogDescription>
                            </DialogHeader>
                            <p className="text-2xl font-bold tabular-nums text-slate-900">
                                {peso(qr.amount)}
                            </p>
                            {qr.imageUrl ? (
                                <img
                                    src={qr.imageUrl}
                                    alt="QR Ph"
                                    className="mx-auto size-60 rounded-xl border border-slate-200 p-2"
                                />
                            ) : (
                                <p className="text-sm text-red-600">
                                    No QR returned.
                                </p>
                            )}
                            <p className="flex items-center justify-center gap-2 text-xs text-slate-500">
                                <Spinner /> Waiting for payment…
                            </p>

                            {qr.testUrl && (
                                <a
                                    href={qr.testUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="mx-auto mt-2 inline-block rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-100"
                                >
                                    Test mode: simulate payment ↗
                                </a>
                            )}
                        </>
                    )}
                </DialogContent>
            </Dialog>

            {/* PHOTO VIEWER */}
            <Dialog
                open={!!preview}
                onOpenChange={(o) => !o && setPreview(null)}
            >
                <DialogContent
                    className={`max-h-[92vh] w-[95vw] !max-w-4xl gap-3 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-xl outline-none ring-0 ${dialogAnim}`}
                    onOpenAutoFocus={(e) => e.preventDefault()}
                >
                    {preview && (
                        <>
                            <DialogHeader className="pr-8">
                                <DialogTitle className="text-base capitalize">
                                    {preview.title}
                                </DialogTitle>
                                <DialogDescription className="text-xs">
                                    Photo {preview.index + 1} of{" "}
                                    {preview.photos.length}
                                </DialogDescription>
                            </DialogHeader>

                            <div className="relative flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-2">
                                <img
                                    src={`${API_BASE}/storage/${preview.photos[preview.index]}`}
                                    alt={`Photo ${preview.index + 1}`}
                                    className="max-h-[60vh] w-auto max-w-full rounded-lg object-contain"
                                />

                                {preview.photos.length > 1 && (
                                    <>
                                        <button
                                            onClick={() => stepPreview(-1)}
                                            aria-label="Previous photo"
                                            className="absolute left-3 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-700 shadow hover:bg-white"
                                        >
                                            <ChevronLeft className="size-5" />
                                        </button>
                                        <button
                                            onClick={() => stepPreview(1)}
                                            aria-label="Next photo"
                                            className="absolute right-3 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-700 shadow hover:bg-white"
                                        >
                                            <ChevronRight className="size-5" />
                                        </button>
                                    </>
                                )}
                            </div>

                            {preview.photos.length > 1 && (
                                <div className="flex gap-2 overflow-x-auto pb-1">
                                    {preview.photos.map((photo, index) => (
                                        <img
                                            key={index}
                                            src={`${API_BASE}/storage/${photo}`}
                                            alt={`Thumbnail ${index + 1}`}
                                            onClick={() =>
                                                setPreview((p) =>
                                                    p ? { ...p, index } : p,
                                                )
                                            }
                                            className={`size-14 shrink-0 cursor-pointer rounded-lg border-2 object-cover transition-all ${
                                                index === preview.index
                                                    ? "border-emerald-500 opacity-100"
                                                    : "border-transparent opacity-60 hover:opacity-100"
                                            }`}
                                        />
                                    ))}
                                </div>
                            )}
                        </>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}