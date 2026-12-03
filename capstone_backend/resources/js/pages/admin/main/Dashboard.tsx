import React from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import api from "@/services/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
    Users,
    CalendarDays,
    Hotel,
    DollarSign,
    ArrowUpRight,
    ArrowDownRight,
    ChevronRight,
    Eye,
    Filter,
    Download,
    Calendar,
    MoreHorizontal,
} from "lucide-react";
import {
    ResponsiveContainer,
    AreaChart,
    Area,
    XAxis,
    YAxis,
    Tooltip,
    CartesianGrid,
    PieChart,
    Pie,
    Cell,
} from "recharts";
import RoomStatusGrid from "@/components/AdminComponents/dashboard/RoomStatusGrid";
import StatCardsGrid from "@/components/AdminComponents/dashboard/StatCardsGrid";
import OccupancyTrendChart from "@/components/AdminComponents/dashboard/OccupancyTrendChart";
import RoomStatusChart from "@/components/AdminComponents/dashboard/RoomStatusChart";
import RevenueChart from "@/components/AdminComponents/dashboard/RevenueChart";
import InsightsCard from "@/components/AdminComponents/dashboard/InsightsCard";
import { generateInsights } from "@/utils/generateInsights";

import Echo from "@/services/echo";

// ============================================
// TYPES
// ============================================

interface DashboardStats {
    guests: number;
    rooms: number;
    bookings: number;
    revenue: number;
    expenses: number;
    profit: number;

    revenue_change: number;
    expenses_change: number;
    profit_change: number;
}

interface Booking {
    id: number;
    booking_reference?: string;
    walk_in_guest?: {
        first_name: string;
        middle_name?: string;
        last_name: string;
        full_name?: string;
    };
    user?: {
        first_name?: string;
        last_name?: string;
        email?: string;
    };
    booked_rooms?: {
        room: {
            room_number: string;
        };
    }[];
    latest_payment?: {
        id: number;
        payment_status: string;
        payment_date: string;
        amount: number;
    };
    created_at: string;
    booking_status: string;
    total_price?: number;
    display_total?: number;
    refunded_amount?: number;
}

interface RoomStatusItem {
    name: string;
    value: number;
    color: string;
}

interface ActivityItem {
    id: number | string;
    key?: string;
    type?: string;
    title?: string;
    booking_id: number | null;
    reference?: string | null;
    old_status?: string | null;
    new_status: string;
    note?: string | null;
    guest?: string | null;
    rooms?: string | null;
    staff?: string | null;
    changed_at: string;
}

interface OccupancyTrendItem {
    day: string;
    occupancy: number;
    fullDate?: string;
}

interface DashboardData {
    stats: DashboardStats;
    recentBookings: Booking[];
    occupancy: number;
    roomStatus: RoomStatusItem[];
    trend: OccupancyTrendItem[];
    thirtyDayTrend?: OccupancyTrendItem[];
    thisMonthTrend?: OccupancyTrendItem[];
    thisYearTrend?: OccupancyTrendItem[];

    financialTrend: {
        name: string;
        date: string;
        revenue: number;
        expenses: number;
        profit: number;
    }[];

    yearlyTrend: {
        name: string;
        date: string;
        revenue: number;
        expenses: number;
        profit: number;
    }[];
    lastYearTrend?: {
        name: string;
        date: string;
        revenue: number;
        expenses: number;
        profit: number;
    }[];
}

// ============================================
// ANIMATED COUNTER COMPONENT
// ============================================

interface AnimatedCounterProps {
    value: number | string;
    isCurrency?: boolean;
    duration?: number;
    dataKey: string;
}

const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
    value,
    isCurrency = false,
    duration = 450,
    dataKey,
}) => {
    const [displayValue, setDisplayValue] = React.useState(0);

    const getNumericValue = (val: number | string): number => {
        if (typeof val === "number") return val;

        if (isCurrency) {
            const numeric = val.replace(/[^0-9.-]/g, "");
            return parseFloat(numeric) || 0;
        }

        return parseFloat(val) || 0;
    };

    const targetValue = getNumericValue(value);

    React.useEffect(() => {
        const storageKey = `counter_${dataKey}`;

        const stored = sessionStorage.getItem(storageKey);
        const previousValue = stored ? parseFloat(stored) : null;

        const isFirstLoad = previousValue === null;

        const hasChanged =
            previousValue !== null &&
            Math.abs(targetValue - previousValue) > 0.01;

        sessionStorage.setItem(storageKey, targetValue.toString());

        if (!isFirstLoad && !hasChanged) {
            setDisplayValue(targetValue);
            return;
        }

        // Skip animation if tab isn't visible — saves cycles on background refetches
        if (document.hidden) {
            setDisplayValue(targetValue);
            return;
        }

        let startTime: number | null = null;
        let animationFrame: number;

        const startValue = previousValue ?? 0;

        const animate = (timestamp: number) => {
            if (!startTime) startTime = timestamp;

            const progress = Math.min((timestamp - startTime) / duration, 1);
            const easeOut = 1 - Math.pow(1 - progress, 3);

            const current = startValue + (targetValue - startValue) * easeOut;

            setDisplayValue(current);

            if (progress < 1) {
                animationFrame = requestAnimationFrame(animate);
            } else {
                setDisplayValue(targetValue);
            }
        };

        animationFrame = requestAnimationFrame(animate);

        return () => {
            if (animationFrame) cancelAnimationFrame(animationFrame);
        };
    }, [targetValue, duration, dataKey]);

    const formatDisplay = (val: number): string => {
        if (isCurrency) {
            return new Intl.NumberFormat("en-PH", {
                style: "currency",
                currency: "PHP",
                minimumFractionDigits: 0,
                maximumFractionDigits: 0,
            }).format(Math.round(val));
        }

        if (value.toString().includes("%")) {
            return `${Math.round(val)}%`;
        }

        if (Number.isInteger(val)) {
            return Math.round(val).toString();
        }

        return val.toFixed(1);
    };

    return <span className="tabular-nums">{formatDisplay(displayValue)}</span>;
};

// ============================================
// UTILITY FUNCTIONS
// ============================================

// Same status capsule as Cash Collections' StatusBadge
const badgeBase =
    "inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize";

const getStatusColor = (status?: string): string => {
    const colors = {
        confirmed: "bg-emerald-50 text-emerald-700 border-emerald-200",
        pending: "bg-amber-50 text-amber-700 border-amber-200",
        cancelled: "bg-rose-50 text-rose-700 border-rose-200",
        checked_in: "bg-blue-50 text-blue-700 border-blue-200",
        checked_out: "bg-gray-50 text-gray-600 border-gray-200",
        refunded: "bg-red-50 text-red-700 border-red-200",
        paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
    };

    return (
        colors[(status || "pending") as keyof typeof colors] || colors.pending
    );
};

const getStatusText = (status?: string): string => {
    const texts = {
        confirmed: "Confirmed",
        pending: "Pending",
        cancelled: "Cancelled",
        checked_in: "Checked In",
        checked_out: "Checked Out",
        refunded: "Refunded",
        paid: "Paid",
    };

    return texts[(status || "pending") as keyof typeof texts] || texts.pending;
};

const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat("en-PH", {
        style: "currency",
        currency: "PHP",
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    }).format(amount);
};

const renderCustomizedLabel = (props: any) => {
    const { cx, cy, midAngle, innerRadius, outerRadius, percent } = props;

    if (percent === 0) return null;

    const RADIAN = Math.PI / 180;
    const radius = innerRadius + (outerRadius - innerRadius) * 0.7;
    const x = cx + radius * Math.cos(-midAngle * RADIAN);
    const y = cy + radius * Math.sin(-midAngle * RADIAN);

    return (
        <text
            x={x}
            y={y}
            fill="white"
            textAnchor="middle"
            dominantBaseline="central"
            style={{
                fontSize: "12px",
                fontWeight: "500",
                textShadow: "0 1px 2px rgba(0,0,0,0.1)",
            }}
        >
            {`${Math.round(percent * 100)}%`}
        </text>
    );
};

// ============================================
// COMPONENTS
// ============================================

const RecentBookingsTable = ({
    bookings,
    isLoading,
    navigateTo,
}: {
    bookings: Booking[];
    isLoading: boolean;
    navigateTo: (path: string) => void;
}) => (
    <div className="bg-white rounded-2xl p-5 text-gray-800 shadow-sm border border-gray-200 flex flex-col h-full">
        {/* HEADER */}
        <div className="mb-3">
            <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">Recent Bookings</h2>

                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="gap-1 text-gray-500 text-xs hover:text-gray-700 shrink-0"
                    onClick={() => navigateTo("/bookings")}
                >
                    View All
                    <ChevronRight className="h-3.5 w-3.5" />
                </Button>
            </div>

            <p className="text-xs text-gray-400 mt-0.5 truncate">
                Latest bookings and their current payment status.
            </p>
        </div>

        {/* VERTICAL LIST */}
        <div
            onScroll={handleScrollLine}
            className={`flex-1 min-h-0 overflow-y-auto max-h-[420px] lg:max-h-none pr-2 ${scrollLineClass} ${scrollbarClass}`}
        >
            {isLoading ? (
                <div className="text-center py-12 text-gray-400 text-sm">
                    Loading transactions...
                </div>
            ) : bookings.length === 0 ? (
                <div className="text-center py-12 text-gray-400 text-sm">
                    No transactions found
                </div>
            ) : (
                <ul className="divide-y divide-gray-100">
                    <AnimatePresence initial={false}>
                        {bookings.map((booking: Booking) => (
                            <motion.li
                                key={booking.id}
                                layout
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 0.25 }}
                                className="py-3 flex items-center justify-between gap-3"
                            >
                                {/* LEFT: GUEST + REF + ROOM */}
                                <div className="min-w-0">
                                    <p className="font-medium text-sm text-gray-800 truncate">
                                        {booking.walk_in_guest?.full_name ||
                                            `${booking.walk_in_guest?.first_name || ""} ${booking.walk_in_guest?.last_name || ""}`.trim() ||
                                            `${booking.user?.first_name || ""} ${booking.user?.last_name || ""}`.trim() ||
                                            "Unnamed Guest"}
                                    </p>
                                    <p className="text-xs text-gray-500 truncate">
                                        {booking.booking_reference || "-"} ·
                                        Room{" "}
                                        {booking.booked_rooms
                                            ?.map((br) => br.room?.room_number)
                                            .filter(Boolean)
                                            .join(", ") || "-"}
                                    </p>
                                    <p className="text-[11px] text-gray-400">
                                        {timeAgo(booking.created_at)}
                                    </p>
                                </div>

                                {/* RIGHT: TOTAL + BOOKING STATUS */}
                                <div className="flex flex-col items-end gap-1 shrink-0">
                                    <span className="text-sm font-semibold text-gray-700">
                                        {formatCurrency(
                                            Number(
                                                booking.display_total ??
                                                    booking.total_price ??
                                                    0,
                                            ),
                                        )}
                                    </span>
                                    <span
                                        className={`${badgeBase} ${getStatusColor(
                                            booking.booking_status,
                                        )}`}
                                    >
                                        {getStatusText(booking.booking_status)}
                                    </span>
                                    {Number(booking.refunded_amount ?? 0) >
                                        0 && (
                                        <span className="text-[11px] font-medium text-red-600">
                                            Refunded -
                                            {formatCurrency(
                                                Number(booking.refunded_amount),
                                            )}
                                        </span>
                                    )}
                                </div>
                            </motion.li>
                        ))}
                    </AnimatePresence>
                </ul>
            )}
        </div>
    </div>
);

// Slim, rounded scrollbar (Chrome/Edge/Safari + Firefox)
const scrollbarClass =
    "[scrollbar-width:thin] [scrollbar-color:#d1d5db_transparent] " +
    "[&::-webkit-scrollbar]:w-1.5 " +
    "[&::-webkit-scrollbar-track]:bg-transparent " +
    "[&::-webkit-scrollbar-thumb]:rounded-full " +
    "[&::-webkit-scrollbar-thumb]:bg-gray-200 " +
    "hover:[&::-webkit-scrollbar-thumb]:bg-gray-300";

// Shows a subtle line under the header once the list is scrolled
const scrollLineClass =
    "border-t border-transparent transition-colors duration-200 " +
    "data-[scrolled=true]:border-gray-200";

const handleScrollLine = (e: React.UIEvent<HTMLDivElement>) => {
    e.currentTarget.dataset.scrolled = String(e.currentTarget.scrollTop > 0);
};

const timeAgo = (dateStr?: string): string => {
    if (!dateStr) return "";
    const diff = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
    if (diff < 60) return "Just now";
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
};

const ACTIVITY_DOTS: Record<string, string> = {
    shift_opened: "bg-emerald-500",
    shift_closed: "bg-gray-400",
    payment_received: "bg-emerald-500",
    payment_refunded: "bg-red-500",
    incident_damaged: "bg-red-500",
    incident_found: "bg-blue-500",
    incident_lost: "bg-amber-500",
    damage_fee_paid: "bg-emerald-500",
    remittance: "bg-purple-500",
    pay_in: "bg-emerald-500",
    pay_out: "bg-rose-500",
};

const getActivity = (item: ActivityItem) => {
    // Non-booking activity (shift, payment, incident, remittance, cash in/out)
    if (item.type && item.type !== "booking") {
        return {
            label: item.title || "Activity",
            dot: ACTIVITY_DOTS[item.type] ?? "bg-gray-400",
        };
    }

    const note = (item.note || "").toLowerCase();

    // Same status logs: overdue / extended
    if (
        item.old_status === item.new_status &&
        item.new_status === "checked_in"
    ) {
        if (note.includes("overdue"))
            return { label: "Room overdue", dot: "bg-orange-500" };
        if (note.includes("extended"))
            return { label: "Stay extended", dot: "bg-indigo-500" };
    }

    switch (item.new_status) {
        case "checked_in":
            return { label: "Guest checked in", dot: "bg-blue-500" };
        case "checked_out":
            return { label: "Guest checked out", dot: "bg-gray-400" };
        case "cancelled":
            return { label: "Booking cancelled", dot: "bg-rose-500" };
        case "refunded":
            return { label: "Refund processed", dot: "bg-red-500" };
        case "confirmed":
            return { label: "Booking confirmed", dot: "bg-emerald-500" };
        default:
            return { label: "New booking", dot: "bg-amber-500" };
    }
};

const RecentActivityCard = ({ activities }: { activities: ActivityItem[] }) => (
    <div className="bg-white rounded-2xl p-5 text-gray-800 shadow-sm border border-gray-200 flex flex-col h-full">
        <div className="mb-3">
            <h2 className="text-lg font-semibold">Recent Activity</h2>
            <p className="text-xs text-gray-400 mt-0.5">
                Latest booking, payment, and shift updates.
            </p>
        </div>

        <div
            onScroll={handleScrollLine}
            className={`flex-1 min-h-0 overflow-y-auto max-h-[260px] pr-2 ${scrollLineClass} ${scrollbarClass}`}
        >
            {activities.length === 0 ? (
                <div className="text-center py-10 text-gray-400 text-sm">
                    No recent activity
                </div>
            ) : (
                <ul className="space-y-4">
                    <AnimatePresence initial={false}>
                        {activities.map((item) => {
                            const activity = getActivity(item);

                            return (
                                <motion.li
                                    key={item.key ?? item.id}
                                    layout
                                    initial={{ opacity: 0, y: -6 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ duration: 0.25 }}
                                    className="flex gap-3"
                                >
                                    <span
                                        className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${activity.dot}`}
                                    />
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm font-medium text-gray-800">
                                            {activity.label}
                                        </p>
                                        <p className="text-xs text-gray-500 truncate">
                                            {!item.type ||
                                            item.type === "booking"
                                                ? `${item.guest ?? ""} · Room ${item.rooms ?? "-"}`
                                                : [
                                                      item.guest,
                                                      item.rooms,
                                                      item.note,
                                                  ]
                                                      .filter(
                                                          (v) => v && v !== "-",
                                                      )
                                                      .join(" · ")}
                                        </p>
                                        <p className="text-[11px] text-gray-400">
                                            {timeAgo(item.changed_at)}
                                            {item.staff
                                                ? ` · by ${item.staff}`
                                                : ""}
                                        </p>
                                    </div>
                                </motion.li>
                            );
                        })}
                    </AnimatePresence>
                </ul>
            )}
        </div>
    </div>
);

// ============================================
// CUSTOM HOOKS
// ============================================

const useCurrentUser = () => {
    const [user, setUser] = React.useState<any>(null);

    React.useEffect(() => {
        const storedUser = localStorage.getItem("user");
        if (storedUser) {
            try {
                setUser(JSON.parse(storedUser));
            } catch (error) {
                console.error("Error parsing user data:", error);
                setUser(null);
            }
        }
    }, []);

    return { user };
};

// ============================================
// SKELETON (extracted so it can be a motion child)
// ============================================

const DashboardSkeleton = () => (
    <div className="space-y-3 -mt-1">
        {/* PAGE LABEL */}
        <div className="mb-1 animate-pulse">
            <div className="w-32 h-6 bg-gray-100 rounded"></div>
            <div className="w-80 max-w-full h-4 bg-gray-100 rounded mt-2"></div>
        </div>

        {/* TOP STATS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
                <div
                    key={i}
                    className="bg-white border border-gray-200 rounded-xl p-4 flex flex-col animate-pulse"
                >
                    <div className="flex items-start justify-between gap-2">
                        <div className="w-20 h-3 bg-gray-100 rounded"></div>
                        <div className="w-10 h-4 bg-gray-100 rounded-full"></div>
                    </div>

                    <div className="mt-3 flex flex-1 flex-col">
                        <div className="w-32 h-7 bg-gray-100 rounded"></div>
                        <div className="mt-auto pt-3">
                            <div className="w-24 h-3 bg-gray-100 rounded"></div>
                        </div>
                    </div>
                </div>
            ))}
        </div>

        {/* ROOM STATUS ROW */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-2 mt-6 items-stretch">
            <div className="lg:col-span-2 flex flex-col gap-2">
                {/* ROOM STATUS PANEL */}
                <div className="bg-white border border-gray-200 rounded-2xl p-5 animate-pulse">
                    <div className="flex justify-between items-center mb-3 flex-wrap gap-2">
                        <div>
                            <div className="w-44 h-6 bg-gray-100 rounded"></div>
                            <div className="w-64 max-w-full h-3 bg-gray-100 rounded mt-2"></div>
                        </div>

                        <div className="flex gap-3">
                            <div className="w-16 h-4 bg-gray-100 rounded"></div>
                            <div className="w-16 h-4 bg-gray-100 rounded"></div>
                            <div className="w-20 h-4 bg-gray-100 rounded"></div>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3 auto-rows-fr">
                        {[...Array(16)].map((_, i) => (
                            <div
                                key={i}
                                className="rounded-lg p-4 w-full aspect-square bg-gray-100"
                            />
                        ))}
                    </div>

                    <div className="flex justify-between items-center pt-3">
                        <div className="w-12 h-6 rounded bg-gray-100"></div>
                        <div className="w-8 h-4 rounded bg-gray-100"></div>
                        <div className="w-12 h-6 rounded bg-gray-100"></div>
                    </div>
                </div>

                {/* ROOM STATUS DISTRIBUTION + RECENT ACTIVITY */}
                <div className="grid grid-cols-1 lg:grid-cols-5 gap-2 flex-1">
                    {/* ROOM STATUS DISTRIBUTION */}
                    <div className="lg:col-span-3 bg-white border border-gray-200 rounded-2xl p-5 animate-pulse">
                        <div className="flex justify-between items-center mb-3 gap-2">
                            <div>
                                <div className="w-48 h-6 bg-gray-100 rounded"></div>
                                <div className="w-56 max-w-full h-3 bg-gray-100 rounded mt-2"></div>
                            </div>
                            <div className="w-24 h-7 bg-gray-100 rounded"></div>
                        </div>

                        <div className="flex items-center justify-between gap-4">
                            <div className="w-1/2 h-[220px] flex items-center justify-center">
                                <div className="w-40 h-40 rounded-full border-[24px] border-gray-100 shrink-0"></div>
                            </div>

                            <div className="w-1/2 space-y-3">
                                {[1, 2, 3, 4, 5].map((i) => (
                                    <div
                                        key={i}
                                        className="flex items-center justify-between gap-3"
                                    >
                                        <div className="w-24 h-3 bg-gray-100 rounded"></div>
                                        <div className="w-10 h-3 bg-gray-100 rounded"></div>
                                    </div>
                                ))}

                                <div className="h-px bg-gray-100 my-2"></div>

                                <div className="flex items-center justify-between">
                                    <div className="w-20 h-4 bg-gray-100 rounded"></div>
                                    <div className="w-10 h-4 bg-gray-100 rounded"></div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* RECENT ACTIVITY */}
                    <div className="lg:col-span-2 bg-white border border-gray-200 rounded-2xl p-5 animate-pulse flex flex-col">
                        <div className="mb-3">
                            <div className="w-32 h-6 bg-gray-100 rounded"></div>
                            <div className="w-44 max-w-full h-3 bg-gray-100 rounded mt-2"></div>
                        </div>

                        <div className="space-y-4 flex-1">
                            {[1, 2, 3, 4].map((i) => (
                                <div key={i} className="flex gap-3">
                                    <div className="mt-1.5 h-2 w-2 rounded-full bg-gray-100 shrink-0"></div>
                                    <div className="min-w-0 flex-1 space-y-1.5">
                                        <div className="w-3/4 h-3 bg-gray-100 rounded"></div>
                                        <div className="w-1/2 h-3 bg-gray-100 rounded"></div>
                                        <div className="w-16 h-2.5 bg-gray-100 rounded"></div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* INSIGHTS */}
                <div className="bg-white border border-gray-200 rounded-2xl p-5 animate-pulse">
                    <div className="mb-3">
                        <div className="flex items-center gap-2">
                            <div className="w-4 h-4 bg-gray-100 rounded"></div>
                            <div className="w-24 h-6 bg-gray-100 rounded"></div>
                        </div>
                        <div className="w-52 max-w-full h-3 bg-gray-100 rounded mt-2"></div>
                    </div>

                    <div className="space-y-3">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="flex gap-3">
                                <div className="mt-1.5 h-2 w-2 rounded-full bg-gray-100 shrink-0"></div>
                                <div className="h-4 flex-1 bg-gray-100 rounded"></div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* RECENT BOOKINGS */}
            <div className="lg:col-span-1 relative min-h-[320px] h-full">
                <div className="lg:absolute lg:inset-0 bg-white border border-gray-200 rounded-2xl p-5 flex flex-col animate-pulse">
                    <div className="flex justify-between items-center mb-3">
                        <div>
                            <div className="w-36 h-6 bg-gray-100 rounded"></div>
                            <div className="w-52 max-w-full h-3 bg-gray-100 rounded mt-2"></div>
                        </div>
                        <div className="w-16 h-6 bg-gray-100 rounded"></div>
                    </div>

                    <div className="space-y-4 flex-1">
                        {[1, 2, 3, 4, 5].map((i) => (
                            <div
                                key={i}
                                className="flex items-center justify-between gap-3 py-1"
                            >
                                <div className="min-w-0 flex-1 space-y-1.5">
                                    <div className="w-2/3 h-3 bg-gray-100 rounded"></div>
                                    <div className="w-1/2 h-3 bg-gray-100 rounded"></div>
                                    <div className="w-16 h-2.5 bg-gray-100 rounded"></div>
                                </div>

                                <div className="flex flex-col items-end gap-1.5 shrink-0">
                                    <div className="w-14 h-3 bg-gray-100 rounded"></div>
                                    <div className="w-16 h-4 bg-gray-100 rounded-full"></div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>

        {/* REVENUE CHART */}
        <div className="mt-8 bg-white border border-gray-200 rounded-2xl p-5 animate-pulse">
            <div className="flex justify-between items-center mb-3">
                <div>
                    <div className="w-56 h-6 bg-gray-100 rounded"></div>
                    <div className="w-44 h-3 bg-gray-100 rounded mt-2"></div>
                </div>
                <div className="w-28 h-8 bg-gray-100 rounded"></div>
            </div>

            <div className="h-[260px] bg-gray-50 rounded-xl"></div>
        </div>

        {/* OCCUPANCY TREND */}
        <div className="mt-8 bg-white border border-gray-200 rounded-2xl p-5 animate-pulse">
            <div className="flex justify-between items-center mb-3">
                <div>
                    <div className="w-40 h-6 bg-gray-100 rounded"></div>
                    <div className="w-48 h-3 bg-gray-100 rounded mt-2"></div>
                </div>
                <div className="w-28 h-8 bg-gray-100 rounded"></div>
            </div>

            <div className="h-[260px] bg-gray-50 rounded-xl"></div>
        </div>
    </div>
);

// ============================================
// ERROR STATE
// ============================================

const DashboardError = ({ onRetry }: { onRetry: () => void }) => (
    <div className="flex flex-col gap-4 min-h-screen">
        <div className="text-center py-12">
            <div className="bg-red-50 border border-red-200 rounded-lg p-6 max-w-md mx-auto">
                <p className="text-red-600 mb-4 font-medium">
                    Failed to load dashboard data
                </p>
                <p className="text-sm text-gray-600 mb-4">
                    Please check your connection and try again.
                </p>
                <Button onClick={onRetry} variant="outline" className="mx-auto">
                    Retry
                </Button>
            </div>
        </div>
    </div>
);

// Fade/slide variants shared by skeleton, error, and content states
const fadeVariants = {
    initial: { opacity: 0, y: 8 },
    animate: {
        opacity: 1,
        y: 0,
        transition: { duration: 0.35, ease: "easeOut" as const },
    },
    exit: {
        opacity: 0,
        transition: { duration: 0.2, ease: "easeIn" as const },
    },
};

// Stagger container for the whole page — each direct section (stat cards,
// room row, bookings table, revenue chart, occupancy chart) is a child here,
// so they visibly animate in ONE AFTER ANOTHER instead of all at once.
const containerVariants = {
    hidden: {},
    show: {
        transition: {
            staggerChildren: 0.18,
            delayChildren: 0.05,
        },
    },
};

// Nested stagger container — used for the room-status row so that
// RoomStatusGrid and RoomStatusChart also animate in sequentially,
// not together.
const rowContainerVariants = {
    hidden: {},
    show: {
        transition: {
            staggerChildren: 0.15,
        },
    },
};

const itemVariants = {
    hidden: { opacity: 0, y: 18 },
    show: {
        opacity: 1,
        y: 0,
        transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] as const },
    },
};

// ============================================
// MAIN COMPONENT
// ============================================

export default function Dashboard() {
    const { user } = useCurrentUser();
    const navigate = useNavigate();

    const {
        data: dashboardData,
        isLoading,
        error,
        isError,
    } = useQuery<DashboardData>({
        queryKey: ["dashboard"],
        queryFn: async () => {
            const res = await api.get("/dashboard");
            return res.data;
        },

        staleTime: 1000 * 60 * 5,
        refetchOnWindowFocus: false,

        retry: 2,
        retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
    });

    const {
        data: statsData,
        refetch: refetchStats,
        isError: statsError,
    } = useQuery({
        queryKey: ["dashboard-stats"],
        queryFn: async () => {
            const res = await api.get("/dashboard/stats", {
                params: { _t: Date.now() },
            });
            return res.data;
        },

        staleTime: 0,
        refetchOnWindowFocus: true,

        retry: 2,
        retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),

        notifyOnChangeProps: ["data"],
    });

    const {
        data: roomsData,
        refetch: refetchRooms,
        isError: roomsError,
    } = useQuery({
        queryKey: ["rooms-status-grid"],
        queryFn: async () => {
            const res = await api.get("/rooms/status-grid");
            return res.data;
        },

        staleTime: 0,
        refetchOnWindowFocus: false,
    });

    React.useEffect(() => {
        console.log("Subscribing to dashboard channel...");

        Echo.channel("dashboard").listen(
            ".DashboardUpdated",
            async (e: any) => {
                console.log("✅ Realtime received!", e);

                await Promise.all([refetchStats(), refetchRooms()]);
            },
        );

        return () => {
            Echo.leave("dashboard");
        };
    }, []);

    // Safe destructuring with fallbacks
    const stats = statsData?.stats;
    const recentBookings = statsData?.recentBookings ?? [];
    const recentActivity: ActivityItem[] = statsData?.recentActivity ?? [];
    const occupancy = statsData?.occupancy ?? 0;
    const roomStatus = statsData?.roomStatus ?? [];

    // Merge all ranges into one list, keyed by fullDate (later entries win)
    const occupancyTrend = React.useMemo(() => {
        const map = new Map<string, OccupancyTrendItem>();
        [
            ...(dashboardData?.thisMonthTrend ?? []),
            ...(dashboardData?.thirtyDayTrend ?? []),
            ...(dashboardData?.trend ?? []),
        ].forEach((item) => {
            if (item.fullDate) map.set(item.fullDate, item);
        });
        return Array.from(map.values());
    }, [dashboardData]);

    const insights = React.useMemo(
        () =>
            generateInsights(
                {
                    stats,
                    occupancy,
                    roomStatus,
                    rooms: roomsData,
                    trend: dashboardData?.trend ?? [],
                    thirtyDayTrend: dashboardData?.thirtyDayTrend ?? [],
                    financialTrend: dashboardData?.financialTrend ?? [],
                    recentActivity,
                },
                user?.role ?? "staff",
            ),
        [statsData, dashboardData, roomsData, user?.role],
    );

    const currentHour = new Date().getHours();
    const greeting =
        currentHour < 12
            ? "Good morning"
            : currentHour < 18
              ? "Good afternoon"
              : "Good evening";

    const displayName =
        `${user?.first_name ?? ""} ${user?.last_name ?? ""}`.trim() || "there";

    const navigateTo = (path: string) => {
        navigate(path);
    };

    // Determine which "phase" to render — drives the AnimatePresence key
    const isDataReady = !!dashboardData && !!statsData && !!roomsData;

    const phase =
        isError || statsError || roomsError
            ? "error"
            : isLoading || !isDataReady
              ? "loading"
              : "content";

    return (
        <AnimatePresence mode="wait">
            {phase === "error" && (
                <motion.div
                    key="error"
                    variants={fadeVariants}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                >
                    <DashboardError onRetry={() => window.location.reload()} />
                </motion.div>
            )}

            {phase === "loading" && (
                <motion.div
                    key="skeleton"
                    variants={fadeVariants}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                >
                    <DashboardSkeleton />
                </motion.div>
            )}

            {phase === "content" && (
                <motion.div
                    key="content"
                    variants={containerVariants}
                    initial="hidden"
                    animate="show"
                    className="space-y-3 -mt-1"
                >
                    {/* PAGE LABEL */}
                    <motion.div variants={itemVariants} className="mb-1">
                        <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">
                            Dashboard
                        </p>

                        <h1 className="text-xl font-semibold text-gray-800 mt-0.5">
                            {greeting},{" "}
                            <AnimatePresence mode="wait" initial={false}>
                                <motion.span
                                    key={displayName}
                                    initial={{ opacity: 0, y: 6 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -6 }}
                                    transition={{
                                        duration: 0.3,
                                        ease: "easeOut",
                                    }}
                                    className="inline-block"
                                >
                                    {displayName}
                                </motion.span>
                            </AnimatePresence>
                            <motion.span
                                aria-hidden="true"
                                className="inline-block ml-1.5 origin-[70%_70%]"
                                animate={{ rotate: [0, 18, -8, 18, -8, 0] }}
                                transition={{
                                    duration: 1.4,
                                    repeat: Infinity,
                                    repeatDelay: 2.6,
                                    ease: "easeInOut",
                                }}
                            >
                                👋
                            </motion.span>
                        </h1>

                        <p className="text-sm text-gray-500 mt-0.5">
                            A quick overview of room operations, bookings, and
                            financial performance.
                        </p>
                    </motion.div>

                    {/* 1. STAT CARDS (animates its own cards in sequentially too) */}
                    <motion.div variants={itemVariants}>
                        <StatCardsGrid
                            stats={stats}
                            occupancy={occupancy}
                            role={user?.role ?? "staff"}
                        />
                    </motion.div>

                    {/* 2. ROOM GRID + ROOM CHART — each comes in one after the other */}
                    <motion.div
                        variants={rowContainerVariants}
                        className="grid grid-cols-1 lg:grid-cols-3 gap-2 mt-6 items-stretch"
                    >
                        <motion.div
                            variants={itemVariants}
                            className="lg:col-span-2 flex flex-col gap-2"
                        >
                            <RoomStatusGrid rooms={roomsData || []} />
                            <div className="grid grid-cols-1 lg:grid-cols-5 gap-2 flex-1">
                                <div className="lg:col-span-3 flex flex-col">
                                    <RoomStatusChart data={roomStatus} />
                                </div>
                                <div className="lg:col-span-2 flex flex-col">
                                    <RecentActivityCard
                                        activities={recentActivity}
                                    />
                                </div>
                            </div>

                            {/* Insights at the bottom of the Room Status Panel */}
                            <motion.div variants={itemVariants}>
                                <InsightsCard insights={insights} />
                            </motion.div>
                        </motion.div>
                        <motion.div
                            variants={itemVariants}
                            className="lg:col-span-1 relative min-h-[320px] h-full"
                        >
                            <div className="lg:absolute lg:inset-0">
                                <RecentBookingsTable
                                    bookings={recentBookings}
                                    isLoading={false}
                                    navigateTo={navigateTo}
                                />
                            </div>
                        </motion.div>
                    </motion.div>

                    {/* 4. REVENUE CHART */}
                    <motion.div variants={itemVariants} className="mt-8">
                        <RevenueChart
                            data={dashboardData?.financialTrend ?? []}
                            yearlyData={dashboardData?.yearlyTrend ?? []}
                            lastYearData={dashboardData?.lastYearTrend ?? []}
                            role={user?.role ?? "staff"}
                        />
                    </motion.div>

                    {/* 5. OCCUPANCY TREND CHART */}
                    <motion.div variants={itemVariants} className="mt-8">
                        <OccupancyTrendChart
                            data={occupancyTrend}
                            yearData={dashboardData?.thisYearTrend ?? []}
                            role={user?.role ?? "staff"}
                        />
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}