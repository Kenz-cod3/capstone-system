import { useEffect, useState, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import {
    useQuery,
    useQueryClient,
    keepPreviousData,
} from "@tanstack/react-query";
import debounce from "lodash/debounce";
import {
    MoreOutlined,
    DeleteOutlined,
    CheckCircleOutlined,
    SearchOutlined,
    HomeOutlined,
    DollarOutlined,
    TeamOutlined,
    CalendarOutlined as CalendarIcon,
    CheckOutlined,
    CloseCircleOutlined,
    SyncOutlined,
    CopyOutlined,
    FilterOutlined,
    HistoryOutlined,
    WarningOutlined,
    FileTextOutlined,
} from "@ant-design/icons";
import {
    Table,
    Input,
    Button,
    message,
    Modal,
    Tag,
    Dropdown,
    Alert,
    Typography,
    Card,
    Row,
    Col,
    Avatar,
    Popover,
} from "antd";
import type { MenuProps } from "antd";
import api from "@/services/api";
import { useLocation, useNavigate, useNavigationType } from "react-router-dom";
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
const { Title, Text } = Typography;

// Dapat pareho ng LATE_CHECKOUT_GRACE_MINUTES sa BookedRoomController
const LATE_CHECKOUT_GRACE_MINUTES = 60;

const MINT_GREEN = "#10b981";
const MINT_GREEN_LIGHT = "#d1fae5";
const MINT_GREEN_BG = "#ecfdf5";
const MINT_GREEN_HOVER = "#059669";
const MINT_GREEN_DARK = "#065f46";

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
    const [status, setStatus] = useState<"loading" | "loaded" | "error">(
        src ? "loading" : "error",
    );
    const imgRef = useRef<HTMLImageElement>(null);

    useEffect(() => {
        if (!src) {
            setStatus("error");
            return;
        }
        if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
            setStatus("loaded");
        } else {
            setStatus("loading");
        }
    }, [src]);

    if (!src || status === "error") {
        return (
            <Avatar
                style={{
                    backgroundColor: MINT_GREEN_LIGHT,
                    color: MINT_GREEN,
                    fontSize: "10px",
                    fontWeight: 600,
                    flexShrink: 0,
                }}
                size={size}
            >
                {initials || "G"}
            </Avatar>
        );
    }

    return (
        <div
            style={{
                position: "relative",
                width: size,
                height: size,
                flexShrink: 0,
            }}
        >
            {status === "loading" && (
                <div
                    className="avatar-skeleton"
                    style={{ width: size, height: size }}
                />
            )}
            <img
                ref={imgRef}
                src={src}
                alt=""
                onLoad={() => setStatus("loaded")}
                onError={() => setStatus("error")}
                style={{
                    width: size,
                    height: size,
                    borderRadius: "50%",
                    objectFit: "cover",
                    display: status === "loaded" ? "block" : "none",
                }}
            />
        </div>
    );
}

export default function Bookings() {
    const location = useLocation();
    const navigate = useNavigate();
    const navigationType = useNavigationType();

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

    const tabContainerRef = useRef<HTMLDivElement>(null);
    const activeTabRef = useRef<HTMLButtonElement>(null);
    const [indicatorStyle, setIndicatorStyle] = useState<{
        left: number;
        width: number;
    }>({ left: 0, width: 0 });

    useEffect(() => {
        setCurrentPage(1);
        setSearchText("");
        setFilterStatus("all");
        setFilterPaymentStatus("all");
        closeAllMenus();
    }, [activeTab]);

    // close the row-click popup when clicking outside of it
    useEffect(() => {
        if (!rowMenuOpen) return;

        const handleOutside = (e: MouseEvent) => {
            const t = e.target as HTMLElement;
            // ignore clicks inside the popup (and its submenus like Check Out > Room 101)
            if (
                t.closest(
                    ".row-click-dropdown, .ant-dropdown-menu-submenu, .ant-dropdown-menu-submenu-popup",
                )
            ) {
                return;
            }
            setRowMenuOpen(false);
            setRowMenuRecord(null);
            setActiveRowKey(null);
        };

        document.addEventListener("mousedown", handleOutside);
        return () => document.removeEventListener("mousedown", handleOutside);
    }, [rowMenuOpen]);

    useEffect(() => {
        if (activeTabRef.current && tabContainerRef.current) {
            const tabRect = activeTabRef.current.getBoundingClientRect();
            const containerRect =
                tabContainerRef.current.getBoundingClientRect();
            setIndicatorStyle({
                left: tabRect.left - containerRect.left,
                width: tabRect.width,
            });
        }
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
                <Text style={{ fontSize: "11px" }}>
                    You are about to perform an override action:{" "}
                    <strong>{actionName}</strong>
                </Text>
                {requiresReason && (
                    <div style={{ marginTop: 14 }}>
                        <Text style={{ fontSize: "11px" }}>
                            Reason for override (optional):
                        </Text>
                        <Input.TextArea
                            rows={3}
                            placeholder="Enter reason for this override action..."
                            onChange={(e) => (reason = e.target.value)}
                            style={{ marginTop: 6, fontSize: "11px" }}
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
                    <Input.TextArea
                        rows={3}
                        placeholder="Enter reason..."
                        onChange={(e) => (overrideReason = e.target.value)}
                        style={{ fontSize: "11px" }}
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
                    icon: <WarningOutlined style={{ color: "#faad14" }} />,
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
                            <Text type="danger" strong>
                                This action will mark the payment as refunded in
                                the system. Please ensure the guest has already
                                received the refund before proceeding.
                            </Text>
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
                    <Text type="danger" style={{ fontSize: "11px" }}>
                        ⚠️ This action cannot be undone!
                    </Text>
                    <br />
                    <Text style={{ fontSize: "11px" }}>
                        Are you sure you want to permanently delete this
                        booking?
                    </Text>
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

    const getActionMenu = (
        record: BookingRow,
        type: string,
        includeGoToDetails = false,
    ): MenuProps => {
        const items: MenuProps["items"] = [];

        if (includeGoToDetails) {
            items.push({
                key: "go_to_details",
                label: (
                    <span>
                        <FileTextOutlined style={{ marginRight: 8 }} />
                        Go to Details
                    </span>
                ),
                onClick: () => goToDetails(record),
            });
            items.push({ type: "divider" });
        }

        if (type === "active") {
            if (record.status === "pending") {
                const isPaid = record.payments?.[0]?.payment_status === "paid";

                items.push(
                    {
                        key: "confirm",
                        label: isPaid ? "Confirm" : "Confirm (payment pending)",
                        disabled: !isPaid,
                        onClick: () =>
                            isPaid &&
                            handleUpdateStatus(
                                record.booked_room_id,
                                "confirmed",
                                "Confirm Booking",
                            ),
                    },
                    {
                        key: "cancel",
                        label: "Cancel Booking",
                        danger: true,
                        onClick: () =>
                            handleUpdateStatus(
                                record.booked_room_id,
                                "cancelled",
                                "Cancel Booking",
                            ),
                    },
                );
            }

            if (record.status === "confirmed") {
                items.push(
                    {
                        key: "checkin",
                        label: "Check In",
                        onClick: () => handleCheckInAction(record),
                    },
                    {
                        key: "cancel",
                        label: "Cancel Booking",
                        danger: true,
                        onClick: () =>
                            handleUpdateStatus(
                                record.booked_room_id,
                                "cancelled",
                                "Cancel Booking",
                            ),
                    },
                );
            }

            const groupedRooms = (record as any)._groupedRooms as
                | BookingRow[]
                | undefined;
            const isGroupedMultiRoom =
                groupMode === "booking" && (groupedRooms?.length ?? 0) > 1;

            if (isGroupedMultiRoom) {
                const checkedInRooms = groupedRooms!.filter(
                    (r) => r.status === "checked_in",
                );

                if (checkedInRooms.length > 0) {
                    items.push({
                        key: "checkout-group",
                        label: "Check Out",
                        children: checkedInRooms.map((r) => ({
                            key: `checkout-${r.booked_room_id}`,
                            label: `Room ${
                                r.room?.room_number ?? r.booked_room_id
                            }`,
                            onClick: () => handleCheckoutAction(r),
                        })),
                    });

                    items.push({
                        key: "addons-group",
                        label: "Add-ons",
                        children: checkedInRooms.map((r) => ({
                            key: `addons-${r.booked_room_id}`,
                            label: `Room ${
                                r.room?.room_number ?? r.booked_room_id
                            }`,
                            onClick: () => handleAddOns(r),
                        })),
                    });
                }
            } else if (record.status === "checked_in") {
                items.push(
                    {
                        key: "checkout",
                        label: "Check Out",
                        onClick: () => handleCheckoutAction(record),
                    },
                    {
                        key: "extend",
                        label: "Extend Stay",
                        onClick: () => handleExtend(record),
                    },
                    {
                        key: "addons",
                        label: "Add-ons",
                        onClick: () => handleAddOns(record),
                    },
                    {
                        key: "refund",
                        label: "Refund Room",
                        danger: true,
                        onClick: () => handleRefund(record),
                    },
                );
            }

            if (
                ["pending", "confirmed", "checked_in"].includes(record.status)
            ) {
                items.push({
                    key: "add_room",
                    label: "Add Room",
                    onClick: () => handleAddRoom(record),
                });
            }

            if (record.status === "cancelled") {
                items.push({
                    key: "refund",
                    label: "Refund Room",
                    danger: true,
                    onClick: () => handleRefund(record),
                });
            }

            if (userRole?.toLowerCase() === "admin") {
                items.push({
                    key: "trash",
                    label: "Move to Trash",
                    danger: true,
                    onClick: () => handleDeleteAction(record),
                });
            }
        } else if (type === "history") {
            if (userRole?.toLowerCase() === "admin") {
                items.push({
                    key: "trash",
                    label: "Move to Trash",
                    danger: true,
                    onClick: () => handleDeleteAction(record),
                });
            }
        } else if (type === "trash") {
            items.push(
                {
                    key: "restore",
                    label: "Restore",
                    onClick: () => {
                        if (userRole === "staff") {
                            Modal.warning({
                                title: "Access Restricted",
                                content:
                                    "Only administrators can restore bookings.",
                                okText: "OK",
                                centered: true,
                            });
                            return;
                        }
                        runBusy(() => handleRestore(record));
                    },
                },
                {
                    key: "delete",
                    label: "Delete Forever",
                    danger: true,
                    onClick: () => {
                        if (userRole === "staff") {
                            Modal.warning({
                                title: "Access Restricted",
                                content:
                                    "Only administrators can permanently delete bookings.",
                                okText: "OK",
                                centered: true,
                            });
                            return;
                        }
                        handleForceDelete(record);
                    },
                },
            );
        }

        return { items };
    };

    const columns = [
        {
            title: (
                <span
                    style={{
                        fontSize: "10px",
                        fontWeight: 600,
                        color: "#64748b",
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                    }}
                >
                    Booking Reference
                </span>
            ),
            key: "booking_id",
            width: "14%",
            render: (_: any, record: BookingRow) => (
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <div>
                        <Text
                            strong
                            style={{ fontSize: "12px", color: "#0f172a" }}
                        >
                            {record.booking_reference}
                        </Text>
                        <br />
                        <Text type="secondary" style={{ fontSize: "8.5px" }}>
                            Booked on{" "}
                            {formatDate(
                                record.created_at || record.check_in_date,
                            )}
                        </Text>
                    </div>
                    <Button
                        type="text"
                        size="small"
                        icon={
                            <CopyOutlined
                                style={{ fontSize: "12px", color: "#94a3b8" }}
                            />
                        }
                        onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            copyToClipboard(record.booking_reference);
                        }}
                        onMouseDown={(e) => e.stopPropagation()}
                        style={{ padding: "2px 4px", height: "auto" }}
                    />
                </div>
            ),
        },
        {
            title: (
                <span
                    style={{
                        fontSize: "10px",
                        fontWeight: 600,
                        color: "#64748b",
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                    }}
                >
                    Guest
                </span>
            ),
            key: "guest",
            width: "16%",
            render: (_: any, record: BookingRow) => {
                const name = getGuestName(record);
                const initials = name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .toUpperCase()
                    .slice(0, 2);
                let phone: string | undefined;
                const avatarUrl = record.user?.avatar_url || undefined;

                if (record.user) {
                    phone = record.user.contact_number;
                } else if (record.walk_in_guest) {
                    phone = record.walk_in_guest.contact_number;
                }

                return (
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                        }}
                    >
                        <GuestAvatar
                            src={avatarUrl}
                            initials={initials}
                            size={28}
                        />
                        <div>
                            <Text
                                strong
                                style={{ fontSize: "11px", color: "#0f172a" }}
                            >
                                {name}
                            </Text>
                            {phone && (
                                <div
                                    style={{
                                        fontSize: "8.5px",
                                        color: "#64748b",
                                    }}
                                >
                                    {phone}
                                </div>
                            )}
                        </div>
                    </div>
                );
            },
        },
        {
            title: (
                <span
                    style={{
                        fontSize: "10px",
                        fontWeight: 600,
                        color: "#64748b",
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                    }}
                >
                    Room
                </span>
            ),
            key: "room",
            width: "8%",
            render: (_: any, record: BookingRow) => (
                <div>
                    <Text strong style={{ fontSize: "12px", color: "#0f172a" }}>
                        {record.room?.room_number ?? "N/A"}
                    </Text>
                    <br />
                    <Text type="secondary" style={{ fontSize: "8.5px" }}>
                        {record.room?.room_type?.type_name || "-"}
                    </Text>
                </div>
            ),
        },
        {
            title: (
                <span
                    style={{
                        fontSize: "10px",
                        fontWeight: 600,
                        color: "#64748b",
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                    }}
                >
                    Status
                </span>
            ),
            key: "status",
            width: "13%",
            render: (_: any, record: BookingRow) => {
                const statusMap: Record<
                    string,
                    {
                        color: string;
                        bg: string;
                        label: string;
                        icon: React.ReactNode;
                    }
                > = {
                    pending: {
                        color: "#faad14",
                        bg: "#fff7e6",
                        label: "PENDING",
                        icon: <SyncOutlined style={{ fontSize: "10px" }} />,
                    },
                    confirmed: {
                        color: MINT_GREEN,
                        bg: MINT_GREEN_BG,
                        label: "CONFIRMED",
                        icon: <CheckOutlined style={{ fontSize: "10px" }} />,
                    },
                    checked_in: {
                        color: "#1890ff",
                        bg: "#e6f7ff",
                        label: "CHECKED IN",
                        icon: (
                            <CheckCircleOutlined style={{ fontSize: "10px" }} />
                        ),
                    },
                    checked_out: {
                        color: "#8c8c8c",
                        bg: "#f5f5f5",
                        label: "CHECKED OUT",
                        icon: <CheckOutlined style={{ fontSize: "10px" }} />,
                    },
                    cancelled: {
                        color: "#ff4d4f",
                        bg: "#fff1f0",
                        label: "CANCELLED",
                        icon: (
                            <CloseCircleOutlined style={{ fontSize: "10px" }} />
                        ),
                    },
                    refunded: {
                        color: "#722ed1",
                        bg: "#f9f0ff",
                        label: "REFUNDED",
                        icon: <CheckOutlined style={{ fontSize: "10px" }} />,
                    },
                };
                const defaultStatus = {
                    color: "#faad14",
                    bg: "#fff7e6",
                    label: "PENDING",
                    icon: <SyncOutlined style={{ fontSize: "10px" }} />,
                };
                const status =
                    statusMap[record.status as string] || defaultStatus;
                return (
                    <div
                        style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                            padding: "6px 10px",
                            borderRadius: "4px",
                            backgroundColor: status.bg,
                            color: status.color,
                            fontSize: "8.5px",
                            fontWeight: 600,
                            letterSpacing: "0.5px",
                        }}
                    >
                        {status.icon}
                        {status.label}
                    </div>
                );
            },
        },
        {
            title: (
                <span
                    style={{
                        fontSize: "10px",
                        fontWeight: 600,
                        color: "#64748b",
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                    }}
                >
                    Stay Type
                </span>
            ),
            key: "stay_type",
            width: "10%",
            render: (_: any, record: BookingRow) => {
                const type = record.room?.pivot?.stay_type ?? record.stay_type;
                const isWalkIn = record.booking_type === "walk_in";
                return (
                    <div>
                        <Tag
                            color={type === "short_stay" ? "purple" : "cyan"}
                            style={{
                                fontSize: "8.5px",
                                borderRadius: "3px",
                                padding: "1px 8px",
                                margin: 0,
                                lineHeight: 1.5,
                            }}
                        >
                            {type === "short_stay" ? "Short Stay" : "Overnight"}
                        </Tag>
                        <br />
                        <Text type="secondary" style={{ fontSize: "8.5px" }}>
                            {isWalkIn ? "Walk-in" : "Online"}
                        </Text>
                    </div>
                );
            },
        },
        {
            title: (
                <span
                    style={{
                        fontSize: "10px",
                        fontWeight: 600,
                        color: "#64748b",
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                    }}
                >
                    Check In
                </span>
            ),
            key: "check_in",
            width: "10%",
            render: (_: any, record: BookingRow) => {
                const d = getCheckInDisplay(record);
                return (
                    <div>
                        {record.status === "pending" && (
                            <Text
                                type="secondary"
                                style={{
                                    fontSize: "8px",
                                    textTransform: "uppercase",
                                    letterSpacing: "0.3px",
                                    display: "block",
                                    marginBottom: 2,
                                }}
                            >
                                {d.label}
                            </Text>
                        )}
                        <Text style={{ fontSize: "11px", color: "#0f172a" }}>
                            {d.date}
                        </Text>
                        <br />
                        <Text type="secondary" style={{ fontSize: "8.5px" }}>
                            {d.time}
                        </Text>
                    </div>
                );
            },
        },
        {
            title: (
                <span
                    style={{
                        fontSize: "10px",
                        fontWeight: 600,
                        color: "#64748b",
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                    }}
                >
                    Check Out
                </span>
            ),
            key: "check_out",
            width: "10%",
            render: (_: any, record: BookingRow) => {
                const d = getCheckOutDisplay(record);
                return (
                    <div>
                        {d.date !== "-" && (
                            <Text
                                type="secondary"
                                style={{
                                    fontSize: "8px",
                                    textTransform: "uppercase",
                                    letterSpacing: "0.3px",
                                    display: "block",
                                    marginBottom: 2,
                                }}
                            >
                                {d.label}
                            </Text>
                        )}
                        <Text style={{ fontSize: "11px", color: "#0f172a" }}>
                            {d.date}
                        </Text>
                        <br />
                        <Text type="secondary" style={{ fontSize: "8.5px" }}>
                            {d.time}
                        </Text>
                    </div>
                );
            },
        },
        {
            title: (
                <span
                    style={{
                        fontSize: "10px",
                        fontWeight: 600,
                        color: "#64748b",
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                    }}
                >
                    Payment
                </span>
            ),
            key: "payment",
            width: "8%",
            render: (_: any, record: BookingRow) => {
                const payment =
                    record.payments?.find((p) => p.payment_status === "paid") ??
                    record.payments?.[0];

                const status = payment?.payment_status ?? "pending";
                const color = status === "paid" ? "green" : "orange";
                const icon =
                    status === "paid" ? (
                        <CheckCircleOutlined style={{ fontSize: "10px" }} />
                    ) : (
                        <SyncOutlined style={{ fontSize: "10px" }} />
                    );
                return (
                    <Tag
                        color={color}
                        style={{
                            fontSize: "8.5px",
                            borderRadius: "3px",
                            padding: "1px 10px",
                            fontWeight: 500,
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                        }}
                    >
                        {icon}
                        {status.toUpperCase()}
                    </Tag>
                );
            },
        },
        {
            title: (
                <span
                    style={{
                        fontSize: "10px",
                        fontWeight: 600,
                        color: "#64748b",
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                    }}
                >
                    Amount
                </span>
            ),
            key: "amount",
            width: "8%",
            render: (_: any, record: BookingRow) => {
                const addOnTotal =
                    record.booking_add_ons?.reduce(
                        (sum, addon) => sum + Number(addon.subtotal ?? 0),
                        0,
                    ) ?? 0;
                const total = Number(record.subtotal) + addOnTotal;
                const earlyFee = Number(record.early_checkin_fee ?? 0);
                return (
                    <div>
                        <Text
                            strong
                            style={{
                                color: MINT_GREEN,
                                fontSize: "12px",
                                fontWeight: 700,
                            }}
                        >
                            ₱
                            {total.toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                            })}
                        </Text>
                        {earlyFee > 0 && (
                            <div
                                style={{
                                    fontSize: "8.5px",
                                    color: "#0e7490",
                                    marginTop: 2,
                                }}
                            >
                                incl. ₱
                                {earlyFee.toLocaleString(undefined, {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2,
                                })}{" "}
                                early fee
                            </div>
                        )}
                    </div>
                );
            },
        },
        {
            title: (
                <span
                    style={{
                        fontSize: "10px",
                        fontWeight: 600,
                        color: "#64748b",
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                    }}
                >
                    Action
                </span>
            ),
            key: "action",
            width: "6%",
            align: "center" as const,
            render: (_: any, record: BookingRow) => {
                const key = getRowKey(record);
                return (
                    <div onClick={(e) => e.stopPropagation()}>
                        <Dropdown
                            menu={getActionMenu(record, activeTab, true)}
                            trigger={["click"]}
                            open={dotsMenuKey === key}
                            onOpenChange={(open) => {
                                if (open) {
                                    // close the row-click popup first
                                    setRowMenuOpen(false);
                                    setRowMenuRecord(null);
                                    setDotsMenuKey(key);
                                    setActiveRowKey(key);
                                } else {
                                    setDotsMenuKey((cur) =>
                                        cur === key ? null : cur,
                                    );
                                    setActiveRowKey((cur) =>
                                        cur === key ? null : cur,
                                    );
                                }
                            }}
                        >
                            <Button
                                type="text"
                                icon={<MoreOutlined />}
                                size="small"
                                style={{ fontSize: "14px" }}
                            />
                        </Dropdown>
                    </div>
                );
            },
        },
    ];

    // ----------------------------------------------------------------
    // Row click -> action dropdown aligned at cursor + row highlight
    // Double click -> go straight to details
    // ----------------------------------------------------------------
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
                    target.closest(".ant-dropdown-trigger") ||
                    target.closest(".anticon-copy")
                ) {
                    return;
                }

                // close any open 3-dot menu before opening the row popup
                setDotsMenuKey(null);

                const opensUpward = e.clientY > window.innerHeight * 0.6;
                setRowMenuPlacement(opensUpward ? "topLeft" : "bottomLeft");

                setRowMenuRecord(record);
                setRowMenuPos({ x: e.clientX, y: e.clientY });
                setRowMenuOpen(true);

                // Highlight the clicked row (use the rowKey value)
                setActiveRowKey(getRowKey(record));
            },
            onDoubleClick: () => {
                closeAllMenus();
                goToDetails(record);
            },
            className:
                overdueDays >= 3
                    ? "critical-overdue-row"
                    : overdueDays >= 1
                      ? "warning-overdue-row"
                      : "clickable-row",
        };
    };

    // Row class name: adds the highlight when this row is the active one
    const getRowClassName = (record: BookingRow): string =>
        activeRowKey === getRowKey(record) ? "row-active-highlight" : "";

    const renderTable = () => (
        <Table<BookingRow>
            className="premium-table"
            columns={columns}
            dataSource={groupMode === "booking" ? groupedTableData : tableData}
            rowKey={(record) =>
                groupMode === "booking"
                    ? record.booking_reference || record.booked_room_id
                    : record.booked_room_id
            }
            rowClassName={getRowClassName}
            loading={bookingQuery.isLoading}
            size="middle"
            bordered={false}
            pagination={false}
            onRow={rowProps}
            expandable={
                groupMode === "booking"
                    ? {
                          rowExpandable: (record: any) =>
                              (record._groupedRooms?.length ?? 0) > 1,
                          expandedRowRender: (record: any) => (
                              <div style={{ padding: "4px 0" }}>
                                  {record._groupedRooms.map((r: BookingRow) => (
                                      <div
                                          key={r.booked_room_id}
                                          style={{
                                              display: "flex",
                                              justifyContent: "space-between",
                                              fontSize: 11,
                                              padding: "4px 8px",
                                          }}
                                      >
                                          <span>
                                              Room {r.room?.room_number} (
                                              {r.room?.room_type?.type_name})
                                          </span>
                                          <span>
                                              ₱
                                              {Number(
                                                  r.subtotal,
                                              ).toLocaleString(undefined, {
                                                  minimumFractionDigits: 2,
                                              })}
                                          </span>
                                      </div>
                                  ))}
                              </div>
                          ),
                      }
                    : undefined
            }
        />
    );

    const renderPagination = () => {
        const totalPages = Math.ceil(totalRows / pageSize) || 1;

        return (
            <div
                style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginTop: 14,
                    flexWrap: "wrap",
                    gap: 12,
                    padding: "8px 0",
                }}
            >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <Button
                        size="small"
                        disabled={currentPage === 1 || bookingQuery.isLoading}
                        onClick={() =>
                            setCurrentPage((prev: number) => prev - 1)
                        }
                        style={{ borderRadius: "6px", fontSize: "10px" }}
                    >
                        Prev
                    </Button>

                    <Text style={{ fontSize: "10px" }}>
                        Page {currentPage} of {totalPages}
                    </Text>

                    <Button
                        size="small"
                        disabled={
                            currentPage >= totalPages || bookingQuery.isLoading
                        }
                        onClick={() =>
                            setCurrentPage((prev: number) => prev + 1)
                        }
                        style={{ borderRadius: "6px", fontSize: "10px" }}
                    >
                        Next
                    </Button>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <Text style={{ fontSize: "10px" }}>Total: {totalRows}</Text>

                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 4,
                        }}
                    >
                        <Text style={{ fontSize: "10px" }}>Rows:</Text>
                        <select
                            value={pageSize}
                            onChange={(e) => {
                                setPageSize(Number(e.target.value));
                                setCurrentPage(1);
                            }}
                            style={{
                                padding: "4px 10px",
                                borderRadius: "6px",
                                border: "1px solid #e5e7eb",
                                fontSize: "10px",
                                backgroundColor: "white",
                                cursor: "pointer",
                                outline: "none",
                            }}
                        >
                            <option value={10}>10</option>
                            <option value={20}>20</option>
                            <option value={50}>50</option>
                            <option value={100}>100</option>
                        </select>
                        <Text style={{ fontSize: "10px" }}>/ page</Text>
                    </div>
                </div>
            </div>
        );
    };

    const renderStats = () => (
        <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
            <Col xs={24} sm={12} lg={6}>
                <Card
                    style={{
                        borderRadius: "10px",
                        border: "1px solid #e8edf2",
                        boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
                    }}
                >
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                        }}
                    >
                        <div
                            style={{
                                width: 36,
                                height: 36,
                                borderRadius: "8px",
                                backgroundColor: MINT_GREEN_BG,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                flexShrink: 0,
                            }}
                        >
                            <HomeOutlined
                                style={{ fontSize: 16, color: MINT_GREEN }}
                            />
                        </div>
                        <div>
                            <Text
                                type="secondary"
                                style={{
                                    fontSize: "10px",
                                    letterSpacing: "0.3px",
                                    textTransform: "uppercase",
                                }}
                            >
                                Total Active
                            </Text>
                            <div
                                style={{
                                    fontSize: "18px",
                                    fontWeight: 700,
                                    color: "#0f172a",
                                    lineHeight: 1.2,
                                }}
                            >
                                {stats.totalActive}
                            </div>
                            <Text
                                type="secondary"
                                style={{ fontSize: "8.5px" }}
                            >
                                Currently active reservations
                            </Text>
                        </div>
                    </div>
                </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
                <Card
                    style={{
                        borderRadius: "10px",
                        border: "1px solid #e8edf2",
                        boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
                    }}
                >
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                        }}
                    >
                        <div
                            style={{
                                width: 36,
                                height: 36,
                                borderRadius: "8px",
                                backgroundColor: MINT_GREEN_BG,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                flexShrink: 0,
                            }}
                        >
                            <TeamOutlined
                                style={{ fontSize: 16, color: MINT_GREEN }}
                            />
                        </div>
                        <div>
                            <Text
                                type="secondary"
                                style={{
                                    fontSize: "10px",
                                    letterSpacing: "0.3px",
                                    textTransform: "uppercase",
                                }}
                            >
                                Checked In
                            </Text>
                            <div
                                style={{
                                    fontSize: "18px",
                                    fontWeight: 700,
                                    color: "#0f172a",
                                    lineHeight: 1.2,
                                }}
                            >
                                {stats.checkedIn}
                            </div>
                            <Text
                                type="secondary"
                                style={{ fontSize: "8.5px" }}
                            >
                                Guests currently staying
                            </Text>
                        </div>
                    </div>
                </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
                <Card
                    style={{
                        borderRadius: "10px",
                        border: "1px solid #e8edf2",
                        boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
                    }}
                >
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                        }}
                    >
                        <div
                            style={{
                                width: 36,
                                height: 36,
                                borderRadius: "8px",
                                backgroundColor: MINT_GREEN_BG,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                flexShrink: 0,
                            }}
                        >
                            <CalendarIcon
                                style={{ fontSize: 16, color: MINT_GREEN }}
                            />
                        </div>
                        <div>
                            <Text
                                type="secondary"
                                style={{
                                    fontSize: "10px",
                                    letterSpacing: "0.3px",
                                    textTransform: "uppercase",
                                }}
                            >
                                Upcoming
                            </Text>
                            <div
                                style={{
                                    fontSize: "18px",
                                    fontWeight: 700,
                                    color: "#0f172a",
                                    lineHeight: 1.2,
                                }}
                            >
                                {stats.upcoming}
                            </div>
                            <Text
                                type="secondary"
                                style={{ fontSize: "8.5px" }}
                            >
                                Arriving today or later
                            </Text>
                        </div>
                    </div>
                </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
                <Card
                    style={{
                        borderRadius: "10px",
                        border: "1px solid #e8edf2",
                        boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
                    }}
                >
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                        }}
                    >
                        <div
                            style={{
                                width: 36,
                                height: 36,
                                borderRadius: "8px",
                                backgroundColor: MINT_GREEN_BG,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                flexShrink: 0,
                            }}
                        >
                            <DollarOutlined
                                style={{ fontSize: 16, color: MINT_GREEN }}
                            />
                        </div>
                        <div>
                            <Text
                                type="secondary"
                                style={{
                                    fontSize: "10px",
                                    letterSpacing: "0.3px",
                                    textTransform: "uppercase",
                                }}
                            >
                                Total Revenue
                            </Text>
                            <div
                                style={{
                                    fontSize: "16px",
                                    fontWeight: 700,
                                    color: "#0f172a",
                                    lineHeight: 1.2,
                                }}
                            >
                                ₱{stats.totalRevenue.toLocaleString()}
                            </div>
                            <Text
                                type="secondary"
                                style={{ fontSize: "8.5px" }}
                            >
                                From active bookings
                            </Text>
                        </div>
                    </div>
                </Card>
            </Col>
        </Row>
    );

    const renderFilterContent = () => {
        const filterOptions = getFilterOptions();

        if (filterOptions.type === "both") {
            return (
                <div style={{ minWidth: 200 }}>
                    <div
                        style={{
                            padding: "8px 0 4px 0",
                            fontWeight: 600,
                            fontSize: "11px",
                            color: "#64748b",
                        }}
                    >
                        Booking Status
                    </div>
                    {filterOptions.statusOptions.map((option) => (
                        <div
                            key={option.value}
                            className={`filter-option ${filterStatus === option.value ? "active" : ""}`}
                            onClick={() => {
                                setFilterStatus(option.value);
                                setFilterPopoverOpen(false);
                            }}
                        >
                            {option.label}
                        </div>
                    ))}

                    <div
                        style={{
                            padding: "8px 0 4px 0",
                            marginTop: 8,
                            fontWeight: 600,
                            fontSize: "11px",
                            color: "#64748b",
                            borderTop: "1px solid #e8edf2",
                        }}
                    >
                        Payment Status
                    </div>
                    {filterOptions.paymentOptions.map((option) => (
                        <div
                            key={option.value}
                            className={`filter-option ${filterPaymentStatus === option.value ? "active" : ""}`}
                            onClick={() => {
                                setFilterPaymentStatus(option.value);
                                setFilterPopoverOpen(false);
                            }}
                        >
                            {option.label}
                        </div>
                    ))}
                </div>
            );
        }

        return (
            <div style={{ minWidth: 150 }}>
                {filterOptions.options.map((option) => (
                    <div
                        key={option.value}
                        className={`filter-option ${filterStatus === option.value ? "active" : ""}`}
                        onClick={() => {
                            setFilterStatus(option.value);
                            setFilterPopoverOpen(false);
                        }}
                    >
                        {option.label}
                    </div>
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

    const getCheckoutGuestName = (): string => {
        if (!checkoutRecord) return "-";
        return getGuestName(checkoutRecord);
    };

    const getCheckoutRoomNumber = (): string => {
        return checkoutRecord?.room?.room_number ?? "-";
    };

    return (
        <div
            key={location.key}
            className={`page-transition ${navigationType === "POP" ? "slide-ltr" : "slide-rtl"}`}
            style={{
                padding: "0 0 24px 0",
                background: "#f8fafc",
            }}
        >
            <style>
                {`
                        @keyframes slideInRTL {
                            from { transform: translateX(24px); opacity: 0; }
                            to   { transform: translateX(0);    opacity: 1; }
                        }
                        @keyframes slideInLTR {
                            from { transform: translateX(-24px); opacity: 0; }
                            to   { transform: translateX(0);     opacity: 1; }
                        }
                        .page-transition {
                            animation-duration: 0.28s;
                            animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
                            animation-fill-mode: backwards;
                        }
                        .page-transition.slide-rtl { animation-name: slideInRTL; }
                        .page-transition.slide-ltr { animation-name: slideInLTR; }

                        .clickable-row { cursor: pointer; transition: background 0.15s; }
                        .clickable-row:hover td { background: #f1f5f9 !important; }
                        
                        .selected-booking-row td { background: ${MINT_GREEN_BG} !important; }
                        .selected-booking-row:hover td { background: ${MINT_GREEN_LIGHT} !important; }
                        .selected-booking-row td:first-child { border-left: 3px solid ${MINT_GREEN} !important; }
                        .warning-overdue-row td:first-child { border-left: 3px solid #faad14 !important; }
                        .critical-overdue-row td:first-child { border-left: 3px solid #ff4d4f !important; }

                        /* Active row highlight while the action menu is open */
                        .premium-table .ant-table-tbody > tr.row-active-highlight > td {
                            background: ${MINT_GREEN_BG} !important;
                            box-shadow:
                                inset 0 2px 0 ${MINT_GREEN},
                                inset 0 -2px 0 ${MINT_GREEN} !important;
                            transition: background 0.15s ease, box-shadow 0.15s ease;
                        }
                        .premium-table .ant-table-tbody > tr.row-active-highlight > td:first-child {
                            box-shadow:
                                inset 2px 0 0 ${MINT_GREEN},
                                inset 0 2px 0 ${MINT_GREEN},
                                inset 0 -2px 0 ${MINT_GREEN} !important;
                            border-top-left-radius: 6px;
                            border-bottom-left-radius: 6px;
                        }
                        .premium-table .ant-table-tbody > tr.row-active-highlight > td:last-child {
                            box-shadow:
                                inset -2px 0 0 ${MINT_GREEN},
                                inset 0 2px 0 ${MINT_GREEN},
                                inset 0 -2px 0 ${MINT_GREEN} !important;
                            border-top-right-radius: 6px;
                            border-bottom-right-radius: 6px;
                        }
                        
                        .premium-table .ant-table {
                            background: white;
                            border-radius: 12px;
                            overflow: hidden;
                            box-shadow: 0 1px 2px rgba(0,0,0,0.04);
                        }
                        .premium-table .ant-table-thead > tr > th {
                            font-size: 10px !important;
                            font-weight: 600 !important;
                            padding: 10px 10px !important;
                            background-color: #fafbfc !important;
                            border-bottom: 1px solid #e8edf2 !important;
                            color: #64748b !important;
                            text-transform: uppercase;
                            letter-spacing: 0.5px;
                        }
                        .premium-table .ant-table-tbody > tr > td {
                            font-size: 11px !important;
                            padding: 10px 10px !important;
                            border-bottom: 1px solid #f1f5f9 !important;
                            color: #0f172a !important;
                            vertical-align: middle;
                        }
                        .premium-table .ant-table-tbody > tr:last-child > td {
                            border-bottom: none !important;
                        }
                        
                        .ant-card {
                            border-radius: 10px !important;
                        }
                        .ant-card-body {
                            padding: 14px !important;
                        }
                        .ant-card-head-title {
                            font-size: 11px !important;
                            font-weight: 600 !important;
                            color: #1e293b !important;
                        }
                        
                        .ant-descriptions-item-label {
                            font-size: 10px !important;
                            font-weight: 500 !important;
                            color: #64748b !important;
                        }
                        .ant-descriptions-item-content {
                            font-size: 11px !important;
                            color: #1e293b !important;
                        }
                        .ant-timeline-item-content {
                            font-size: 10px !important;
                        }
                        .ant-tag {
                            font-size: 10px !important;
                            border-radius: 4px !important;
                            padding: 2px 10px !important;
                        }
                        .ant-badge-status-text {
                            font-size: 11px !important;
                        }
                        .ant-btn {
                            font-size: 11px !important;
                            border-radius: 6px !important;
                        }
                        .ant-btn-primary {
                            background: ${MINT_GREEN} !important;
                            border-color: ${MINT_GREEN} !important;
                        }
                        .ant-btn-primary:hover {
                            background: ${MINT_GREEN_HOVER} !important;
                            border-color: ${MINT_GREEN_HOVER} !important;
                        }
                        .ant-modal-content {
                            border-radius: 12px !important;
                        }
                        .ant-modal-header {
                            border-radius: 12px 12px 0 0 !important;
                        }
                        
                        .ant-select-selector {
                            border-radius: 8px !important;
                            border-color: #e2e8f0 !important;
                            font-size: 11px !important;
                            height: 38px !important;
                        }
                        .ant-select-selection-item {
                            font-size: 11px !important;
                            line-height: 36px !important;
                        }
                        
                        /* shadcn-style tabs - sliding indicator */
                        .tabs-container {
                            position: relative;
                            display: flex;
                            gap: 4px;
                            padding: 4px;
                            background: #f1f5f9;
                            border-radius: 10px;
                            width: fit-content;
                        }
                        .tab-indicator {
                            position: absolute;
                            top: 4px;
                            bottom: 4px;
                            background: ${MINT_GREEN};
                            border-radius: 8px;
                            transition: left 0.3s cubic-bezier(0.4, 0, 0.2, 1), width 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                            box-shadow: 0 1px 3px rgba(16, 185, 129, 0.3);
                            z-index: 0;
                        }
                        .shadcn-tabs-trigger {
                            position: relative;
                            z-index: 1;
                            padding: 8px 18px;
                            font-size: 13px;
                            font-weight: 500;
                            color: #64748b;
                            background: transparent;
                            border: none;
                            border-radius: 8px;
                            cursor: pointer;
                            display: flex;
                            align-items: center;
                            gap: 8px;
                            transition: color 0.2s ease;
                            font-family: inherit;
                        }
                        .shadcn-tabs-trigger:hover {
                            color: #0f172a;
                        }
                        .shadcn-tabs-trigger.active {
                            color: #ffffff !important;
                            font-weight: 600;
                        }
                        .shadcn-tabs-trigger.active .anticon {
                            color: #ffffff !important;
                        }
                        .shadcn-tabs-content {
                            display: block;
                        }

                        /* Filter popover */
                        .filter-popover .ant-popover-inner {
                            border-radius: 10px;
                            padding: 8px;
                            min-width: 160px;
                        }
                        .filter-option {
                            padding: 6px 12px;
                            border-radius: 6px;
                            cursor: pointer;
                            font-size: 12px;
                            transition: all 0.15s ease;
                        }
                        .filter-option:hover {
                            background: #f1f5f9;
                        }
                        .filter-option.active {
                            background: ${MINT_GREEN_BG};
                            color: ${MINT_GREEN};
                            font-weight: 500;
                        }
                        .filter-option.active:hover {
                            background: ${MINT_GREEN_LIGHT};
                        }

                        .filter-btn {
                            border-radius: 8px !important;
                            border: 1px solid #e2e8f0 !important;
                            height: 38px !important;
                            display: flex !important;
                            align-items: center !important;
                            gap: 4px !important;
                            color: #64748b !important;
                            background: white !important;
                        }
                        .filter-btn:hover {
                            border-color: ${MINT_GREEN} !important;
                            color: ${MINT_GREEN} !important;
                        }
                        .filter-btn.active {
                            border-color: ${MINT_GREEN} !important;
                            color: white !important;
                            background: ${MINT_GREEN} !important;
                        }
                        .filter-btn.active:hover {
                            background: ${MINT_GREEN_HOVER} !important;
                            border-color: ${MINT_GREEN_HOVER} !important;
                        }
                        .filter-badge {
                            font-size: 8px;
                            background: white;
                            color: ${MINT_GREEN};
                            border-radius: 50%;
                            width: 16px;
                            height: 16px;
                            display: flex;
                            align-items: center;
                            justify-content: center;
                            font-weight: 600;
                        }
                        .filter-btn.active .filter-badge {
                            background: white;
                            color: ${MINT_GREEN};
                        }

                                               /* ===== Busy state for modals ===== */
                        .app-busy .ant-modal:not(.ant-modal-confirm) .ant-btn-primary {
                            pointer-events: none;
                            opacity: 0.75;
                        }
                        .app-busy .ant-modal:not(.ant-modal-confirm) .ant-btn-primary:not(.ant-btn-loading)::before {
                            content: "";
                            display: inline-block;
                            width: 14px;
                            height: 14px;
                            margin-right: 8px;
                            vertical-align: -2px;
                            flex-shrink: 0;
                            /* fading tail, cut into 8 bars arranged in a ring */
                            background: conic-gradient(from 0deg, transparent 0%, currentColor 100%);
                            -webkit-mask-image:
                                radial-gradient(circle, transparent 0 3px, #000 3px 7px, transparent 7px),
                                repeating-conic-gradient(#000 0 14deg, transparent 14deg 45deg);
                            -webkit-mask-composite: source-in;
                            mask-image:
                                radial-gradient(circle, transparent 0 3px, #000 3px 7px, transparent 7px),
                                repeating-conic-gradient(#000 0 14deg, transparent 14deg 45deg);
                            mask-composite: intersect;
                            animation: btnSpin 0.8s steps(8) infinite;
                        }
                         @keyframes btnSpin {
                            to { transform: rotate(360deg); }
                        }
                    /* hide antd's own spinner so only the bar spinner shows */
                        .app-busy .ant-modal:not(.ant-modal-confirm) .ant-btn-loading-icon {
                            display: none !important;
                        }
                        .app-busy .ant-modal:not(.ant-modal-confirm) .ant-btn-loading::before {
                            display: none !important;
                        }

                        /* lock closing: X button, outside click, Cancel */
                        .app-busy .ant-modal:not(.ant-modal-confirm) .ant-modal-close,
                        .app-busy .ant-modal:not(.ant-modal-confirm) .ant-btn:not(.ant-btn-primary) {
                            pointer-events: none;
                            opacity: 0.5;
                        }
                        .app-busy .ant-modal-wrap:has(.ant-modal:not(.ant-modal-confirm)) {
                            pointer-events: none;
                        }
                        .app-busy .ant-modal:not(.ant-modal-confirm) {
                            pointer-events: auto;
                        }

                        @keyframes barBounce {
                            0%, 100% { background-size: 3px 100%, 3px 40%, 3px 40%; }
                            33%      { background-size: 3px 40%, 3px 100%, 3px 40%; }
                            66%      { background-size: 3px 40%, 3px 40%, 3px 100%; }
                        }

                        .avatar-skeleton {
                            border-radius: 50%;
                            background: linear-gradient(90deg, #e2e8f0 25%, #f1f5f9 50%, #e2e8f0 75%);
                            background-size: 200% 100%;
                            animation: avatarShimmer 1.2s ease-in-out infinite;
                        }
                        @keyframes avatarShimmer {
                            0% { background-position: 200% 0; }
                            100% { background-position: -200% 0; }
                        }

                        /* Row-click action dropdown */
                        .row-click-dropdown .ant-dropdown-menu {
                            border-radius: 10px !important;
                            padding: 4px !important;
                            box-shadow: 0 6px 16px rgba(15, 23, 42, 0.12) !important;
                            border: 1px solid #e8edf2 !important;
                        }

                        @media (max-width: 768px) {
                            .ant-table { font-size: 10px; }
                            .ant-table-thead > tr > th { font-size: 9px !important; }
                            .ant-table-tbody > tr > td { font-size: 10px !important; }
                            .shadcn-tabs-trigger {
                                padding: 6px 12px;
                                font-size: 11px;
                            }
                            .tabs-container {
                                flex-wrap: wrap;
                                width: 100%;
                            }
                            .search-filter-wrapper {
                                flex-wrap: wrap;
                                width: 100%;
                            }
                        }
                    `}
            </style>

            <div
                style={{
                    padding: "16px 0 14px 0",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 12,
                }}
            >
                <div>
                    <Title
                        level={4}
                        style={{
                            margin: 0,
                            fontSize: "24px",
                            fontWeight: 700,
                            color: "#0f172a",
                        }}
                    >
                        Booking List
                    </Title>
                    <Text
                        type="secondary"
                        style={{ fontSize: "12px", color: "#64748b" }}
                    >
                        Manage and track all reservations
                    </Text>
                </div>
            </div>

            <div
                style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 12,
                }}
            >
                <div className="tabs-container" ref={tabContainerRef}>
                    <div
                        className="tab-indicator"
                        style={{
                            left: indicatorStyle.left,
                            width: indicatorStyle.width,
                        }}
                    />
                    <button
                        ref={activeTab === "active" ? activeTabRef : null}
                        className={`shadcn-tabs-trigger ${activeTab === "active" ? "active" : ""}`}
                        onClick={() => {
                            setActiveTab("active");
                            setCurrentPage(1);
                        }}
                    >
                        <CheckCircleOutlined style={{ fontSize: "14px" }} />
                        Overview
                    </button>
                    <button
                        ref={activeTab === "history" ? activeTabRef : null}
                        className={`shadcn-tabs-trigger ${activeTab === "history" ? "active" : ""}`}
                        onClick={() => {
                            setActiveTab("history");
                            setCurrentPage(1);
                        }}
                    >
                        <HistoryOutlined style={{ fontSize: "14px" }} />
                        History
                    </button>
                    <button
                        ref={activeTab === "trash" ? activeTabRef : null}
                        className={`shadcn-tabs-trigger ${activeTab === "trash" ? "active" : ""}`}
                        onClick={() => {
                            setActiveTab("trash");
                            setCurrentPage(1);
                        }}
                    >
                        <DeleteOutlined style={{ fontSize: "14px" }} />
                        Trash
                    </button>
                </div>

                <div
                    className="search-filter-wrapper"
                    style={{ display: "flex", alignItems: "center", gap: 10 }}
                >
                    <div
                        style={{
                            display: "flex",
                            border: "1px solid #e2e8f0",
                            borderRadius: 8,
                            overflow: "hidden",
                            height: 38,
                        }}
                    >
                        <button
                            onClick={() => setGroupMode("room")}
                            style={{
                                border: "none",
                                padding: "0 12px",
                                fontSize: 11,
                                cursor: "pointer",
                                background:
                                    groupMode === "room" ? MINT_GREEN : "white",
                                color:
                                    groupMode === "room" ? "white" : "#64748b",
                            }}
                        >
                            By Room
                        </button>
                        <button
                            onClick={() => setGroupMode("booking")}
                            style={{
                                border: "none",
                                padding: "0 12px",
                                fontSize: 11,
                                cursor: "pointer",
                                background:
                                    groupMode === "booking"
                                        ? MINT_GREEN
                                        : "white",
                                color:
                                    groupMode === "booking"
                                        ? "white"
                                        : "#64748b",
                            }}
                        >
                            By Booking
                        </button>
                    </div>
                    <Input
                        placeholder="Search by name, ID, or type..."
                        allowClear
                        value={searchInput}
                        onChange={(e) => {
                            const value = e.target.value;
                            setSearchInput(value);
                            debouncedSearch(value);
                        }}
                        prefix={
                            <SearchOutlined
                                style={{ color: "#94a3b8", fontSize: 14 }}
                            />
                        }
                        style={{
                            width: 280,
                            borderRadius: "8px",
                            border: "1px solid #e2e8f0",
                            fontSize: "11px",
                            height: 38,
                        }}
                    />
                    <Popover
                        content={renderFilterContent()}
                        trigger="click"
                        open={filterPopoverOpen}
                        onOpenChange={setFilterPopoverOpen}
                        placement="bottomRight"
                        overlayClassName="filter-popover"
                    >
                        <Button
                            className={`filter-btn ${filterStatus !== "all" || filterPaymentStatus !== "all" ? "active" : ""}`}
                            onClick={() =>
                                setFilterPopoverOpen(!filterPopoverOpen)
                            }
                            style={{
                                borderRadius: "8px",
                                border: "1px solid #e2e8f0",
                                height: 38,
                                display: "flex",
                                alignItems: "center",
                                gap: 4,
                                color:
                                    filterStatus !== "all" ||
                                    filterPaymentStatus !== "all"
                                        ? "white"
                                        : "#64748b",
                                borderColor:
                                    filterStatus !== "all" ||
                                    filterPaymentStatus !== "all"
                                        ? MINT_GREEN
                                        : "#e2e8f0",
                                background:
                                    filterStatus !== "all" ||
                                    filterPaymentStatus !== "all"
                                        ? MINT_GREEN
                                        : "white",
                            }}
                        >
                            <FilterOutlined style={{ fontSize: 14 }} />
                            {(filterStatus !== "all" ||
                                filterPaymentStatus !== "all") && (
                                <span className="filter-badge">
                                    {getFilterBadge()}
                                </span>
                            )}
                        </Button>
                    </Popover>
                </div>
            </div>

            <div className="shadcn-tabs-content" style={{ marginTop: 16 }}>
                {activeTab === "active" && (
                    <>
                        {renderStats()}
                        {renderTable()}
                        {renderPagination()}
                    </>
                )}
                {activeTab === "history" && (
                    <>
                        {renderTable()}
                        {renderPagination()}
                    </>
                )}
                {activeTab === "trash" && (
                    <>
                        {bookings.length > 0 && (
                            <Alert
                                message="Warning"
                                description="Items in trash will be permanently deleted. Use 'Delete Forever' with caution."
                                type="warning"
                                showIcon
                                closable
                                style={{
                                    marginBottom: 12,
                                    fontSize: "10px",
                                    borderRadius: "8px",
                                }}
                            />
                        )}
                        {renderTable()}
                        {renderPagination()}
                    </>
                )}
            </div>

            {rowMenuRecord &&
                createPortal(
                    <Dropdown
                        key={`${rowMenuPos.x}-${rowMenuPos.y}`}
                        open={rowMenuOpen}
                        onOpenChange={(open) => {
                            setRowMenuOpen(open);
                            if (!open) {
                                setRowMenuRecord(null);
                                setActiveRowKey(null);
                            }
                        }}
                        trigger={[]}
                        menu={getActionMenu(rowMenuRecord, activeTab, true)}
                        placement={rowMenuPlacement}
                        getPopupContainer={() => document.body}
                        overlayClassName="row-click-dropdown"
                        overlayStyle={{ marginTop: 0, marginBottom: 0 }}
                    >
                        <div
                            ref={anchorRef}
                            style={{
                                position: "fixed",
                                left: rowMenuPos.x,
                                top: rowMenuPos.y,
                                width: 1,
                                height: 1,
                                pointerEvents: "none",
                                zIndex: 1,
                            }}
                        />
                    </Dropdown>,
                    document.body,
                )}

            <Modal
                title="Check Out Guest"
                open={checkoutModalVisible}
                onCancel={() => {
                    if (busy) return;
                    setCheckoutModalVisible(false);
                    setCheckoutBookingId(undefined);
                }}
                closable={!busy}
                maskClosable={!busy}
                keyboard={!busy}
                centered
                width={450}
                footer={[
                    <Button
                        key="cancel"
                        disabled={busy}
                        onClick={() => {
                            setCheckoutModalVisible(false);
                            setCheckoutBookingId(undefined);
                        }}
                    >
                        Cancel
                    </Button>,
                    <Button
                        key="checkout"
                        type="primary"
                        style={{
                            background: MINT_GREEN,
                            borderColor: MINT_GREEN,
                        }}
                        disabled={!roomKeyReturned}
                        onClick={confirmCheckout}
                    >
                        {isCheckoutOverdue(checkoutRecord) &&
                        getLateCheckoutFee(checkoutRecord) > 0
                            ? "Continue to Payment"
                            : "Confirm Check Out"}
                    </Button>,
                ]}
            >
                <div style={{ padding: "8px 0" }}>
                    <div style={{ marginBottom: 14 }}>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                            Guest
                        </Text>
                        <div style={{ fontWeight: 600, fontSize: 14 }}>
                            {getCheckoutGuestName()}
                        </div>
                    </div>

                    <div style={{ marginBottom: 18 }}>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                            Room
                        </Text>
                        <div style={{ fontWeight: 600, fontSize: 14 }}>
                            {getCheckoutRoomNumber()}
                        </div>
                    </div>

                    {getLateCheckoutFee(checkoutRecord) > 0 && (
                        <Alert
                            type="warning"
                            showIcon
                            style={{ marginBottom: 18, borderRadius: 8 }}
                            message="Overdue Checkout"
                            description={
                                <div>
                                    <div style={{ marginBottom: 8 }}>
                                        Guest is{" "}
                                        <strong>
                                            {getLateHours(checkoutRecord)} hr(s)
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
                                    </div>
                                    <div style={{ fontSize: 11 }}>
                                        You'll be asked to collect payment next.
                                    </div>
                                </div>
                            }
                        />
                    )}

                    <div style={{ marginBottom: 18 }}>
                        <Text
                            strong
                            style={{ display: "block", marginBottom: 8 }}
                        >
                            Room Key Returned?
                        </Text>
                        <div style={{ display: "flex", gap: 20 }}>
                            <label>
                                <input
                                    type="radio"
                                    checked={roomKeyReturned === true}
                                    onChange={() => setRoomKeyReturned(true)}
                                />{" "}
                                Yes
                            </label>
                            <label>
                                <input
                                    type="radio"
                                    checked={roomKeyReturned === false}
                                    onChange={() => setRoomKeyReturned(false)}
                                />{" "}
                                No
                            </label>
                        </div>
                    </div>

                    <div>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                            Check-out time
                        </Text>
                        <div style={{ fontWeight: 600, fontSize: 14 }}>
                            {new Date().toLocaleTimeString("en-PH", {
                                hour: "2-digit",
                                minute: "2-digit",
                            })}
                        </div>
                    </div>
                </div>
            </Modal>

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
        </div>
    );
}
