import { Fragment, useEffect, useState, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import {
    useQuery,
    useQueryClient,
    keepPreviousData,
} from "@tanstack/react-query";
import debounce from "lodash/debounce";
import {
    MoreHorizontal,
    Trash2,
    CheckCircle2,
    Search,
    Home,
    DollarSign,
    Users,
    CalendarDays,
    Check,
    XCircle,
    RefreshCw,
    Copy,
    Filter,
    History,
    AlertTriangle,
    FileText,
    Loader2,
    ChevronLeft,
    ChevronRight,
    BedDouble,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import api from "@/services/api";
import { useLocation, useNavigate } from "react-router-dom";
import ExtendStayModal, {
    ExtendStayTarget,
} from "@/components/AdminComponents/booking/ExtendStayModal";
import CheckInModal, {
    CheckInTarget,
} from "@/components/AdminComponents/booking/Checkinmodal";
import FeePaymentModal, {
    FeePaymentRequest,
    FeeType,
    recordFeePayment,
} from "@/components/AdminComponents/booking/FeePaymentModal";
import FeeReceiptModal, {
    buildFeeReceipt,
    type FeeReceiptData,
} from "@/components/AdminComponents/booking/Feereceiptmodal";
import AddOnsModal, {
    AddOnsTarget,
} from "@/components/AdminComponents/booking/AddOnsModal";
import AddRoomModal, {
    AddRoomTarget,
} from "@/components/AdminComponents/booking/AddRoomModal";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuSub,
    DropdownMenuSubContent,
    DropdownMenuSubTrigger,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
import {
    RadioGroup,
    RadioGroupItem,
} from "@/components/ui/radio-group";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

// Sonner-backed replacement for antd's message API. Keeps the existing
// call-sites readable while using the shadcn toast system.
const message = {
    success: (content: React.ReactNode) => toast.success(content),
    error: (content: React.ReactNode) => toast.error(content),
    warning: (content: React.ReactNode) => toast.warning(content),
    info: (content: React.ReactNode) => toast.info(content),
    loading: (content: React.ReactNode, _duration?: number) => {
        const id = toast.loading(content);
        return () => toast.dismiss(id);
    },
};

// Dapat pareho ng LATE_CHECKOUT_GRACE_MINUTES sa BookedRoomController
const LATE_CHECKOUT_GRACE_MINUTES = 60;

const MINT_GREEN = "#10b981";
const MINT_GREEN_LIGHT = "#d1fae5";
const MINT_GREEN_BG = "#ecfdf5";
const MINT_GREEN_HOVER = "#059669";
const MINT_GREEN_DARK = "#065f46";

// ─── SHARED TABLE STYLES (match CashManagement) ───────────────────────────────
const badgeBase =
    "inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize";
const thCls =
    "px-3 py-3 text-[10px] font-semibold uppercase tracking-wide text-slate-500";
const pageBtnCls =
    "inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

interface AddOn {
    id: number;
    add_on_name: string;
    price: number;
    pivot?: {
        quantity: number;
        subtotal: number;
    };
}

interface Room {
    id: number;
    room_number: string;
    status?: string;
    room_type?: {
        type_name?: string;
        base_price?: number;
        short_stay_price?: number;
        late_checkout_fee?: number;
        early_checkin_fee?: number;
        standard_checkin_time?: string;
        early_checkin_cutoff_time?: string;
        overnight_checkout_time?: string;
        extension_fee?: number;
    };
    pivot?: {
        subtotal: number;
        price_at_time_of_booking: number;
        stay_type?: "short_stay" | "overnight";
        check_in_date?: string;
        check_out_date?: string;
        check_out_time?: string;
    };
}

interface BookingPayment {
    id: number;
    amount: number;
    payment_method: "cash" | "gcash" | "bank" | "qrph";
    payment_status: "pending" | "paid" | "refunded" | "failed";
    gcash_reference?: string;
    bank_reference?: string;
    receipt_number?: string;
    payment_date: string;
    received_by?: number;
    receiver?: {
        id: number;
        first_name: string;
        last_name: string;
        role?: string;
    };
}

interface BookedRoom {
    id: number;
    room: Room;
    expected_checkout_at?: string | null;
    checkout_status?: "ontime" | "overdue" | null;
    overdue_started_at?: string | null;
    status:
        | "pending"
        | "confirmed"
        | "checked_in"
        | "checked_out"
        | "cancelled"
        | "refunded";
    stay_type: "overnight" | "short_stay";
    check_in_date: string;
    check_out_date: string;
    check_in_time?: string | null;
    check_out_time?: string | null;
    subtotal: number;
    price_at_time_of_booking: number;
    is_early_checkin?: boolean;
    early_checkin_fee?: number | string | null;
    is_extended: boolean;
    booking_add_ons?: {
        id: number;
        quantity: number;
        subtotal: number;
        add_on: {
            id: number;
            add_on_name: string;
            price: number;
        };
    }[];
    booking?: {
        id: number;
        booking_reference: string;
        booking_type: "online" | "walk_in";
        booking_status: string;
        stay_type: string;
        check_in_date: string;
        check_out_date: string;
        total_price: number;
        created_at?: string;
        deleted_at?: string | null;
        user?: {
            id: number;
            avatar_url?: string | null;
            first_name?: string;
            last_name?: string;
            email?: string;
            contact_number?: string;
            address?: string;
        };
        walk_in_guest?: {
            id: number;
            first_name: string;
            last_name: string;
            full_name?: string;
            contact_number?: string;
            address?: string;
        };
        payments?: BookingPayment[];
        histories?: {
            id: number;
            old_status: string;
            new_status: string;
            change_note: string;
            override_reason?: string;
            is_override?: boolean;
            changed_at: string;
            changed_by?: number;
            user?: {
                first_name?: string;
                last_name?: string;
            };
        }[];
        created_by?: {
            id: number;
            first_name?: string;
            last_name?: string;
            role?: string;
        };
    };
    booking_reference?: string;
    booking_type?: "online" | "walk_in";
    total_price?: number;
    created_at?: string;
    deleted_at?: string | null;
    user?: {
        id: number;
        avatar_url?: string | null;
        first_name?: string;
        last_name?: string;
        email?: string;
        contact_number?: string;
        address?: string;
    };
    walk_in_guest?: {
        id: number;
        first_name: string;
        last_name: string;
        full_name?: string;
        contact_number?: string;
        address?: string;
    };
    payments?: BookingPayment[];
    histories?: {
        id: number;
        old_status: string;
        new_status: string;
        change_note: string;
        override_reason?: string;
        is_override?: boolean;
        changed_at: string;
        changed_by?: number;
        user?: {
            first_name?: string;
            last_name?: string;
        };
    }[];
    created_by?: {
        id: number;
        first_name?: string;
        last_name?: string;
        role?: string;
    };
}

interface History {
    id: number;
    old_status: string;
    new_status: string;
    change_note: string;
    override_reason?: string;
    is_override?: boolean;
    changed_at: string;
    changed_by?: number;
    user?: {
        first_name?: string;
        last_name?: string;
    };
}

interface User {
    id: number;
    avatar_url?: string | null;
    first_name?: string;
    middle_name?: string;
    last_name?: string;
    email?: string;
    contact_number?: string;
    address?: string;
}

interface WalkInGuest {
    id: number;
    first_name: string;
    middle_name?: string;
    last_name: string;
    full_name?: string;
    contact_number?: string;
    address?: string;
}

interface CreatedByUser {
    id: number;
    first_name?: string;
    last_name?: string;
    role?: string;
}

interface Booking {
    id: number;
    payment_method?: string;
    gcash_reference?: string;
    bank_reference?: string;
    add_ons?: AddOn[];
    booking_reference: string;
    booking_type: "online" | "walk_in";
    booking_status:
        | "pending"
        | "confirmed"
        | "checked_in"
        | "checked_out"
        | "cancelled"
        | "refunded";
    stay_type: "short_stay" | "overnight";
    check_in_date: string;
    check_out_date: string;
    check_in_time?: string;
    check_out_time?: string;
    total_price: number;
    created_at?: string;
    deleted_at?: string | null;
    user?: User;
    walk_in_guest?: WalkInGuest;
    booked_rooms?: BookedRoom[];
    histories?: History[];
    created_by?: CreatedByUser;
    payments?: BookingPayment[];
}

interface BookingRow extends Booking {
    booked_room_id: number;
    room?: Room;
    expected_checkout_at?: string | null;
    checkout_status?: "ontime" | "overdue" | null;
    status: string;
    stay_type: "overnight" | "short_stay";
    subtotal: number;
    is_extended: boolean;
    is_early_checkin?: boolean;
    early_checkin_fee?: number;
    check_in_date: string;
    check_out_date: string;
    booking_add_ons?: {
        id: number;
        quantity: number;
        subtotal: number;
        add_on: {
            id: number;
            add_on_name: string;
            price: number;
        };
    }[];
}

interface ExtendResponse {
    total_price: number;
    booked_room: BookedRoom;
}

interface PaginatedResponse {
    data: BookedRoom[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
}

function GuestAvatar({
    src,
    initials,
    size = 28,
}: {
    src?: string;
    initials: string;
    size?: number;
}) {
    return (
        <Avatar
            className="shrink-0"
            style={{ width: size, height: size }}
        >
            {src ? <AvatarImage src={src} alt="" /> : null}
            <AvatarFallback className="bg-emerald-50 text-[10px] font-semibold text-emerald-600">
                {initials || "G"}
            </AvatarFallback>
        </Avatar>
    );
}

// ─── SMALL UI PIECES (match CashManagement) ─────────────────────────────────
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
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    {label}
                </p>
                <p className="truncate text-lg font-bold tabular-nums text-slate-900">
                    {value}
                </p>
                <p className="text-[11px] text-slate-500">{sub}</p>
            </div>
        </div>
    );
}

export default function Bookings() {
    const location = useLocation();
    const navigate = useNavigate();

    const [currentPage, setCurrentPage] = useState<number>(1);
    const [pageSize, setPageSize] = useState<number>(10);
    const [total, setTotal] = useState<number>(0);
    const [activeTab, setActiveTab] = useState<string>(
        (location.state as any)?.activeTab || "active",
    );
    const [searchInput, setSearchInput] = useState("");
    const [searchText, setSearchText] = useState("");
    const [userRole, setUserRole] = useState<string>("staff");
    const [checkoutModalVisible, setCheckoutModalVisible] = useState(false);
    const [checkoutBookingId, setCheckoutBookingId] = useState<
        number | undefined
    >(undefined);
    const [checkingOut, setCheckingOut] = useState(false);
    const [checkoutRecord, setCheckoutRecord] = useState<BookingRow | null>(
        null,
    );
    const [roomKeyReturned, setRoomKeyReturned] = useState(true);
    const [feePayment, setFeePayment] = useState<FeePaymentRequest | null>(
        null,
    );
    const [receipt, setReceipt] = useState<FeeReceiptData | null>(null);
    const [cashierName, setCashierName] = useState<string>("");
    const [extendModalVisible, setExtendModalVisible] = useState(false);
    const [extendTarget, setExtendTarget] = useState<ExtendStayTarget | null>(
        null,
    );
    const [checkInModalVisible, setCheckInModalVisible] = useState(false);
    const [checkInTarget, setCheckInTarget] = useState<CheckInTarget | null>(
        null,
    );
    const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
    const [addOnsModalVisible, setAddOnsModalVisible] = useState(false);
    const [addOnsTarget, setAddOnsTarget] = useState<AddOnsTarget | null>(null);
    const [addRoomModalVisible, setAddRoomModalVisible] = useState(false);
    const [addRoomTarget, setAddRoomTarget] = useState<AddRoomTarget | null>(
        null,
    );
    const [filterStatus, setFilterStatus] = useState<string>("all");
    const [filterPaymentStatus, setFilterPaymentStatus] =
        useState<string>("all");
    const [filterPopoverOpen, setFilterPopoverOpen] = useState<boolean>(false);
    const [groupMode, setGroupMode] = useState<"room" | "booking">("room");

    // Row-click action dropdown state
    const [rowMenuRecord, setRowMenuRecord] = useState<BookingRow | null>(null);
    const [rowMenuOpen, setRowMenuOpen] = useState<boolean>(false);
    const [rowMenuPos, setRowMenuPos] = useState<{ x: number; y: number }>({
        x: 0,
        y: 0,
    });
    const [rowMenuPlacement, setRowMenuPlacement] = useState<
        "bottomLeft" | "topLeft"
    >("bottomLeft");

    // highlight the currently opened row
    const [activeRowKey, setActiveRowKey] = useState<React.Key | null>(null);

    // which row's 3-dot menu is open (only one at a time)
    const [dotsMenuKey, setDotsMenuKey] = useState<React.Key | null>(null);

    const anchorRef = useRef<HTMLDivElement>(null);

    // Shadcn AlertDialog replacement for antd Modal.confirm / Modal.warning
    type PromptState = {
        kind: "confirm" | "warning";
        title: React.ReactNode;
        content?: React.ReactNode;
        okText?: string;
        cancelText?: string;
        danger?: boolean;
        width?: number;
        onOk?: () => void | Promise<void>;
    };
    const [prompt, setPrompt] = useState<PromptState | null>(null);
    const [promptBusy, setPromptBusy] = useState(false);

    const Modal = {
        confirm: (opts: {
            title: React.ReactNode;
            content?: React.ReactNode;
            okText?: string;
            cancelText?: string;
            okButtonProps?: { danger?: boolean };
            width?: number;
            centered?: boolean;
            icon?: React.ReactNode;
            onOk?: () => void | Promise<void>;
        }) =>
            setPrompt({
                kind: "confirm",
                title: opts.title,
                content: opts.content,
                okText: opts.okText,
                cancelText: opts.cancelText,
                danger: opts.okButtonProps?.danger,
                width: opts.width,
                onOk: opts.onOk,
            }),
        warning: (opts: {
            title: React.ReactNode;
            content?: React.ReactNode;
            okText?: string;
            width?: number;
            centered?: boolean;
        }) =>
            setPrompt({
                kind: "warning",
                title: opts.title,
                content: opts.content,
                okText: opts.okText,
                width: opts.width,
            }),
    };

    const getRowKey = (record: BookingRow): React.Key =>
        groupMode === "booking"
            ? record.booking_reference || record.booked_room_id
            : record.booked_room_id;

    const closeAllMenus = () => {
        setRowMenuOpen(false);
        setRowMenuRecord(null);
        setDotsMenuKey(null);
        setActiveRowKey(null);
    };

    const bookingId = location.state?.bookingId;

    useEffect(() => {
        const state = location.state as any;
        if (state?.activeTab) {
            setActiveTab(state.activeTab);
            navigate(location.pathname, { replace: true, state: {} });
        }
    }, [location.state]);

    useEffect(() => {
        setCurrentPage(1);
        setSearchText("");
        setFilterStatus("all");
        setFilterPaymentStatus("all");
        closeAllMenus();
    }, [activeTab]);

    useEffect(() => {
        const getUserRole = async () => {
            try {
                const response = await api.get("/user");
                setUserRole(response.data.role);
                setCashierName(
                    `${response.data.first_name ?? ""} ${response.data.last_name ?? ""}`.trim(),
                );
            } catch (error) {
                console.error("Failed to get user role:", error);
            }
        };
        getUserRole();
    }, []);

    const queryClient = useQueryClient();
    const [busy, setBusy] = useState(false);
    const runBusy = async <T,>(fn: () => Promise<T>): Promise<T> => {
        setBusy(true);
        try {
            return await fn();
        } finally {
            setBusy(false);
        }
    };

    // While busy: body gets "app-busy" (CSS shows the bar spinner and locks
    // modal close), and Escape is blocked so the modal can't be dismissed.
    useEffect(() => {
        document.body.classList.toggle("app-busy", busy);

        const blockEsc = (e: KeyboardEvent) => {
            if (busy && e.key === "Escape") {
                e.stopPropagation();
                e.preventDefault();
            }
        };
        document.addEventListener("keydown", blockEsc, true);

        return () => {
            document.body.classList.remove("app-busy");
            document.removeEventListener("keydown", blockEsc, true);
        };
    }, [busy]);
    const getFilterOptions = () => {
        if (activeTab === "active") {
            return {
                type: "status" as const,
                options: [
                    { value: "all", label: "All Status" },
                    { value: "pending", label: "Pending" },
                    { value: "confirmed", label: "Confirmed" },
                    { value: "checked_in", label: "Checked In" },
                    { value: "cancelled", label: "Cancelled" },
                ],
            };
        } else if (activeTab === "history") {
            return {
                type: "both" as const,
                statusOptions: [
                    { value: "all", label: "All Booking Status" },
                    { value: "checked_out", label: "Checked Out" },
                    { value: "cancelled", label: "Cancelled" },
                    { value: "refunded", label: "Refunded" },
                ],
                paymentOptions: [
                    { value: "all", label: "All Payment Status" },
                    { value: "paid", label: "Paid" },
                    { value: "pending", label: "Pending Payment" },
                    { value: "refunded", label: "Refunded Payment" },
                    { value: "failed", label: "Failed" },
                ],
            };
        } else {
            return {
                type: "status" as const,
                options: [
                    { value: "all", label: "All" },
                    { value: "archived", label: "Archived" },
                ],
            };
        }
    };

    const bookingQuery = useQuery({
        queryKey: [
            "booked-rooms",
            activeTab,
            currentPage,
            pageSize,
            searchText,
            filterStatus,
            filterPaymentStatus,
        ],
        queryFn: async () => {
            let endpoint = "/booked-rooms";
            if (activeTab === "history") endpoint = "/booked-rooms/history";
            if (activeTab === "trash") endpoint = "/booked-rooms/trash";

            const params = new URLSearchParams({
                page: currentPage.toString(),
                per_page: pageSize.toString(),
            });

            if (searchText.trim()) params.append("search", searchText.trim());
            if (filterStatus !== "all") params.append("status", filterStatus);
            if (activeTab === "history" && filterPaymentStatus !== "all")
                params.append("payment_status", filterPaymentStatus);

            const { data } = await api.get<PaginatedResponse>(
                `${endpoint}?${params.toString()}`,
            );

            setTotal(data.total || 0);
            return data.data || [];
        },
        staleTime: 0,
        gcTime: 300000,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        placeholderData: keepPreviousData,
    });

    const bookings = bookingQuery.data ?? [];

    useEffect(() => {
        bookingQuery.refetch();
    }, [activeTab, filterStatus, filterPaymentStatus]);

    const filteredData = bookings;
    const paginatedData = filteredData;

    useEffect(() => {
        setCurrentPage(1);
    }, [searchText, activeTab, filterStatus, filterPaymentStatus]);

    const tableData: BookingRow[] = paginatedData.map((bookedRoom) => {
        const bookingData = bookedRoom.booking;

        if (!bookingData) {
            return {
                id: bookedRoom.id,
                booked_room_id: bookedRoom.id,
                room: bookedRoom.room,
                status: bookedRoom.status,
                stay_type: bookedRoom.stay_type,
                subtotal: Number(bookedRoom.subtotal ?? 0),
                is_extended: bookedRoom.is_extended,
                check_in_date: bookedRoom.check_in_date,
                check_out_date: bookedRoom.check_out_date,
                check_in_time: bookedRoom.check_in_time ?? undefined,
                check_out_time: bookedRoom.check_out_time ?? undefined,
                expected_checkout_at: bookedRoom.expected_checkout_at,
                checkout_status: bookedRoom.checkout_status,
                booking_reference: `BR-${bookedRoom.id}`,
                booking_type: "walk_in" as const,
                booking_status: bookedRoom.status as Booking["booking_status"],
                total_price: Number(bookedRoom.subtotal ?? 0),
                payments: [],
                histories: [],
                created_at: undefined,
                deleted_at: null,
            } as BookingRow;
        }

        return {
            id: bookingData.id || bookedRoom.id,
            booking_reference: bookingData.booking_reference,
            booking_type: bookingData.booking_type,
            booking_status: bookingData.booking_status,
            stay_type: bookedRoom.stay_type,
            check_in_date: bookedRoom.check_in_date,
            check_out_date: bookedRoom.check_out_date,
            check_in_time: bookedRoom.check_in_time ?? undefined,
            check_out_time: bookedRoom.check_out_time ?? undefined,
            total_price: bookingData.total_price || bookedRoom.subtotal,
            created_at: bookingData.created_at,
            deleted_at: bookingData.deleted_at,
            user: bookingData.user,
            walk_in_guest: bookingData.walk_in_guest,
            payments: bookingData.payments || [],
            histories: bookingData.histories || [],
            created_by: bookingData.created_by,
            booked_room_id: bookedRoom.id,
            room: bookedRoom.room,
            status: bookedRoom.status,
            subtotal: Number(bookedRoom.subtotal),
            is_extended: bookedRoom.is_extended,
            booking_add_ons: bookedRoom.booking_add_ons || [],
            is_early_checkin: bookedRoom.is_early_checkin,
            early_checkin_fee: Number(bookedRoom.early_checkin_fee ?? 0),
            expected_checkout_at: bookedRoom.expected_checkout_at,
            checkout_status: bookedRoom.checkout_status,
        } as BookingRow;
    });

    const groupedTableData = useMemo(() => {
        if (groupMode === "room") return tableData;

        const groups = new Map<string, BookingRow[]>();
        tableData.forEach((row) => {
            const key = row.booking_reference || `single-${row.id}`;
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key)!.push(row);
        });

        return Array.from(groups.values())
            .filter((rows) => rows.length > 0)
            .map((rows) => {
                const first = rows[0]!;
                const combinedSubtotal = rows.reduce(
                    (sum, r) => sum + Number(r.subtotal ?? 0),
                    0,
                );

                return {
                    ...first,
                    room: {
                        ...first.room,
                        room_number:
                            rows.length > 1
                                ? `${rows.length} rooms`
                                : first.room?.room_number,
                    } as Room,
                    subtotal: combinedSubtotal,
                    booking_add_ons: rows.flatMap(
                        (r) => r.booking_add_ons ?? [],
                    ),
                    _groupedRooms: rows,
                } as BookingRow & { _groupedRooms: BookingRow[] };
            });
    }, [tableData, groupMode]);

    const stats = useMemo(() => {
        const activeBookings = bookings.filter(
            (b) =>
                b.status === "checked_in" ||
                b.status === "confirmed" ||
                b.status === "pending",
        );
        const checkedIn = bookings.filter((b) => b.status === "checked_in");
        const upcoming = bookings.filter((b) => {
            if (b.status !== "confirmed") return false;
            const checkIn = new Date(b.check_in_date);
            const today = new Date();
            return checkIn >= today;
        });
        const totalRevenue = bookings
            .filter(
                (b) =>
                    b.status === "confirmed" ||
                    b.status === "checked_in" ||
                    b.status === "checked_out",
            )
            .reduce((sum, b) => {
                const addOnTotal = (b.booking_add_ons ?? []).reduce(
                    (s, addon) => s + Number(addon.subtotal ?? 0),
                    0,
                );
                return sum + Number(b.subtotal || 0) + addOnTotal;
            }, 0);

        return {
            totalActive: activeBookings.length,
            checkedIn: checkedIn.length,
            upcoming: upcoming.length,
            totalRevenue: totalRevenue,
        };
    }, [bookings]);

    const hasOpenedFromNavigation = useRef(false);

    useEffect(() => {
        if (hasOpenedFromNavigation.current) return;
        if (!bookingId) return;

        hasOpenedFromNavigation.current = true;
        navigate(`/booking-details/${bookingId}`, { replace: true });
    }, [bookingId]);

    const totalRows = total;

    const debouncedSearch = useMemo(
        () =>
            debounce((value: string) => {
                setSearchText(value);
            }, 500),
        [],
    );

    useEffect(() => {
        return () => {
            debouncedSearch.cancel();
        };
    }, [debouncedSearch]);

    const handleActionWithOverride = (
        action: (reason?: string) => Promise<void>,
        actionName: string,
        bookingId?: number,
        requiresReason: boolean = true,
    ) => {
        if (userRole === "staff") {
            runBusy(() => action());
            return;
        }

        let reason = "";

        const modalContent = (
            <div>
                <p className="text-sm text-muted-foreground">
                    You are about to perform an override action:{" "}
                    <strong className="text-foreground">{actionName}</strong>
                </p>
                {requiresReason && (
                    <div className="mt-3.5">
                        <p className="text-sm text-muted-foreground">
                            Reason for override (optional):
                        </p>
                        <Textarea
                            rows={3}
                            placeholder="Enter reason for this override action..."
                            onChange={(e) => (reason = e.target.value)}
                            className="mt-1.5 text-sm"
                        />
                    </div>
                )}
            </div>
        );

        Modal.confirm({
            title: `Admin Override: ${actionName}`,
            content: modalContent,
            okText: "Proceed",
            cancelText: "Cancel",
            okButtonProps: { danger: true },
            centered: true,
            width: 480,
            onOk: async () => {
                if (reason) {
                    try {
                        await api
                            .post(`/bookings/${bookingId}/log-override`, {
                                action: actionName,
                                reason: reason,
                                timestamp: new Date().toISOString(),
                                user_role: userRole,
                            })
                            .catch(() => {});
                    } catch (error) {
                        console.error("Failed to log override:", error);
                    }
                }

                await runBusy(() => action(reason));
            },
        });
    };

    const handleUpdateStatus = async (
        id: number,
        status: string,
        actionName: string,
    ) => {
        const action = async (reason?: string) => {
            try {
                const response = await api.put(`/booked-rooms/${id}`, {
                    status: status,
                    override_reason: reason,
                });

                queryClient.setQueryData(
                    [
                        "booked-rooms",
                        activeTab,
                        currentPage,
                        pageSize,
                        searchText,
                        filterStatus,
                        filterPaymentStatus,
                    ],
                    (old: BookedRoom[] | undefined) => {
                        if (!old) return old;
                        return old.map((bookedRoom) =>
                            bookedRoom.id === id
                                ? {
                                      ...bookedRoom,
                                      status: status as BookedRoom["status"],
                                      ...(status === "checked_in"
                                          ? {
                                                check_in_time:
                                                    new Date().toISOString(),
                                            }
                                          : {}),
                                      ...(status === "checked_out"
                                          ? {
                                                check_out_time:
                                                    new Date().toISOString(),
                                            }
                                          : {}),
                                      ...response.data.data,
                                  }
                                : bookedRoom,
                        );
                    },
                );

                message.success(`${actionName} successful`);
                queryClient.invalidateQueries({ queryKey: ["booked-rooms"] });
            } catch (err: any) {
                console.error(err);
                message.error(
                    err?.response?.data?.message || `${actionName} failed`,
                );
            }
        };

        if (userRole === "admin") {
            let overrideReason = "";
            Modal.confirm({
                title: `Admin Override: ${actionName}`,
                centered: true,
                width: 480,
                okText: "Proceed",
                cancelText: "Cancel",
                content: (
                    <Textarea
                        rows={3}
                        placeholder="Enter reason..."
                        onChange={(e) => (overrideReason = e.target.value)}
                        className="text-sm"
                    />
                ),
                onOk: () => runBusy(() => action(overrideReason)),
            });
        } else {
            await runBusy(() => action());
        }
    };

    const closeFeePayment = () => {
        setFeePayment(null);
        setCheckInTarget(null);
        setExtendTarget(null);
        setCheckoutRecord(null);
        setCheckoutBookingId(undefined);
        setRoomKeyReturned(true);
    };

    const openFeePayment = (opts: {
        feeType: FeeType;
        amount: number;
        bookingId: number;
        guestName?: string;
        roomNumber?: string;
        roomType?: string;
        stayType?: "overnight" | "short_stay";
        bookingReference?: string;
        checkInDate?: string;
        checkOutDate?: string;
        note?: string;
        okText: string;
        showReason?: boolean;
        addOnId?: number;
        addOnQty?: number;
        action: (reason?: string) => Promise<void>;
    }) => {
        let paid = false;
        let paymentRes: any = null;
        const { action, ...rest } = opts;

        const request: FeePaymentRequest = {
            ...rest,
            onSubmit: async (p) => {
                if (!paid) {
                    try {
                        paymentRes = await recordFeePayment(
                            opts.bookingId,
                            opts.amount,
                            p,
                        );
                        paid = true;
                    } catch (err: any) {
                        message.error(
                            err?.response?.data?.message || "Payment failed",
                        );
                        return;
                    }
                }

                try {
                    await action(p.reason);

                    setReceipt(
                        buildFeeReceipt(
                            request,
                            p,
                            paymentRes?.data,
                            cashierName,
                        ),
                    );
                    closeFeePayment();
                } catch {
                    message.warning(
                        "Payment was recorded. Confirm again to retry. You won't be charged twice.",
                    );
                }
            },
        };

        setFeePayment(request);
    };

    const handleCheckoutAction = (record: BookingRow) => {
        setCheckoutBookingId(record.id);
        setCheckoutRecord(record);
        setRoomKeyReturned(true);
        setCheckoutModalVisible(true);
    };

    const isCheckoutOverdue = (record: BookingRow | null): boolean => {
        if (!record) return false;
        if (record.checkout_status === "overdue") return true;
        if (record.expected_checkout_at) {
            return new Date() > new Date(record.expected_checkout_at);
        }
        return false;
    };

    // Buong oras lang na lampas sa expected checkout ang binibilang
    const getLateHours = (record: BookingRow | null): number => {
        if (!record?.expected_checkout_at) return 0;

        const minutesLate = Math.floor(
            (Date.now() - new Date(record.expected_checkout_at).getTime()) /
                60000,
        );
        if (minutesLate < LATE_CHECKOUT_GRACE_MINUTES) return 0;

        return Math.max(1, Math.floor(minutesLate / 60));
    };

    // Per hour: rate × bilang ng oras
    const getLateCheckoutFee = (record: BookingRow | null): number => {
        const hours = getLateHours(record);
        if (hours <= 0) return 0;

        const rate = Number(record?.room?.room_type?.late_checkout_fee ?? 0);
        return rate * hours;
    };

    const confirmCheckout = async () => {
        if (!checkoutRecord) {
            message.error("No booking selected.");
            return;
        }

        if (!roomKeyReturned) {
            message.warning("Please confirm that the room key was returned.");
            return;
        }

        const lateFee = isCheckoutOverdue(checkoutRecord)
            ? getLateCheckoutFee(checkoutRecord)
            : 0;

        if (lateFee > 0) {
            const record = checkoutRecord;
            setCheckoutModalVisible(false);

            openFeePayment({
                feeType: "late_checkout",
                amount: lateFee,
                bookingId: record.id,
                guestName: getGuestName(record),
                roomNumber: record.room?.room_number,
                roomType: record.room?.room_type?.type_name,
                stayType: record.stay_type,
                bookingReference: record.booking_reference,
                checkInDate: record.check_in_date,
                checkOutDate: record.check_out_date,
                okText: "Confirm Payment & Check Out",
                showReason: userRole === "admin",
                action: async (reason) => {
                    try {
                        await api.put(
                            `/booked-rooms/${record.booked_room_id}`,
                            {
                                status: "checked_out",
                                key_returned: roomKeyReturned,
                                override_reason: reason,
                            },
                        );
                        message.success("Check Out successful");
                        await queryClient.invalidateQueries({
                            queryKey: ["booked-rooms"],
                        });
                    } catch (error: any) {
                        message.error(
                            error?.response?.data?.message ||
                                "Check Out failed. Please try again.",
                        );
                        throw error;
                    }
                },
            });
            return;
        }

        const action = async (reason?: string) => {
            setCheckingOut(true);
            try {
                const bookedRoomId = checkoutRecord.booked_room_id;

                await api.put(`/booked-rooms/${bookedRoomId}`, {
                    status: "checked_out",
                    key_returned: roomKeyReturned,
                    override_reason: reason,
                });

                message.success("Check Out successful");

                await queryClient.invalidateQueries({
                    queryKey: ["booked-rooms"],
                });

                setCheckoutModalVisible(false);
                setCheckoutBookingId(undefined);
                setCheckoutRecord(null);
                setRoomKeyReturned(true);
            } catch (error: any) {
                console.error("Checkout failed:", error);

                message.error(
                    error?.response?.data?.message ||
                        "Check Out failed. Please try again.",
                );
            } finally {
                setCheckingOut(false);
            }
        };

        await handleActionWithOverride(
            action,
            "Check Out",
            checkoutRecord.id,
            true,
        );
    };

    const handleAddOns = (record: BookingRow) => {
        setAddOnsTarget({
            bookingId: record.id,
            bookedRoomId: record.booked_room_id,
            roomNumber: record.room?.room_number,
            guestName: getGuestName(record),
        });
        setAddOnsModalVisible(true);
    };

    const addOnsRow = addOnsTarget
        ? tableData.find((r) => r.booked_room_id === addOnsTarget.bookedRoomId)
        : undefined;

    const handleAddOnCharge = (req: {
        amount: number;
        note: string;
        addOnId?: number;
        quantity?: number;
        run: () => Promise<void>;
    }) => {
        if (!addOnsTarget) return;

        openFeePayment({
            feeType: "addon",
            amount: req.amount,
            bookingId: addOnsTarget.bookingId,
            guestName: addOnsTarget.guestName,
            roomNumber: addOnsTarget.roomNumber,
            roomType: addOnsRow?.room?.room_type?.type_name,
            stayType: addOnsRow?.stay_type,
            bookingReference: addOnsRow?.booking_reference,
            checkInDate: addOnsRow?.check_in_date,
            checkOutDate: addOnsRow?.check_out_date,
            note: req.note,
            okText: "Confirm Payment & Add",
            showReason: false,
            addOnId: req.addOnId,
            addOnQty: req.quantity,
            action: req.run,
        });
    };

    const handleAddRoom = (record: BookingRow) => {
        const existingRoomIds = tableData
            .filter((r) => r.id === record.id)
            .map((r) => r.room?.id)
            .filter((id): id is number => typeof id === "number");

        setAddRoomTarget({
            bookingId: record.id,
            guestName: getGuestName(record),
            bookingReference: record.booking_reference,
            existingRoomIds,
        });
        setAddRoomModalVisible(true);
    };

    const handleAddRoomCharge = (req: {
        amount: number;
        note: string;
        roomNumber?: string;
        run: () => Promise<void>;
    }) => {
        if (!addRoomTarget) return;

        openFeePayment({
            feeType: "room",
            amount: req.amount,
            bookingId: addRoomTarget.bookingId,
            guestName: addRoomTarget.guestName,
            roomNumber: req.roomNumber,
            bookingReference: addRoomTarget.bookingReference,
            note: req.note,
            okText: "Confirm Payment & Add Room",
            showReason: false,
            action: req.run,
        });
    };

    const handleExtend = (booking: BookingRow) => {
        setExtendTarget({
            bookingId: booking.id,
            bookedRoomId: booking.booked_room_id,
            roomNumber: booking.room?.room_number,
            guestName: getGuestName(booking),
            expectedCheckoutAt: (booking as any).expected_checkout_at ?? null,
            extensionFee: Number(booking.room?.room_type?.extension_fee ?? 0),
        });
        setExtendModalVisible(true);
    };

    const confirmExtend = async (payload: {
        hours: number;
        reason?: string;
        fee?: number;
    }) => {
        if (!extendTarget) return;

        const target = extendTarget;
        const fee = payload.fee ?? 0;

        if (fee > 0) {
            const row = tableData.find(
                (r) => r.booked_room_id === target.bookedRoomId,
            );
            setExtendModalVisible(false);
            openFeePayment({
                feeType: "extension",
                amount: fee,
                bookingId: target.bookingId,
                guestName: target.guestName,
                roomNumber: target.roomNumber,
                roomType: row?.room?.room_type?.type_name,
                stayType: row?.stay_type,
                bookingReference: row?.booking_reference,
                checkInDate: row?.check_in_date,
                checkOutDate: row?.check_out_date,
                note: `${payload.hours} hour${payload.hours > 1 ? "s" : ""}`,
                okText: "Confirm Payment & Extend",
                showReason: userRole === "admin",
                action: (reason) =>
                    submitExtend(payload.hours, reason ?? payload.reason, fee),
            });
            return;
        }

        try {
            await runBusy(() => submitExtend(payload.hours, payload.reason, 0));
        } catch {
            // error already shown
        }
    };

    const submitExtend = async (
        hours: number,
        reason: string | undefined,
        amount: number,
    ) => {
        if (!extendTarget) return;

        try {
            const res = await api.post<ExtendResponse>(
                `/bookings/${extendTarget.bookingId}/extend/${extendTarget.bookedRoomId}`,
                { hours, override_reason: reason, amount },
            );

            queryClient.setQueryData(
                [
                    "booked-rooms",
                    activeTab,
                    currentPage,
                    pageSize,
                    searchText,
                    filterStatus,
                    filterPaymentStatus,
                ],
                (old: BookedRoom[] | undefined) => {
                    if (!old) return old;
                    return old.map((b) =>
                        b.id === extendTarget.bookingId
                            ? { ...b, total_price: res.data.total_price }
                            : b,
                    );
                },
            );

            message.success("Stay extended successfully");
            queryClient.invalidateQueries({ queryKey: ["booked-rooms"] });

            setExtendModalVisible(false);
            setExtendTarget(null);
        } catch (err: any) {
            console.error(err);
            message.error(
                err?.response?.data?.message || "Failed to extend stay",
            );
            throw err;
        }
    };

    const handleCheckInAction = async (record: BookingRow) => {
        const roomStatus = record.room?.status;

        if (roomStatus === "preparing" || roomStatus === "ongoing") {
            Modal.warning({
                title: "Room is not ready",
                centered: true,
                okText: "Got it",
                content: (
                    <div style={{ fontSize: 12 }}>
                        Room <strong>{record.room?.room_number ?? "-"}</strong>{" "}
                        is still{" "}
                        {roomStatus === "ongoing"
                            ? "being cleaned"
                            : "queued for cleaning"}
                        . Please wait until housekeeping finishes before
                        checking in <strong>{getGuestName(record)}</strong>.
                    </div>
                ),
            });
            return;
        }

        const hide = message.loading("Checking room availability...", 0);

        try {
            const { data } = await api.get<PaginatedResponse>(
                "/booked-rooms?status=checked_in&per_page=100",
            );

            const occupant = (data.data ?? []).find(
                (br) =>
                    br.room?.id === record.room?.id &&
                    br.id !== record.booked_room_id,
            );

            if (occupant) {
                const occupantBooking = occupant.booking;

                const occupantName =
                    occupantBooking?.booking_type === "walk_in"
                        ? occupantBooking?.walk_in_guest?.full_name
                        : `${occupantBooking?.user?.first_name ?? ""} ${
                              occupantBooking?.user?.last_name ?? ""
                          }`.trim();

                hide();

                Modal.warning({
                    title: "Room is still occupied",
                    centered: true,
                    okText: "Got it",
                    content: (
                        <div style={{ fontSize: 12 }}>
                            <p style={{ marginBottom: 10 }}>
                                Room{" "}
                                <strong>
                                    {record.room?.room_number ?? "-"}
                                </strong>{" "}
                                still has a guest checked in. Please check out
                                the current guest first before checking in{" "}
                                <strong>{getGuestName(record)}</strong>.
                            </p>
                            <div
                                style={{
                                    background: "#fffbeb",
                                    border: "1px solid #fde68a",
                                    borderRadius: 8,
                                    padding: "10px 12px",
                                    color: "#92400e",
                                }}
                            >
                                <div>
                                    <strong>Current guest:</strong>{" "}
                                    {occupantName || "Guest"}
                                </div>
                                <div>
                                    <strong>Booking:</strong>{" "}
                                    {occupantBooking?.booking_reference ?? "-"}
                                </div>
                                {occupant.expected_checkout_at && (
                                    <div>
                                        <strong>Expected checkout:</strong>{" "}
                                        {formatDate(
                                            occupant.expected_checkout_at,
                                        )}{" "}
                                        {formatTime(
                                            occupant.expected_checkout_at,
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    ),
                });
                return;
            }
        } catch (error) {
            console.error("Occupancy check failed:", error);
        }

        hide();

        setCheckInTarget({
            bookingId: record.id,
            bookedRoomId: record.booked_room_id,
            roomNumber: record.room?.room_number,
            guestName: getGuestName(record),
            scheduledCheckInDate: record.check_in_date,
            stayType: record.stay_type,
            basePrice: Number(record.room?.room_type?.base_price ?? 0),
            earlyCheckInFee: Number(
                record.room?.room_type?.early_checkin_fee ?? 0,
            ),
            earlyCheckInCutoffTime:
                record.room?.room_type?.early_checkin_cutoff_time ?? "09:00",
            standardCheckInTime:
                record.room?.room_type?.standard_checkin_time ?? "14:00",
        });
        setCheckInModalVisible(true);
    };

    const confirmCheckIn = async (payload: {
        reason?: string;
        fee?: number;
    }) => {
        if (!checkInTarget) return;

        const target = checkInTarget;
        const fee = payload.fee ?? 0;

        // I-validate MUNA bago maningil (damage fee, occupied, housekeeping, atbp.)
        setBusy(true);
        try {
            await api.get(
                `/booked-rooms/${target.bookedRoomId}/check-in-precheck`,
            );
        } catch (err: any) {
            message.error(
                err?.response?.data?.message || "Cannot check in this room.",
            );
            return;
        } finally {
            setBusy(false);
        }

        if (fee > 0) {
            setCheckInModalVisible(false);
            const row = tableData.find(
                (r) => r.booked_room_id === target.bookedRoomId,
            );
            openFeePayment({
                feeType: "early_checkin",
                amount: fee,
                bookingId: target.bookingId,
                guestName: target.guestName,
                roomNumber: target.roomNumber,
                roomType: row?.room?.room_type?.type_name,
                stayType: target.stayType,
                bookingReference: row?.booking_reference,
                checkInDate: new Date().toISOString(),
                okText: "Confirm Payment & Check In",
                showReason: false,
                action: () => submitCheckIn(payload.reason),
            });
            return;
        }

        try {
            await runBusy(() => submitCheckIn(payload.reason));
        } catch {
            // error shown
        }
    };

    const submitCheckIn = async (reason?: string) => {
        if (!checkInTarget) return;

        try {
            const response = await api.put(
                `/booked-rooms/${checkInTarget.bookedRoomId}`,
                {
                    status: "checked_in",
                    override_reason: reason,
                },
            );

            queryClient.setQueryData(
                [
                    "booked-rooms",
                    activeTab,
                    currentPage,
                    pageSize,
                    searchText,
                    filterStatus,
                    filterPaymentStatus,
                ],
                (old: BookedRoom[] | undefined) => {
                    if (!old) return old;
                    return old.map((bookedRoom) =>
                        bookedRoom.id === checkInTarget.bookedRoomId
                            ? {
                                  ...bookedRoom,
                                  status: "checked_in" as const,
                                  ...response.data.data,
                              }
                            : bookedRoom,
                    );
                },
            );

            message.success("Check In successful");
            queryClient.invalidateQueries({ queryKey: ["booked-rooms"] });

            setCheckInModalVisible(false);
            setCheckInTarget(null);
        } catch (err: any) {
            console.error(err);
            message.error(err?.response?.data?.message || "Check In failed");
            throw err;
        }
    };

    const submitRefund = async (
        record: BookingRow,
        manualRefundConfirmed = false,
    ) => {
        try {
            await api.post("/booking-payments/refund", {
                booking_id: record.id,
                booked_room_id: record.booked_room_id,
                manual_refund_confirmed: manualRefundConfirmed,
            });

            message.success("Room refunded successfully");
            queryClient.invalidateQueries({ queryKey: ["booked-rooms"] });
        } catch (error: any) {
            if (error?.response?.data?.requires_manual_refund_confirmation) {
                Modal.confirm({
                    title: "Manual Refund Confirmation Required",
                    icon: (
                        <AlertTriangle className="size-4 text-amber-500" />
                    ),
                    width: 480,
                    centered: true,
                    content: (
                        <div style={{ fontSize: 12 }}>
                            <p style={{ marginBottom: 10 }}>
                                QR Ph payments cannot be refunded automatically
                                through the system. Please complete the
                                following steps before proceeding:
                            </p>
                            <ol style={{ paddingLeft: 18, marginBottom: 10 }}>
                                <li>
                                    Process the refund manually to the guest
                                    (e.g., bank transfer or cash).
                                </li>
                                <li>
                                    Confirm below only after the refund has been
                                    completed.
                                </li>
                            </ol>
                            <p className="font-semibold text-destructive">
                                This action will mark the payment as refunded in
                                the system. Please ensure the guest has already
                                received the refund before proceeding.
                            </p>
                        </div>
                    ),
                    okText: "Confirm Manual Refund",
                    okButtonProps: { danger: true },
                    cancelText: "Cancel",
                    onOk: () => runBusy(() => submitRefund(record, true)),
                });
                return;
            }

            console.error(error);
            message.error(
                error?.response?.data?.message || "Failed to refund room",
            );
        }
    };

    const handleRefund = async (record: BookingRow) => {
        Modal.confirm({
            title: "Refund Room",
            content:
                "Are you sure you want to refund this room? This action cannot be undone.",
            okText: "Refund",
            okButtonProps: { danger: true },
            cancelText: "Cancel",
            centered: true,
            onOk: () => runBusy(() => submitRefund(record)),
        });
    };

    const handleDeleteAction = async (record: BookingRow) => {
        const action = async (reason?: string) => {
            await api.delete(`/bookings/${record.id}`, {
                data: {
                    booked_room_id: record.booked_room_id,
                    override_reason: reason,
                },
            });

            queryClient.setQueryData(
                [
                    "booked-rooms",
                    activeTab,
                    currentPage,
                    pageSize,
                    searchText,
                    filterStatus,
                    filterPaymentStatus,
                ],
                (old: BookedRoom[] | undefined) => {
                    if (!old) return old;
                    return old.filter((b) => b.id !== record.id);
                },
            );

            message.success("Booking moved to trash");
            queryClient.invalidateQueries({ queryKey: ["booked-rooms"] });
        };

        if (userRole === "staff") {
            Modal.warning({
                title: "Access Restricted",
                content: "Only administrators can move bookings to trash.",
                okText: "OK",
                centered: true,
            });
            return;
        }

        await handleActionWithOverride(
            action,
            "Move to Trash",
            record.id,
            true,
        );
    };

    const handleRestore = async (record: BookingRow) => {
        try {
            await api.post(`/booked-rooms/${record.booked_room_id}/restore`);

            queryClient.setQueryData(
                [
                    "booked-rooms",
                    "trash",
                    currentPage,
                    pageSize,
                    searchText,
                    filterStatus,
                    filterPaymentStatus,
                ],
                (old: BookedRoom[] | undefined) => {
                    if (!old) return old;
                    return old.filter((b) => b.id !== record.id);
                },
            );

            message.success("Booking restored successfully");
            queryClient.invalidateQueries({ queryKey: ["booked-rooms"] });
        } catch (err) {
            console.error(err);
            message.error("Failed to restore booking");
        }
    };

    const handleForceDelete = async (record: BookingRow) => {
        Modal.confirm({
            title: "Permanent Deletion",
            content: (
                <div>
                    <p className="font-semibold text-destructive">
                        ⚠️ This action cannot be undone!
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Are you sure you want to permanently delete this
                        booking?
                    </p>
                </div>
            ),
            okText: "Delete Forever",
            cancelText: "Cancel",
            okButtonProps: { danger: true },
            onOk: async () => {
                try {
                    await api.delete(
                        `/booked-rooms/${record.booked_room_id}/force-delete`,
                    );

                    queryClient.setQueryData(
                        [
                            "booked-rooms",
                            "trash",
                            currentPage,
                            pageSize,
                            searchText,
                            filterStatus,
                            filterPaymentStatus,
                        ],
                        (old: BookedRoom[] | undefined) => {
                            if (!old) return old;
                            return old.filter((b) => b.id !== record.id);
                        },
                    );

                    message.success(`Booking permanently deleted`);
                    queryClient.invalidateQueries({
                        queryKey: ["booked-rooms"],
                    });
                } catch (err) {
                    console.error(err);
                    message.error("Failed to delete booking permanently");
                }
            },
        });
    };

    const goToDetails = (record: BookingRow) => {
        navigate(location.pathname, {
            replace: true,
            state: { activeTab },
        });
        navigate(`/booking-details/${record.id}`, {
            state: { from: location.pathname, fromTab: activeTab },
        });
    };

    const formatDate = (date: string): string => {
        if (!date) return "-";
        return new Date(date).toLocaleDateString("en-PH", {
            year: "numeric",
            month: "short",
            day: "numeric",
        });
    };

    const formatTime = (datetime: string): string => {
        if (!datetime) return "-";
        return new Date(datetime).toLocaleTimeString("en-PH", {
            hour: "2-digit",
            minute: "2-digit",
        });
    };

    const formatStandardTime = (time: string): string => {
        if (!time) return "-";
        const [hours = 0, minutes = 0] = time.split(":").map(Number);
        const d = new Date();
        d.setHours(hours, minutes, 0, 0);
        return d.toLocaleTimeString("en-PH", {
            hour: "2-digit",
            minute: "2-digit",
        });
    };

    const getCheckInDisplay = (record: BookingRow) => {
        if (record.status === "pending") {
            return {
                label: "Expected Check In",
                date: formatDate(record.check_in_date),
                time: formatStandardTime(
                    record.room?.room_type?.standard_checkin_time ?? "14:00",
                ),
            };
        }

        if (record.check_in_time) {
            return {
                label: "Check In",
                date: formatDate(record.check_in_time),
                time: formatTime(record.check_in_time),
            };
        }

        if (record.booking_type === "walk_in" && record.created_at) {
            return {
                label: "Check In",
                date: formatDate(record.created_at),
                time: formatTime(record.created_at),
            };
        }

        return { label: "Check In", date: "-", time: "" };
    };

    const getCheckOutDisplay = (record: BookingRow) => {
        if (record.status === "pending") {
            return {
                label: "Expected Check Out",
                date: formatDate(record.check_out_date),
                time: formatStandardTime(
                    record.room?.room_type?.overnight_checkout_time ?? "12:00",
                ),
            };
        }

        if (record.check_out_time) {
            return {
                label: "Check Out",
                date: formatDate(record.check_out_time),
                time: formatTime(record.check_out_time),
            };
        }

        return { label: "Check Out", date: "-", time: "" };
    };

    const getStatusColor = (status: string): string => {
        const colors: Record<string, string> = {
            pending: "orange",
            confirmed: "green",
            checked_in: "blue",
            checked_out: "default",
            cancelled: "red",
            refunded: "purple",
        };
        return colors[status] || "default";
    };

    const getOverdueDays = (bookedRoom?: BookedRoom): number => {
        if (
            !bookedRoom ||
            bookedRoom.status !== "checked_in" ||
            !bookedRoom.check_out_date
        ) {
            return 0;
        }

        const checkoutDate = new Date(bookedRoom.check_out_date);
        const today = new Date();
        checkoutDate.setHours(0, 0, 0, 0);
        today.setHours(0, 0, 0, 0);

        const diff = today.getTime() - checkoutDate.getTime();
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));

        return days > 0 ? days : 0;
    };

    const getGuestName = (booking: Booking): string => {
        if (booking.booking_type === "online") {
            const firstName = booking.user?.first_name ?? "";
            const lastName = booking.user?.last_name ?? "";
            return `${firstName} ${lastName}`.trim() || "N/A";
        } else {
            return booking.walk_in_guest?.full_name || "Guest";
        }
    };

    const copyToClipboard = (text: string) => {
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard
                .writeText(text)
                .then(() => {
                    message.success("Booking reference copied to clipboard");
                })
                .catch(() => {
                    fallbackCopyToClipboard(text);
                });
        } else {
            fallbackCopyToClipboard(text);
        }
    };

    const fallbackCopyToClipboard = (text: string) => {
        try {
            const textArea = document.createElement("textarea");
            textArea.value = text;
            textArea.style.position = "fixed";
            textArea.style.left = "-9999px";
            textArea.style.top = "-9999px";
            document.body.appendChild(textArea);
            textArea.focus();
            textArea.select();
            const successful = document.execCommand("copy");
            document.body.removeChild(textArea);

            if (successful) {
                message.success("Booking reference copied to clipboard");
            } else {
                message.error("Failed to copy");
            }
        } catch {
            message.error("Failed to copy");
        }
    };

    const renderActionMenu = (
        record: BookingRow,
        type: string,
        includeGoToDetails = false,
    ) => {
        const groupedRooms = (record as any)._groupedRooms as
            | BookingRow[]
            | undefined;
        const isGroupedMultiRoom =
            groupMode === "booking" && (groupedRooms?.length ?? 0) > 1;
        const isPaid = record.payments?.[0]?.payment_status === "paid";
        const isAdmin = userRole?.toLowerCase() === "admin";
        const checkedInRooms =
            groupedRooms?.filter((r) => r.status === "checked_in") ?? [];

        return (
            <>
                {includeGoToDetails && (
                    <>
                        <DropdownMenuItem onSelect={() => goToDetails(record)}>
                            <FileText className="size-4" />
                            Go to Details
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                    </>
                )}

                {type === "active" && (
                    <>
                        {record.status === "pending" && (
                            <>
                                <DropdownMenuItem
                                    disabled={!isPaid}
                                    onSelect={() =>
                                        isPaid &&
                                        handleUpdateStatus(
                                            record.booked_room_id,
                                            "confirmed",
                                            "Confirm Booking",
                                        )
                                    }
                                >
                                    <Check className="size-4" />
                                    {isPaid
                                        ? "Confirm"
                                        : "Confirm (payment pending)"}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    variant="destructive"
                                    onSelect={() =>
                                        handleUpdateStatus(
                                            record.booked_room_id,
                                            "cancelled",
                                            "Cancel Booking",
                                        )
                                    }
                                >
                                    <XCircle className="size-4" />
                                    Cancel Booking
                                </DropdownMenuItem>
                            </>
                        )}

                        {record.status === "confirmed" && (
                            <>
                                <DropdownMenuItem
                                    onSelect={() => handleCheckInAction(record)}
                                >
                                    <CheckCircle2 className="size-4" />
                                    Check In
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    variant="destructive"
                                    onSelect={() =>
                                        handleUpdateStatus(
                                            record.booked_room_id,
                                            "cancelled",
                                            "Cancel Booking",
                                        )
                                    }
                                >
                                    <XCircle className="size-4" />
                                    Cancel Booking
                                </DropdownMenuItem>
                            </>
                        )}

                        {isGroupedMultiRoom ? (
                            checkedInRooms.length > 0 && (
                                <>
                                    <DropdownMenuSub>
                                        <DropdownMenuSubTrigger>
                                            <CheckCircle2 className="size-4" />
                                            Check Out
                                        </DropdownMenuSubTrigger>
                                        <DropdownMenuSubContent className="ring-0">
                                            {checkedInRooms.map((r) => (
                                                <DropdownMenuItem
                                                    key={`checkout-${r.booked_room_id}`}
                                                    onSelect={() =>
                                                        handleCheckoutAction(r)
                                                    }
                                                >
                                                    Room{" "}
                                                    {r.room?.room_number ??
                                                        r.booked_room_id}
                                                </DropdownMenuItem>
                                            ))}
                                        </DropdownMenuSubContent>
                                    </DropdownMenuSub>
                                    <DropdownMenuSub>
                                        <DropdownMenuSubTrigger>
                                            <BedDouble className="size-4" />
                                            Add-ons
                                        </DropdownMenuSubTrigger>
                                        <DropdownMenuSubContent className="ring-0">
                                            {checkedInRooms.map((r) => (
                                                <DropdownMenuItem
                                                    key={`addons-${r.booked_room_id}`}
                                                    onSelect={() =>
                                                        handleAddOns(r)
                                                    }
                                                >
                                                    Room{" "}
                                                    {r.room?.room_number ??
                                                        r.booked_room_id}
                                                </DropdownMenuItem>
                                            ))}
                                        </DropdownMenuSubContent>
                                    </DropdownMenuSub>
                                </>
                            )
                        ) : record.status === "checked_in" ? (
                            <>
                                <DropdownMenuItem
                                    onSelect={() => handleCheckoutAction(record)}
                                >
                                    <CheckCircle2 className="size-4" />
                                    Check Out
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onSelect={() => handleExtend(record)}
                                >
                                    <CalendarDays className="size-4" />
                                    Extend Stay
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onSelect={() => handleAddOns(record)}
                                >
                                    <BedDouble className="size-4" />
                                    Add-ons
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    variant="destructive"
                                    onSelect={() => handleRefund(record)}
                                >
                                    <RefreshCw className="size-4" />
                                    Refund Room
                                </DropdownMenuItem>
                            </>
                        ) : null}

                        {["pending", "confirmed", "checked_in"].includes(
                            record.status,
                        ) && (
                            <DropdownMenuItem
                                onSelect={() => handleAddRoom(record)}
                            >
                                <Home className="size-4" />
                                Add Room
                            </DropdownMenuItem>
                        )}

                        {record.status === "cancelled" && (
                            <DropdownMenuItem
                                variant="destructive"
                                onSelect={() => handleRefund(record)}
                            >
                                <RefreshCw className="size-4" />
                                Refund Room
                            </DropdownMenuItem>
                        )}

                        {isAdmin && (
                            <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    variant="destructive"
                                    onSelect={() => handleDeleteAction(record)}
                                >
                                    <Trash2 className="size-4" />
                                    Move to Trash
                                </DropdownMenuItem>
                            </>
                        )}
                    </>
                )}

                {type === "history" && isAdmin && (
                    <DropdownMenuItem
                        variant="destructive"
                        onSelect={() => handleDeleteAction(record)}
                    >
                        <Trash2 className="size-4" />
                        Move to Trash
                    </DropdownMenuItem>
                )}

                {type === "trash" && (
                    <>
                        <DropdownMenuItem
                            onSelect={() => {
                                if (userRole === "staff") {
                                    Modal.warning({
                                        title: "Access Restricted",
                                        content:
                                            "Only administrators can restore bookings.",
                                        okText: "OK",
                                    });
                                    return;
                                }
                                runBusy(() => handleRestore(record));
                            }}
                        >
                            <RefreshCw className="size-4" />
                            Restore
                        </DropdownMenuItem>
                        <DropdownMenuItem
                            variant="destructive"
                            onSelect={() => {
                                if (userRole === "staff") {
                                    Modal.warning({
                                        title: "Access Restricted",
                                        content:
                                            "Only administrators can permanently delete bookings.",
                                        okText: "OK",
                                    });
                                    return;
                                }
                                handleForceDelete(record);
                            }}
                        >
                            <Trash2 className="size-4" />
                            Delete Forever
                        </DropdownMenuItem>
                    </>
                )}
            </>
        );
    };

    // Row click -> action menu aligned at cursor; double click -> details
    const rowProps = (record: BookingRow) => {
        const bookedRoom = record.booked_rooms?.find(
            (br) => br.id === record.booked_room_id,
        );
        const overdueDays = getOverdueDays(bookedRoom);

        return {
            onClick: (e: React.MouseEvent) => {
                const target = e.target as HTMLElement;
                if (
                    target.closest("button") ||
                    target.closest("a") ||
                    target.closest('[data-slot="dropdown-menu-trigger"]')
                ) {
                    return;
                }

                setDotsMenuKey(null);

                const opensUpward = e.clientY > window.innerHeight * 0.6;
                setRowMenuPlacement(opensUpward ? "topLeft" : "bottomLeft");

                setRowMenuRecord(record);
                setRowMenuPos({ x: e.clientX, y: e.clientY });
                setRowMenuOpen(true);
                setActiveRowKey(getRowKey(record));
            },
            onDoubleClick: () => {
                closeAllMenus();
                goToDetails(record);
            },
            className:
                overdueDays >= 3
                    ? "bg-red-50/60"
                    : overdueDays >= 1
                      ? "bg-amber-50/60"
                      : "",
        };
    };

    const isRowActive = (record: BookingRow): boolean =>
        activeRowKey === getRowKey(record);

    const statusBadge = (status: string) => {
        const map: Record<string, { className: string; label: string }> = {
            pending: {
                className: "border-amber-200 bg-amber-50 text-amber-700",
                label: "Pending",
            },
            confirmed: {
                className: "border-emerald-200 bg-emerald-50 text-emerald-700",
                label: "Confirmed",
            },
            checked_in: {
                className: "border-blue-200 bg-blue-50 text-blue-700",
                label: "Checked In",
            },
            checked_out: {
                className: "border-slate-200 bg-slate-100 text-slate-600",
                label: "Checked Out",
            },
            cancelled: {
                className: "border-red-200 bg-red-50 text-red-700",
                label: "Cancelled",
            },
            refunded: {
                className: "border-violet-200 bg-violet-50 text-violet-700",
                label: "Refunded",
            },
        };
        const s = map[status] ?? map.pending!;
        return <span className={cn(badgeBase, s.className)}>{s.label}</span>;
    };

    // ── Data Table with Integrated Header and Search Toolbar ─────────────
    const renderTableSection = () => {
        const rows =
            groupMode === "booking" ? groupedTableData : tableData;

        return (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                {/* Section header + toolbar */}
                <div className="flex flex-col gap-4 border-b border-slate-100 px-4 py-4 sm:px-6 md:flex-row md:items-center md:justify-between">
                    <div>
                        <h1 className="text-lg font-bold tracking-tight text-slate-900 uppercase">
                            Booking List
                        </h1>
                        <p className="mt-0.5 text-sm text-slate-500">
                            Manage and track all reservations
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {/* By Room / By Booking toggle */}
                        <div className="flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setGroupMode("room")}
                                className={cn(
                                    "h-7 rounded-md px-3 text-xs font-medium transition-all",
                                    groupMode === "room"
                                        ? "bg-slate-100 text-slate-900"
                                        : "text-slate-500 hover:bg-transparent hover:text-slate-900"
                                )}
                            >
                                By Room
                            </Button>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setGroupMode("booking")}
                                className={cn(
                                    "h-7 rounded-md px-3 text-xs font-medium transition-all",
                                    groupMode === "booking"
                                        ? "bg-slate-100 text-slate-900"
                                        : "text-slate-500 hover:bg-transparent hover:text-slate-900"
                                )}
                            >
                                By Booking
                            </Button>
                        </div>

                        {/* Search Input */}
                        <div className="relative">
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-slate-400" />
                            <Input
                                placeholder="Search by name, ID, or type..."
                                value={searchInput}
                                onChange={(e) => {
                                    const value = e.target.value;
                                    setSearchInput(value);
                                    debouncedSearch(value);
                                }}
                                className="h-9 w-[280px] rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-700 shadow-sm placeholder:text-slate-400 hover:border-slate-300 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                            />
                        </div>

                        {/* Filter Button/Popover */}
                        <Popover
                            open={filterPopoverOpen}
                            onOpenChange={setFilterPopoverOpen}
                        >
                            <PopoverTrigger asChild>
                                <Button
                                    variant={hasFilter ? "default" : "outline"}
                                    className={cn(
                                        "h-9 gap-2 rounded-lg shadow-sm",
                                        hasFilter
                                            ? "bg-emerald-600 hover:bg-emerald-700 border-transparent text-white"
                                            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50",
                                    )}
                                >
                                    <Filter className="size-4" />
                                    {hasFilter && (
                                        <span className="flex size-4 items-center justify-center rounded-full bg-white text-[9px] font-semibold text-emerald-600">
                                            {getFilterBadge()}
                                        </span>
                                    )}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent
                                align="end"
                                className="w-56 rounded-lg border border-slate-200 bg-white p-1.5 shadow-md ring-0 focus:outline-none focus-visible:outline-none"
                            >
                                {renderFilterContent()}
                            </PopoverContent>
                        </Popover>
                    </div>
                </div>

                {/* Column header + table body */}
                {bookingQuery.isLoading ? (
                    <div className="p-4">
                        <div className="space-y-3">
                            {Array.from({ length: 6 }).map((_, i) => (
                                <Skeleton key={i} className="h-12 w-full" />
                            ))}
                        </div>
                    </div>
                ) : rows.length === 0 ? (
                    <div className="p-12 text-center">
                        <p className="text-sm text-slate-500">
                            No bookings found.
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader className="bg-slate-50 border-b border-slate-200">
                                <TableRow className="hover:bg-transparent">
                                    <TableHead className={cn(thCls, "w-[14%]")}>
                                        Booking Reference
                                    </TableHead>
                                    <TableHead className={cn(thCls, "w-[16%]")}>
                                        Guest
                                    </TableHead>
                                    <TableHead className={cn(thCls, "w-[8%]")}>
                                        Room
                                    </TableHead>
                                    <TableHead className={cn(thCls, "w-[13%]")}>
                                        Status
                                    </TableHead>
                                    <TableHead className={cn(thCls, "w-[10%]")}>
                                        Stay Type
                                    </TableHead>
                                    <TableHead className={cn(thCls, "w-[10%]")}>
                                        Check In
                                    </TableHead>
                                    <TableHead className={cn(thCls, "w-[10%]")}>
                                        Check Out
                                    </TableHead>
                                    <TableHead className={cn(thCls, "w-[8%]")}>
                                        Payment
                                    </TableHead>
                                    <TableHead className={cn(thCls, "w-[8%]")}>
                                        Amount
                                    </TableHead>
                                    <TableHead
                                        className={cn(thCls, "w-[3%] text-center")}
                                    >
                                        Action
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {rows.map((record) => {
                                    const grouped = (record as any)
                                        ._groupedRooms as
                                        | BookingRow[]
                                        | undefined;
                                    const expandable =
                                        groupMode === "booking" &&
                                        (grouped?.length ?? 0) > 1;
                                    const row = rowProps(record);
                                    const name = getGuestName(record);
                                    const initials = name
                                        .split(" ")
                                        .map((n) => n[0])
                                        .join("")
                                        .toUpperCase()
                                        .slice(0, 2);
                                    const avatarUrl =
                                        record.user?.avatar_url || undefined;
                                    const phone =
                                        record.user?.contact_number ??
                                        record.walk_in_guest?.contact_number;
                                    const stayType =
                                        record.room?.pivot?.stay_type ??
                                        record.stay_type;
                                    const isWalkIn =
                                        record.booking_type === "walk_in";
                                    const payment =
                                        record.payments?.find(
                                            (p) => p.payment_status === "paid",
                                        ) ?? record.payments?.[0];
                                    const paymentStatus =
                                        payment?.payment_status ?? "pending";
                                    const addOnTotal =
                                        record.booking_add_ons?.reduce(
                                            (sum, addon) =>
                                                sum + Number(addon.subtotal ?? 0),
                                            0,
                                        ) ?? 0;
                                    const amount =
                                        Number(record.subtotal) + addOnTotal;
                                    const earlyFee = Number(
                                        record.early_checkin_fee ?? 0,
                                    );
                                    const checkIn = getCheckInDisplay(record);
                                    const checkOut = getCheckOutDisplay(record);

                                    return (
                                        <Fragment key={getRowKey(record)}>
                                            <TableRow
                                                {...row}
                                                data-state={
                                                    isRowActive(record)
                                                        ? "selected"
                                                        : undefined
                                                }
                                                className={cn(
                                                    "cursor-pointer hover:bg-slate-50 border-b border-slate-100",
                                                    row.className,
                                                    isRowActive(record) &&
                                                        "bg-emerald-50/70 hover:bg-emerald-50",
                                                )}
                                            >
                                                <TableCell className="px-3 py-1.5">
                                                    <div className="flex items-center gap-1.5">
                                                        <div className="leading-tight">
                                                            <p className="text-xs font-semibold leading-tight text-slate-900">
                                                                {
                                                                    record.booking_reference
                                                                }
                                                            </p>
                                                            <p className="text-[10px] leading-tight text-slate-500">
                                                                Booked on{" "}
                                                                {formatDate(
                                                                    record.created_at ||
                                                                        record.check_in_date,
                                                                )}
                                                            </p>
                                                        </div>
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="icon-xs"
                                                            className="text-slate-400 hover:text-slate-700"
                                                            onClick={(e) => {
                                                                e.preventDefault();
                                                                e.stopPropagation();
                                                                copyToClipboard(
                                                                    record.booking_reference,
                                                                );
                                                            }}
                                                            onMouseDown={(e) =>
                                                                e.stopPropagation()
                                                            }
                                                        >
                                                            <Copy className="size-3" />
                                                        </Button>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="px-3 py-1.5">
                                                    <div className="flex items-center gap-2">
                                                        <GuestAvatar
                                                            src={avatarUrl}
                                                            initials={initials}
                                                            size={30}
                                                        />
                                                        <div className="leading-tight">
                                                            <p className="text-xs font-semibold leading-tight text-slate-900">
                                                                {name}
                                                            </p>
                                                            {phone && (
                                                                <p className="text-[10px] leading-tight text-slate-500">
                                                                    {phone}
                                                                </p>
                                                            )}
                                                        </div>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="px-3 py-1.5">
                                                    <div className="leading-tight">
                                                        <p className="text-xs font-semibold leading-tight text-slate-900">
                                                            {record.room
                                                                ?.room_number ??
                                                                "N/A"}
                                                        </p>
                                                        <p className="text-[10px] leading-tight text-slate-500">
                                                            {record.room?.room_type
                                                                ?.type_name ||
                                                                "-"}
                                                        </p>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="px-3 py-1.5">
                                                    {statusBadge(record.status)}
                                                </TableCell>
                                                <TableCell className="px-3 py-1.5">
                                                    <span
                                                        className={cn(
                                                            badgeBase,
                                                            stayType === "short_stay"
                                                                ? "border-violet-200 bg-violet-50 text-violet-700"
                                                                : "border-cyan-200 bg-cyan-50 text-cyan-700",
                                                        )}
                                                    >
                                                        {stayType === "short_stay"
                                                            ? "Short Stay"
                                                            : "Overnight"}
                                                    </span>
                                                    <p className="mt-1 text-[10px] text-slate-500">
                                                        {isWalkIn
                                                            ? "Walk-in"
                                                            : "Online"}
                                                    </p>
                                                </TableCell>
                                                <TableCell className="px-3 py-1.5">
                                                    {record.status === "pending" && (
                                                        <p className="mb-0.5 text-[9px] tracking-wide text-slate-400 uppercase">
                                                            {checkIn.label}
                                                        </p>
                                                    )}
                                                    <p className="text-xs text-slate-900">
                                                        {checkIn.date}
                                                    </p>
                                                    <p className="text-[10px] text-slate-500">
                                                        {checkIn.time}
                                                    </p>
                                                </TableCell>
                                                <TableCell className="px-3 py-1.5">
                                                    {checkOut.date !== "-" && (
                                                        <p className="mb-0.5 text-[9px] tracking-wide text-slate-400 uppercase">
                                                            {checkOut.label}
                                                        </p>
                                                    )}
                                                    <p className="text-xs text-slate-900">
                                                        {checkOut.date}
                                                    </p>
                                                    <p className="text-[10px] text-slate-500">
                                                        {checkOut.time}
                                                    </p>
                                                </TableCell>
                                                <TableCell className="px-3 py-1.5">
                                                    <span
                                                        className={cn(
                                                            badgeBase,
                                                            paymentStatus === "paid"
                                                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                                                : "border-amber-200 bg-amber-50 text-amber-700",
                                                        )}
                                                    >
                                                        {paymentStatus}
                                                    </span>
                                                </TableCell>
                                                <TableCell className="px-3 py-1.5">
                                                    <p className="text-xs font-bold tabular-nums text-emerald-600">
                                                        ₱
                                                        {amount.toLocaleString(
                                                            undefined,
                                                            {
                                                                minimumFractionDigits: 2,
                                                                maximumFractionDigits: 2,
                                                            },
                                                        )}
                                                    </p>
                                                    {earlyFee > 0 && (
                                                        <p className="mt-0.5 text-[10px] text-cyan-700">
                                                            incl. ₱
                                                            {earlyFee.toLocaleString(
                                                                undefined,
                                                                {
                                                                    minimumFractionDigits: 2,
                                                                    maximumFractionDigits: 2,
                                                                },
                                                            )}{" "}
                                                            early fee
                                                        </p>
                                                    )}
                                                </TableCell>
                                                <TableCell className="px-3 py-1.5 text-center">
                                                    <div
                                                        onClick={(e) =>
                                                            e.stopPropagation()
                                                        }
                                                    >
                                                        <DropdownMenu
                                                            open={
                                                                dotsMenuKey ===
                                                                getRowKey(record)
                                                            }
                                                            onOpenChange={(open) => {
                                                                if (open) {
                                                                    setRowMenuOpen(
                                                                        false,
                                                                    );
                                                                    setRowMenuRecord(
                                                                        null,
                                                                    );
                                                                    setDotsMenuKey(
                                                                        getRowKey(
                                                                            record,
                                                                        ),
                                                                    );
                                                                    setActiveRowKey(
                                                                        getRowKey(
                                                                            record,
                                                                        ),
                                                                    );
                                                                } else {
                                                                    setDotsMenuKey(
                                                                        (cur) =>
                                                                            cur ===
                                                                            getRowKey(
                                                                                record,
                                                                            )
                                                                                ? null
                                                                                : cur,
                                                                    );
                                                                    setActiveRowKey(
                                                                        (cur) =>
                                                                            cur ===
                                                                            getRowKey(
                                                                                record,
                                                                            )
                                                                                ? null
                                                                                : cur,
                                                                    );
                                                                }
                                                            }}
                                                        >
                                                            <DropdownMenuTrigger
                                                                asChild
                                                            >
                                                                <Button
                                                                    variant="ghost"
                                                                    size="icon-sm"
                                                                    onClick={(e) =>
                                                                        e.stopPropagation()
                                                                    }
                                                                >
                                                                    <MoreHorizontal className="size-4" />
                                                                </Button>
                                                            </DropdownMenuTrigger>
                                                            <DropdownMenuContent
                                                                align="end"
                                                                className="w-56 ring-0"
                                                            >
                                                                {renderActionMenu(
                                                                    record,
                                                                    activeTab,
                                                                    true,
                                                                )}
                                                            </DropdownMenuContent>
                                                        </DropdownMenu>
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                            {expandable && (
                                                <TableRow className="bg-slate-50/60 hover:bg-slate-50/60 border-b border-slate-100">
                                                    <TableCell
                                                        colSpan={10}
                                                        className="p-0"
                                                    >
                                                        <div className="space-y-1 px-4 py-2">
                                                            {grouped!.map((r) => (
                                                                <div
                                                                    key={
                                                                        r.booked_room_id
                                                                    }
                                                                    className="flex justify-between text-xs"
                                                                >
                                                                    <span className="text-slate-500">
                                                                        Room{" "}
                                                                        {
                                                                            r.room
                                                                                ?.room_number
                                                                        }{" "}
                                                                        (
                                                                        {
                                                                            r.room
                                                                                ?.room_type
                                                                                ?.type_name
                                                                        }
                                                                        )
                                                                    </span>
                                                                    <span className="font-medium tabular-nums text-slate-900">
                                                                        ₱
                                                                        {Number(
                                                                            r.subtotal,
                                                                        ).toLocaleString(
                                                                            undefined,
                                                                            {
                                                                                minimumFractionDigits: 2,
                                                                            },
                                                                        )}
                                                                    </span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </TableCell>
                                                </TableRow>
                                            )}
                                        </Fragment>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </div>
                )}
            </div>
        );
    };

    const renderPagination = () => {
        const totalPages = Math.ceil(totalRows / pageSize) || 1;

        return (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        className={pageBtnCls}
                        disabled={currentPage === 1 || bookingQuery.isLoading}
                        onClick={() =>
                            setCurrentPage((prev: number) => prev - 1)
                        }
                    >
                        <ChevronLeft className="size-3.5" />
                        Prev
                    </button>
                    <span className="text-xs text-slate-500">
                        Page {currentPage} of {totalPages}
                    </span>
                    <button
                        type="button"
                        className={pageBtnCls}
                        disabled={
                            currentPage >= totalPages ||
                            bookingQuery.isLoading
                        }
                        onClick={() =>
                            setCurrentPage((prev: number) => prev + 1)
                        }
                    >
                        Next
                        <ChevronRight className="size-3.5" />
                    </button>
                </div>

                <div className="flex items-center gap-3">
                    <span className="text-xs text-slate-500">
                        Total: {totalRows}
                    </span>
                    <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-500">Rows:</span>
                        <Select
                            value={String(pageSize)}
                            onValueChange={(value) => {
                                setPageSize(Number(value));
                                setCurrentPage(1);
                            }}
                        >
                            <SelectTrigger className="h-8 w-[72px] text-xs">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {[10, 20, 50, 100].map((n) => (
                                    <SelectItem key={n} value={String(n)}>
                                        {n}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <span className="text-xs text-slate-500">
                            / page
                        </span>
                    </div>
                </div>
            </div>
        );
    };

    const renderStats = () => {
        if (bookingQuery.isLoading) {
            return (
                <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {Array.from({ length: 4 }).map((_, i) => (
                        <Skeleton
                            key={i}
                            className="h-[90px] rounded-xl bg-slate-200"
                        />
                    ))}
                </div>
            );
        }

        return (
            <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard
                    icon={<Home className="size-5" />}
                    tone="emerald"
                    label="Total Active"
                    value={String(stats.totalActive)}
                    sub="Currently active reservations"
                />
                <StatCard
                    icon={<Users className="size-5" />}
                    tone="blue"
                    label="Checked In"
                    value={String(stats.checkedIn)}
                    sub="Guests currently staying"
                />
                <StatCard
                    icon={<CalendarDays className="size-5" />}
                    tone="blue"
                    label="Upcoming"
                    value={String(stats.upcoming)}
                    sub="Arriving today or later"
                />
                <StatCard
                    icon={<DollarSign className="size-5" />}
                    tone="emerald"
                    label="Total Revenue"
                    value={`₱${stats.totalRevenue.toLocaleString()}`}
                    sub="From active bookings"
                />
            </div>
        );
    };

    const renderFilterContent = () => {
        const filterOptions = getFilterOptions();

        const Option = ({
            active,
            label,
            onClick,
        }: {
            active: boolean;
            label: string;
            onClick: () => void;
        }) => (
            <button
                type="button"
                onClick={onClick}
                className={cn(
                    "flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-slate-50",
                    active && "bg-emerald-50 font-medium text-emerald-700",
                )}
            >
                {label}
                {active && <Check className="size-3.5" />}
            </button>
        );

        if (filterOptions.type === "both") {
            return (
                <div>
                    <p className="px-2.5 pt-1 pb-1 text-xs font-semibold text-slate-500">
                        Booking Status
                    </p>
                    {filterOptions.statusOptions.map((option) => (
                        <Option
                            key={option.value}
                            active={filterStatus === option.value}
                            label={option.label}
                            onClick={() => {
                                setFilterStatus(option.value);
                                setFilterPopoverOpen(false);
                            }}
                        />
                    ))}

                    <Separator className="my-1.5" />

                    <p className="px-2.5 pt-1 pb-1 text-xs font-semibold text-slate-500">
                        Payment Status
                    </p>
                    {filterOptions.paymentOptions.map((option) => (
                        <Option
                            key={option.value}
                            active={filterPaymentStatus === option.value}
                            label={option.label}
                            onClick={() => {
                                setFilterPaymentStatus(option.value);
                                setFilterPopoverOpen(false);
                            }}
                        />
                    ))}
                </div>
            );
        }

        return (
            <div>
                {filterOptions.options.map((option) => (
                    <Option
                        key={option.value}
                        active={filterStatus === option.value}
                        label={option.label}
                        onClick={() => {
                            setFilterStatus(option.value);
                            setFilterPopoverOpen(false);
                        }}
                    />
                ))}
            </div>
        );
    };

    const getFilterBadge = () => {
        if (activeTab === "history") {
            if (filterStatus !== "all" && filterPaymentStatus !== "all") {
                return "2";
            } else if (
                filterStatus !== "all" ||
                filterPaymentStatus !== "all"
            ) {
                return "1";
            }
            return null;
        }
        return filterStatus !== "all" ? "1" : null;
    };

    const hasFilter =
        filterStatus !== "all" || filterPaymentStatus !== "all";

    const getCheckoutGuestName = (): string => {
        if (!checkoutRecord) return "-";
        return getGuestName(checkoutRecord);
    };

    const getCheckoutRoomNumber = (): string => {
        return checkoutRecord?.room?.room_number ?? "-";
    };

    return (
        <div key={location.key} className="pb-6">
            {/* Tabs just above the table */}
            <Tabs
                value={activeTab}
                onValueChange={(value) => {
                    setActiveTab(value);
                    setCurrentPage(1);
                }}
                className="mt-4"
            >
                <TabsList className="mb-4">
                    <TabsTrigger value="active">
                        <CheckCircle2 className="size-4" />
                        Overview
                    </TabsTrigger>
                    <TabsTrigger value="history">
                        <History className="size-4" />
                        History
                    </TabsTrigger>
                    <TabsTrigger value="trash">
                        <Trash2 className="size-4" />
                        Trash
                    </TabsTrigger>
                </TabsList>

                <div>
                    {activeTab === "active" && (
                        <>
                            {renderStats()}
                            {renderTableSection()}
                            {renderPagination()}
                        </>
                    )}
                    {activeTab === "history" && (
                        <>
                            {renderTableSection()}
                            {renderPagination()}
                        </>
                    )}
                    {activeTab === "trash" && (
                        <>
                            {bookings.length > 0 && (
                                <Alert className="mb-3 border-amber-200 bg-amber-50 text-amber-800">
                                    <AlertTriangle className="size-4" />
                                    <AlertTitle>Warning</AlertTitle>
                                    <AlertDescription>
                                        Items in trash will be permanently
                                        deleted. Use &quot;Delete Forever&quot;
                                        with caution.
                                    </AlertDescription>
                                </Alert>
                            )}
                            {renderTableSection()}
                            {renderPagination()}
                        </>
                    )}
                </div>
            </Tabs>

            {rowMenuRecord &&
                createPortal(
                    <DropdownMenu
                        open={rowMenuOpen}
                        onOpenChange={(open) => {
                            setRowMenuOpen(open);
                            if (!open) {
                                setRowMenuRecord(null);
                                setActiveRowKey(null);
                            }
                        }}
                    >
                        <DropdownMenuTrigger asChild>
                            <div
                                ref={anchorRef}
                                style={{
                                    position: "fixed",
                                    left: rowMenuPos.x,
                                    top: rowMenuPos.y,
                                    width: 1,
                                    height: 1,
                                    pointerEvents: "none",
                                }}
                            />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                            align="start"
                            side={
                                rowMenuPlacement === "topLeft"
                                    ? "top"
                                    : "bottom"
                            }
                            className="w-56 ring-0"
                        >
                            {renderActionMenu(
                                rowMenuRecord,
                                activeTab,
                                true,
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>,
                    document.body,
                )}

            <Dialog
                open={checkoutModalVisible}
                onOpenChange={(open) => {
                    if (!open && !busy) {
                        setCheckoutModalVisible(false);
                        setCheckoutBookingId(undefined);
                    }
                }}
            >
                <DialogContent className="rounded-xl ring-0 outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 sm:max-w-[460px]">
                    <DialogHeader>
                        <DialogTitle>Check Out Guest</DialogTitle>
                        <DialogDescription>
                            Confirm the details below to check out this guest.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <p className="text-xs text-slate-500">
                                    Guest
                                </p>
                                <p className="text-sm font-semibold text-slate-900">
                                    {getCheckoutGuestName()}
                                </p>
                            </div>
                            <div>
                                <p className="text-xs text-slate-500">
                                    Room
                                </p>
                                <p className="text-sm font-semibold text-slate-900">
                                    {getCheckoutRoomNumber()}
                                </p>
                            </div>
                        </div>

                        {getLateCheckoutFee(checkoutRecord) > 0 && (
                            <Alert className="border-amber-200 bg-amber-50 text-amber-800">
                                <AlertTriangle className="size-4" />
                                <AlertTitle>Overdue Checkout</AlertTitle>
                                <AlertDescription>
                                    <p>
                                        Guest is{" "}
                                        <strong>
                                            {getLateHours(checkoutRecord)}{" "}
                                            hr(s)
                                        </strong>{" "}
                                        late × ₱
                                        {Number(
                                            checkoutRecord?.room?.room_type
                                                ?.late_checkout_fee ?? 0,
                                        ).toLocaleString()}
                                        /hr. A late checkout fee of{" "}
                                        <strong>
                                            ₱
                                            {getLateCheckoutFee(
                                                checkoutRecord,
                                            ).toLocaleString(undefined, {
                                                minimumFractionDigits: 2,
                                            })}
                                        </strong>{" "}
                                        will be added to the total.
                                    </p>
                                    <p className="mt-1 text-xs">
                                        You&apos;ll be asked to collect payment
                                        next.
                                    </p>
                                </AlertDescription>
                            </Alert>
                        )}

                        <div>
                            <Label className="mb-2 text-sm font-semibold">
                                Room Key Returned?
                            </Label>
                            <RadioGroup
                                value={roomKeyReturned ? "yes" : "no"}
                                onValueChange={(value) =>
                                    setRoomKeyReturned(value === "yes")
                                }
                                className="flex gap-5"
                            >
                                <div className="flex items-center gap-2">
                                    <RadioGroupItem value="yes" id="key-yes" />
                                    <Label
                                        htmlFor="key-yes"
                                        className="font-normal"
                                    >
                                        Yes
                                    </Label>
                                </div>
                                <div className="flex items-center gap-2">
                                    <RadioGroupItem value="no" id="key-no" />
                                    <Label
                                        htmlFor="key-no"
                                        className="font-normal"
                                    >
                                        No
                                    </Label>
                                </div>
                            </RadioGroup>
                        </div>

                        <div>
                            <p className="text-xs text-slate-500">
                                Check-out time
                            </p>
                            <p className="text-sm font-semibold text-slate-900">
                                {new Date().toLocaleTimeString("en-PH", {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                })}
                            </p>
                        </div>
                    </div>

                    <DialogFooter>
                        <Button
                            variant="outline"
                            disabled={busy}
                            onClick={() => {
                                setCheckoutModalVisible(false);
                                setCheckoutBookingId(undefined);
                            }}
                        >
                            Cancel
                        </Button>
                        <Button
                            className="bg-emerald-600 hover:bg-emerald-700"
                            disabled={!roomKeyReturned}
                            onClick={confirmCheckout}
                        >
                            {isCheckoutOverdue(checkoutRecord) &&
                            getLateCheckoutFee(checkoutRecord) > 0
                                ? "Continue to Payment"
                                : "Confirm Check Out"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <AddOnsModal
                open={addOnsModalVisible}
                target={addOnsTarget}
                currentAddOns={(addOnsRow?.booking_add_ons as any) ?? []}
                onClose={() => {
                    setAddOnsModalVisible(false);
                    setAddOnsTarget(null);
                }}
                onChanged={() =>
                    queryClient.invalidateQueries({
                        queryKey: ["booked-rooms"],
                    })
                }
                onCharge={handleAddOnCharge}
            />

            <FeePaymentModal request={feePayment} onClose={closeFeePayment} />

            <AddRoomModal
                open={addRoomModalVisible}
                target={addRoomTarget}
                onClose={() => setAddRoomModalVisible(false)}
                onCharge={handleAddRoomCharge}
                onAdded={async () => {
                    await queryClient.invalidateQueries({
                        queryKey: ["booked-rooms"],
                    });
                }}
            />

            <FeeReceiptModal
                receipt={receipt}
                onClose={() => setReceipt(null)}
            />

            <ExtendStayModal
                open={extendModalVisible}
                target={extendTarget}
                isAdmin={userRole === "admin"}
                onClose={() => {
                    setExtendModalVisible(false);
                    setExtendTarget(null);
                }}
                onConfirm={confirmExtend}
            />

            <CheckInModal
                open={checkInModalVisible}
                target={checkInTarget}
                isAdmin={userRole === "admin"}
                onClose={() => {
                    setCheckInModalVisible(false);
                    setCheckInTarget(null);
                }}
                onConfirm={confirmCheckIn}
            />

            <AlertDialog
                open={!!prompt}
                onOpenChange={(open) => {
                    if (!open && !promptBusy) setPrompt(null);
                }}
            >
                <AlertDialogContent className="rounded-xl ring-0 outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 sm:max-w-md">
                    <AlertDialogHeader>
                        <AlertDialogTitle>{prompt?.title}</AlertDialogTitle>
                        {prompt?.content && (
                            <AlertDialogDescription asChild>
                                <div className="text-sm text-muted-foreground">
                                    {prompt.content}
                                </div>
                            </AlertDialogDescription>
                        )}
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        {prompt?.kind === "confirm" && (
                            <AlertDialogCancel disabled={promptBusy}>
                                {prompt?.cancelText ?? "Cancel"}
                            </AlertDialogCancel>
                        )}
                        <AlertDialogAction
                            disabled={promptBusy}
                            className={
                                prompt?.danger
                                    ? "bg-red-600 text-white hover:bg-red-700"
                                    : "bg-emerald-600 text-white hover:bg-emerald-700"
                            }
                            onClick={async (e) => {
                                e.preventDefault();
                                if (promptBusy) return;
                                setPromptBusy(true);
                                try {
                                    await prompt?.onOk?.();
                                } finally {
                                    setPromptBusy(false);
                                    setPrompt(null);
                                }
                            }}
                        >
                            {promptBusy && (
                                <Loader2 className="size-4 animate-spin" />
                            )}
                            {prompt?.okText ?? "Proceed"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}