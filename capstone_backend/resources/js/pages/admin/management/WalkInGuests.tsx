import { useEffect, useState } from "react";
import api from "@/services/api";
import {
    SearchOutlined,
    UserOutlined,
    PhoneOutlined,
    EnvironmentOutlined,
    ReloadOutlined,
    MoreOutlined,
    EyeOutlined,
    DeleteOutlined,
    TeamOutlined,
    CalendarOutlined,
    CloseOutlined,
    RiseOutlined,
} from "@ant-design/icons";

import {
    Table,
    Spin,
    message,
    Modal,
    Dropdown,
    Tooltip,
} from "antd";

import type { ColumnsType } from "antd/es/table";
import { format } from "date-fns";
import dayjs from "dayjs";

// ── Shared full-screen details modal (same one Online Guests uses) ──
import GuestDetailModal, {
    type GuestDetailsResponse,
    type User,
} from "@/components/AdminComponents/users/Guestdetailmodal";

/* ───────────────────────── Types ───────────────────────── */

interface WalkInGuest {
    id: number;
    first_name: string;
    middle_name?: string;
    last_name: string;
    full_name?: string;
    contact_number?: string;
    address?: string;
    bookings_count?: number;
    total_spent?: number;
    created_at: string;
    updated_at: string;
}

interface WalkInBooking {
    id: number;
    booking_reference: string;
    booking_status: string;
    booking_type: string;
    stay_type: string;
    check_in_date: string;
    check_out_date: string;
    check_in_time: string | null;
    total_price: number;
    created_at: string;
    updated_at: string;
    walk_in_guest: {
        id: number;
        first_name: string;
        last_name: string;
        contact_number?: string;
        address?: string;
    };
    booked_rooms: Array<{
        id: number;
        status: string;
        room_id: number;
        price_at_time_of_booking: number;
        subtotal: number;
        stay_type: string;
        check_out_time: string | null;
        room: {
            id: number;
            room_number: string;
            room_type: {
                id: number;
                type_name: string;
            };
        };
        booking_add_ons: Array<{
            id: number;
            quantity: number;
            subtotal: number;
            add_on: {
                id: number;
                add_on_name: string;
                price: number;
            };
        }>;
    }>;
}

interface WalkInDetailsResponse {
    guest: WalkInGuest;
    bookings: WalkInBooking[];
    summary: {
        total_bookings: number;
        total_spent: number;
        first_visit: string;
        last_visit: string;
        average_spent: number;
    };
}

/* ───────────────────── Stat Card ───────────────────── */

const StatCard = ({
    title,
    value,
    subtitle,
    icon,
    gradient,
    iconBg,
}: {
    title: string;
    value: string | number;
    subtitle?: string;
    icon: React.ReactNode;
    gradient: string;
    iconBg: string;
}) => (
    <div className="relative overflow-hidden rounded-2xl p-5 shadow-sm border border-white/60 bg-white transition-all duration-300 hover:shadow-md hover:-translate-y-0.5 group">
        <div
            className={`absolute -right-4 -top-4 w-24 h-24 rounded-full opacity-10 ${gradient}`}
        />
        <div className="relative flex items-start justify-between">
            <div className="flex-1">
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-1">
                    {title}
                </p>
                <p className="text-3xl font-bold text-slate-800 leading-tight">
                    {typeof value === "number" ? value.toLocaleString() : value}
                </p>
                {subtitle && (
                    <p className="text-xs text-slate-400 mt-1">{subtitle}</p>
                )}
            </div>
            <div
                className={`flex items-center justify-center w-12 h-12 rounded-xl ${iconBg} transition-transform duration-200 group-hover:scale-110`}
            >
                {icon}
            </div>
        </div>
    </div>
);

/* ═════════════════════ MAIN COMPONENT ═════════════════════ */

export default function WalkInGuests() {
    const [guests, setGuests] = useState<WalkInGuest[]>([]);
    const [search, setSearch] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    // ── Details modal state (full-screen, same as Online Guests) ──
    const [selectedGuest, setSelectedGuest] = useState<WalkInGuest | null>(
        null,
    );
    const [guestDetails, setGuestDetails] =
        useState<GuestDetailsResponse | null>(null);
    const [loadingDetails, setLoadingDetails] = useState(false);
    const [detailsOpen, setDetailsOpen] = useState(false);

    const [deleteModalVisible, setDeleteModalVisible] = useState(false);

    const [currentPage, setCurrentPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [perPage, setPerPage] = useState(10);
    const [totalRevenue, setTotalRevenue] = useState(0);

    const BASE_URL = api.defaults.baseURL?.replace("/api", "") || "";

    /* ──────────────────── Data fetching ──────────────────── */

    const fetchGuests = async (silent = false) => {
        try {
            if (!silent) setLoading(true);
            if (silent) setRefreshing(true);

            const params: any = { page: currentPage, per_page: perPage };
            if (debouncedSearch) params.search = debouncedSearch;

            const response = await api.get("/walk-in-guests", { params });
            const paginatedData = response.data;

            setGuests(paginatedData.data || []);
            setTotal(paginatedData.total);
            setPerPage(paginatedData.per_page);
            setTotalRevenue(Number(paginatedData.total_revenue || 0));
        } catch (err: any) {
            console.error(err);
            message.error(
                err.response?.data?.message || "Failed to load walk-in guests",
            );
        } finally {
            if (!silent) setLoading(false);
            if (silent) setRefreshing(false);
        }
    };

    const fetchGuestDetails = async (guestId: number) => {
        setLoadingDetails(true);
        try {
            const response = await api.get(
                `/walk-in-guests/${guestId}/details`,
            );
            const data: WalkInDetailsResponse = response.data;
            setGuestDetails(adaptWalkInToGuestDetails(data));
        } catch (error: any) {
            message.error(
                error.response?.data?.message || "Failed to load guest details",
            );
        } finally {
            setLoadingDetails(false);
        }
    };

    const adaptWalkInToGuestDetails = (
        data: WalkInDetailsResponse,
    ): GuestDetailsResponse => {
        const g = data.guest;

        const adaptedGuest: User = {
            id: g.id,
            first_name: g.first_name,
            last_name: g.last_name,
            email: "", 
            contact_number: g.contact_number,
            address: g.address,
            profile_image: undefined,
            role: "guest",
            is_active: true,
            email_verified_at: undefined,
            created_at: g.created_at,
            updated_at: g.updated_at,
            last_login: undefined,
            total_bookings: data.summary.total_bookings,
            total_spent: data.summary.total_spent,
        };

        const adaptedBookings = data.bookings.map((b) => ({
            id: b.id,
            booking_reference: b.booking_reference,
            booking_status: b.booking_status,
            booking_type: b.booking_type,
            stay_type: b.stay_type,
            check_in_date: b.check_in_date,
            check_out_date: b.check_out_date,
            check_in_time: b.check_in_time,
            check_out_time: null,
            total_price: b.total_price,
            created_at: b.created_at,
            updated_at: b.updated_at,
            user_id: null,
            walk_in_guest_id: b.walk_in_guest?.id ?? null,
            booked_rooms: (b.booked_rooms ?? []).map((r) => ({
                id: r.id,
                room_id: r.room_id,
                price_at_time_of_booking: r.price_at_time_of_booking,
                subtotal: r.subtotal,
                stay_type: r.stay_type,
                check_out_time: r.check_out_time,
                status: r.status,
                room: r.room,
                booking_add_ons: (r.booking_add_ons ?? []).map((a) => ({
                    id: a.id,
                    quantity: a.quantity,
                    subtotal: a.subtotal,
                    add_on: a.add_on,
                })),
            })),
            add_ons: (b.booked_rooms ?? []).flatMap((r) =>
                (r.booking_add_ons ?? []).map((a) => ({
                    id: a.id,
                    add_on_name: a.add_on.add_on_name,
                    price: a.add_on.price,
                    pivot: { quantity: a.quantity, subtotal: a.subtotal },
                })),
            ),
        })) as unknown as GuestDetailsResponse["bookings"];

        return {
            guest: adaptedGuest,
            bookings: adaptedBookings,
            summary: {
                total_bookings: data.summary.total_bookings,
                total_spent: data.summary.total_spent,
                first_visit: data.summary.first_visit || null,
                last_visit: data.summary.last_visit || null,
                average_spent: data.summary.average_spent,
            },
        };
    };

    const handleViewGuest = async (guest: WalkInGuest) => {
        setSelectedGuest(guest);
        setGuestDetails(null);
        setDetailsOpen(true);
        await fetchGuestDetails(guest.id);
    };

    const handleDeleteGuest = async (guest: WalkInGuest) => {
        try {
            await api.delete(`/walk-in-guests/${guest.id}`);
            message.success(`${guest.full_name} has been deleted`);
            fetchGuests();
            setDeleteModalVisible(false);
        } catch (error: any) {
            message.error(
                error.response?.data?.message || "Failed to delete guest",
            );
        }
    };

    /* ────────────────────── Effects ────────────────────── */

    useEffect(() => {
        const timer = setTimeout(() => setDebouncedSearch(search), 500);
        return () => clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        fetchGuests();
    }, [debouncedSearch, currentPage]);

    /* ──────────────────── Presentation helpers ──────────────────── */

    const getInitials = (firstName: string, lastName: string) =>
        `${firstName?.charAt(0) || ""}${
            lastName?.charAt(0) || ""
        }`.toUpperCase();

    const avatarColors = [
        "#10b981",
        "#14b8a6",
        "#06b6d4",
        "#3b82f6",
        "#6366f1",
        "#8b5cf6",
    ];
    const getAvatarColor = (name: string) =>
        avatarColors[(name?.charCodeAt(0) || 0) % avatarColors.length];

    const formatDate = (dateString?: string) => {
        if (!dateString) return "-";
        return format(new Date(dateString), "MMM dd, yyyy hh:mm a");
    };

    const formatCurrency = (amount: number | string) => {
        const safeAmount = Number(amount || 0);
        return new Intl.NumberFormat("en-PH", {
            style: "currency",
            currency: "PHP",
            minimumFractionDigits: 2,
        }).format(safeAmount);
    };

    /* ──────────────────── Table columns ──────────────────── */

    const columns: ColumnsType<WalkInGuest> = [
        {
            title: "Guest",
            key: "guest",
            width: 280,
            fixed: "left",
            render: (_, record) => (
                <div className="flex items-center gap-3">
                    <div
                        className="w-11 h-11 rounded-xl flex items-center justify-center text-white font-bold text-sm shadow-sm flex-shrink-0"
                        style={{
                            backgroundColor: getAvatarColor(record.first_name),
                        }}
                    >
                        {getInitials(record.first_name, record.last_name)}
                    </div>
                    <div className="min-w-0">
                        <p className="relative top-2 font-semibold text-slate-800 text-sm truncate">
                            {record.full_name}
                        </p>
                        <span className="relative bottom-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 mt-1 rounded-lg text-xs font-semibold border bg-indigo-50 text-indigo-600 border-indigo-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                            Walk-in
                        </span>
                    </div>
                </div>
            ),
        },
        {
            title: "Contact",
            key: "contact",
            responsive: ["md"],
            render: (_, record) => (
                <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-md bg-slate-100 flex items-center justify-center flex-shrink-0">
                            <PhoneOutlined className="text-slate-400 text-xs" />
                        </div>
                        <span className="text-sm text-slate-600">
                            {record.contact_number || "---"}
                        </span>
                    </div>
                    {record.address && (
                        <Tooltip title={record.address}>
                            <div className="flex items-center gap-2">
                                <div className="w-6 h-6 rounded-md bg-slate-100 flex items-center justify-center flex-shrink-0">
                                    <EnvironmentOutlined className="text-slate-400 text-xs" />
                                </div>
                                <span className="text-sm text-slate-600 truncate max-w-[180px]">
                                    {record.address}
                                </span>
                            </div>
                        </Tooltip>
                    )}
                </div>
            ),
        },
        {
            title: "Visits",
            key: "bookings",
            width: 100,
            align: "center",
            render: (_, record) => (
                <span className="inline-flex items-center justify-center min-w-[32px] px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-sm">
                    {record.bookings_count || 0}
                </span>
            ),
        },
        {
            title: "Total Spent",
            key: "total_spent",
            width: 140,
            render: (_, record) => (
                <span className="font-bold text-slate-800 text-sm">
                    {formatCurrency(record.total_spent || 0)}
                </span>
            ),
        },
        {
            title: "First Visit",
            key: "created",
            width: 160,
            align: "center",
            responsive: ["md"],
            render: (_, record) => (
                <Tooltip title={formatDate(record.created_at)}>
                    <div className="flex items-center gap-2 justify-center">
                        <div className="w-6 h-6 rounded-md bg-slate-100 flex items-center justify-center flex-shrink-0">
                            <CalendarOutlined className="text-slate-400 text-xs" />
                        </div>
                        <span className="text-sm text-slate-600">
                            {dayjs(record.created_at).format("MMM DD, YYYY")}
                        </span>
                    </div>
                </Tooltip>
            ),
        },
        {
            title: "",
            key: "actions",
            width: 60,
            align: "center",
            fixed: "right",
            render: (_, record) => (
                <Dropdown
                    menu={{
                        items: [
                            {
                                key: "view",
                                label: (
                                    <span className="text-sm">
                                        View Details
                                    </span>
                                ),
                                icon: <EyeOutlined />,
                                onClick: () => handleViewGuest(record),
                            },
                            { type: "divider" },
                            {
                                key: "delete",
                                label: (
                                    <span className="text-sm">
                                        Delete Guest
                                    </span>
                                ),
                                icon: <DeleteOutlined />,
                                danger: true,
                                onClick: () => {
                                    setSelectedGuest(record);
                                    setDeleteModalVisible(true);
                                },
                            },
                        ],
                    }}
                    trigger={["click"]}
                >
                    <button className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-700 transition-colors">
                        <MoreOutlined />
                    </button>
                </Dropdown>
            ),
        },
    ];

    /* ═════════════════════ RENDER ═════════════════════ */

    return (
        <div className="min-h-screen bg-slate-50/50 p-4 md:p-6">
            {/* ── Header ── */}
            <div className="mb-6">
                <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                    <div>
                        <div className="flex items-center gap-3 mb-1">
                            <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-200">
                                <UserOutlined className="text-white text-lg" />
                            </div>
                            <h1 className="text-2xl font-bold text-slate-800 tracking-tight">
                                Walk-in Guests
                            </h1>
                        </div>
                        <p className="text-sm text-slate-500 ml-13">
                            Track guests who book without a prior reservation
                        </p>
                    </div>
                    <button
                        onClick={() => fetchGuests(true)}
                        disabled={refreshing}
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-600 hover:bg-slate-50 hover:border-slate-300 transition-all shadow-sm disabled:opacity-50"
                    >
                        <ReloadOutlined
                            className={refreshing ? "animate-spin" : ""}
                        />
                        Refresh
                    </button>
                </div>
                <div className="h-px bg-gradient-to-r from-slate-200 via-slate-100 to-transparent" />
            </div>

            {/* ── Stats Grid ── */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
                <StatCard
                    title="Total Guests"
                    value={total}
                    subtitle="All walk-in records"
                    icon={<TeamOutlined className="text-xl text-indigo-600" />}
                    gradient="bg-indigo-500"
                    iconBg="bg-indigo-50"
                />
                <StatCard
                    title="Total Revenue"
                    value={`₱${Number(totalRevenue || 0).toLocaleString()}`}
                    subtitle="Lifetime walk-in spend"
                    icon={
                        <span className="text-xl font-bold text-emerald-600">
                            ₱
                        </span>
                    }
                    gradient="bg-emerald-500"
                    iconBg="bg-emerald-50"
                />
                <StatCard
                    title="Avg. Spend / Guest"
                    value={
                        total > 0
                            ? `₱${Math.round(
                                  totalRevenue / total,
                              ).toLocaleString()}`
                            : "₱0"
                    }
                    subtitle="Across all guests"
                    icon={<RiseOutlined className="text-xl text-amber-600" />}
                    gradient="bg-amber-500"
                    iconBg="bg-amber-50"
                />
            </div>

            {/* ── Table Card ── */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                
                {/* Table Header + Integrated Search */}
                <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <h2 className="text-base font-semibold text-slate-800 m-0">Walk-in Guest List</h2>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-600">
                            {total} records
                        </span>
                    </div>
                    
                    <div className="relative">
                        <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
                            <SearchOutlined className="text-slate-400 text-sm" />
                        </div>
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                setCurrentPage(1);
                            }}
                            placeholder="Search by name, address, or contact..."
                            className="w-[280px] pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 placeholder-slate-400 outline-none transition-all
                            focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20"
                        />
                        {search && (
                            <button
                                onClick={() => setSearch("")}
                                className="absolute inset-y-0 right-2.5 flex items-center text-slate-400 hover:text-slate-600"
                            >
                                <CloseOutlined className="text-[10px]" />
                            </button>
                        )}
                    </div>
                </div>

                <Spin spinning={loading}>
                    <Table
                        columns={columns}
                        dataSource={guests}
                        rowKey="id"
                        className="guests-table"
                        scroll={{ x: 800 }}
                        pagination={{
                            current: currentPage,
                            total: total,
                            pageSize: perPage,
                            showSizeChanger: true,
                            showTotal: (t, range) =>
                                `${range[0]}-${range[1]} of ${t} guests`,
                            onChange: (page) => setCurrentPage(page),
                            position: ["bottomCenter"],
                        }}
                        locale={{
                            emptyText: (
                                <div className="py-16 flex flex-col items-center gap-3 text-slate-400">
                                    <div className="w-14 h-14 rounded-2xl bg-slate-100 flex items-center justify-center mb-1">
                                        <UserOutlined className="text-2xl text-slate-300" />
                                    </div>
                                    <p className="font-medium text-slate-500">
                                        No walk-in guests found
                                    </p>
                                    <p className="text-sm">
                                        Try adjusting your search
                                    </p>
                                </div>
                            ),
                        }}
                    />
                </Spin>
            </div>

            {/* ── Full-screen Details Modal (same as Online Guests) ── */}
            <GuestDetailModal
                open={detailsOpen}
                onClose={() => setDetailsOpen(false)}
                selectedUser={(guestDetails?.guest ??
                    null) as User | null}
                guestDetails={guestDetails}
                loadingDetails={loadingDetails}
                baseUrl={BASE_URL}
            />

            {/* ── Delete Modal ── */}
            <Modal
                title={null}
                open={deleteModalVisible}
                onCancel={() => setDeleteModalVisible(false)}
                footer={null}
                width={420}
                centered
            >
                <div className="text-center py-4">
                    <div className="w-16 h-16 rounded-2xl bg-red-100 mx-auto mb-4 flex items-center justify-center">
                        <DeleteOutlined className="text-3xl text-red-600" />
                    </div>
                    <h3 className="text-lg font-bold text-slate-800 mb-1">
                        Delete Walk-in Guest
                    </h3>
                    <p className="text-slate-500 text-sm mb-2">
                        Are you sure you want to permanently delete{" "}
                        <span className="font-semibold text-slate-700">
                            {selectedGuest?.full_name}
                        </span>
                        ?
                    </p>
                    <p className="text-xs text-red-500 bg-red-50 border border-red-200 rounded-xl px-3 py-2 mx-auto max-w-sm">
                        ⚠️ This action cannot be undone. All associated booking
                        records will be permanently removed.
                    </p>
                    <div className="flex justify-center gap-3 mt-6">
                        <button
                            onClick={() => setDeleteModalVisible(false)}
                            className="px-5 py-2.5 rounded-xl border border-slate-200 text-sm font-medium text-slate-600 hover:bg-slate-50 transition-all"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={() =>
                                selectedGuest &&
                                handleDeleteGuest(selectedGuest)
                            }
                            className="px-5 py-2.5 rounded-xl bg-red-600 text-white text-sm font-semibold hover:bg-red-700 transition-all shadow-lg shadow-red-200 flex items-center gap-2"
                        >
                            <DeleteOutlined />
                            Delete Permanently
                        </button>
                    </div>
                </div>
            </Modal>

            {/* ── Table style overrides ── */}
            <style>{`
                .guests-table .ant-table { font-size: 14px; }
                
                /* FIX: Remove empty measurement row and body spacing */
                .guests-table .ant-table-measure-row { display: none !important; }
                .guests-table .ant-table-body { margin: 0 !important; padding: 0 !important; }
                .guests-table .ant-table-container { border: none !important; }

                .guests-table .ant-table-thead > tr > th {
                    background: #f8fafc !important;
                    color: #64748b !important;
                    font-weight: 600 !important;
                    font-size: 12px !important;
                    text-transform: uppercase;
                    letter-spacing: 0.05em;
                    border-bottom: 1px solid #e2e8f0 !important;
                    padding: 12px 16px !important;
                }
                
                .guests-table .ant-table-tbody > tr > td {
                    border-bottom: 1px solid #f1f5f9 !important;
                    padding: 14px 16px !important;
                    vertical-align: middle;
                }
                
                .guests-table .ant-table-tbody > tr:hover > td {
                    background: #f8fafc !important;
                }
                
                .guests-table .ant-table-tbody > tr:last-child > td {
                    border-bottom: none !important;
                }
                
                .guests-table .ant-pagination {
                    padding: 16px 20px !important;
                    margin: 0 !important;
                    border-top: 1px solid #f1f5f9;
                }
                .ant-modal-content {
                    border-radius: 20px !important;
                    overflow: hidden;
                    padding: 28px !important;
                }
                .ant-modal-header {
                    border-bottom: 1px solid #f1f5f9 !important;
                    padding-bottom: 16px !important;
                    margin-bottom: 0 !important;
                }
            `}</style>
        </div>
    );
}