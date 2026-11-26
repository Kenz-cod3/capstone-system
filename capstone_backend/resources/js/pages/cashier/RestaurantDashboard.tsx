/**
 * Restaurant Dashboard — "Ticket Rail" design (matches Order & Menu management)
 * Fully theme-aware: uses CSS variables from index.css so it swaps
 * automatically between light/dark when <html> gets the `dark` class.
 */

import React, { useEffect, useState } from "react";
import api from "@/services/api";
import {
    ShoppingBag,
    TrendingUp,
    Clock3,
    TriangleAlert,
    Package,
    PhilippinePeso,
    Loader2,
    RefreshCcw,
    CheckCircle2,
    PackageX,
} from "lucide-react";

// 👇 IMPORT YOUR PAGE LOADER HERE (adjust the path if needed)
import PageLoader from "@/components/PageLoader";

const DARK_MINT = "#146C4B";

const STATUS_META: Record<
    string,
    { text: string; bg: string; dot: string; darkText: string; darkBg: string; darkDot: string }
> = {
    pending: {
        text: "#8a5a0f",
        bg: "#fbf1de",
        dot: "#c1861f",
        darkText: "#facc15",
        darkBg: "rgba(234,179,8,0.12)",
        darkDot: "#facc15",
    },
    preparing: {
        text: "#2a4f78",
        bg: "#e7eef7",
        dot: "#3b6ea5",
        darkText: "#93c5fd",
        darkBg: "rgba(59,130,246,0.12)",
        darkDot: "#60a5fa",
    },
    served: {
        text: "#5e3c66",
        bg: "#f1e9f4",
        dot: "#845a8f",
        darkText: "#d8b4fe",
        darkBg: "rgba(168,85,247,0.12)",
        darkDot: "#c084fc",
    },
    paid: {
        text: "#155c42",
        bg: "#e4f3ec",
        dot: "#1f7a5c",
        darkText: "#4ade9d",
        darkBg: "rgba(62,207,142,0.12)",
        darkDot: "#3ECF8E",
    },
    cancelled: {
        text: "#8a3226",
        bg: "#fbe9e6",
        dot: "#a1402f",
        darkText: "#f08a7a",
        darkBg: "rgba(239,68,68,0.14)",
        darkDot: "#ef4444",
    },
};

function statusMeta(status: string, isDark: boolean) {
    // 1. Fallback to a guaranteed object if the status isn't found
    const m = STATUS_META[status] || {
        text: "#8a5a0f",
        bg: "#fbf1de",
        dot: "#c1861f",
        darkText: "#facc15",
        darkBg: "rgba(234,179,8,0.12)",
        darkDot: "#facc15",
    };

    return {
        text: isDark ? m.darkText : m.text,
        bg: isDark ? m.darkBg : m.bg,
        dot: isDark ? m.darkDot : m.dot,
    };
}

export default function RestaurantDashboard() {
    const [orders, setOrders] = useState<any[]>([]);
    const [menu, setMenu] = useState<any[]>([]);
    const [shift, setShift] = useState<any>(null);
    const [stats, setStats] = useState<any>(null);
    const [ordersTotal, setOrdersTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    // Track dark mode via the .dark class on <html>
    const [isDark, setIsDark] = useState(
        () =>
            typeof document !== "undefined" &&
            document.documentElement.classList.contains("dark"),
    );

    useEffect(() => {
        const observer = new MutationObserver(() => {
            setIsDark(
                document.documentElement.classList.contains("dark"),
            );
        });
        observer.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ["class"],
        });
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        try {
            const [ordersRes, menuRes, shiftRes, statsRes] = await Promise.all([
                api.get("/orders", { params: { per_page: 100 } }),
                api.get("/menu-items"),
                api.get("/orders/shift-summary").catch(() => null),
                api.get("/orders/stats").catch(() => null),
            ]);

            setOrders(ordersRes.data.data);
            setOrdersTotal(ordersRes.data.total ?? ordersRes.data.data.length);
            setStats(statsRes?.data ?? null);
            setMenu(menuRes.data);
            setShift(shiftRes?.data ?? null);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const handleRefresh = async () => {
        setRefreshing(true);
        await fetchData();
    };

    // COMPUTATIONS
    const totalOrders = ordersTotal;
    const totalSales = Number(stats?.total_revenue ?? 0);
    const pendingOrders = orders.filter(
        (o) => o.order_status === "pending",
    ).length;
    const paidOrders = Number(stats?.total_orders ?? 0);

    const lowStock = menu.filter(
        (item) => item.stock_quantity <= (item.low_stock_threshold || 5),
    );
    const outOfStock = menu.filter((item) => item.stock_quantity === 0);

    const recentOrders = [...orders]
        .sort(
            (a, b) =>
                new Date(b.created_at).getTime() -
                new Date(a.created_at).getTime(),
        )
        .slice(0, 5);

    const formatCurrency = (amount: number) =>
        new Intl.NumberFormat("en-PH", {
            style: "currency",
            currency: "PHP",
            minimumFractionDigits: 2,
        }).format(amount);

    // 👇 REPLACED THE LOADER WITH YOUR CUSTOM PAGE LOADER
    if (loading) {
        return <PageLoader />;
    }

    return (
        <div className="min-h-screen bg-[color:var(--app-bg)]">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
                {/* Header */}
                <div className="mb-7 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-5">
                    <div>
                        <p className="text-[11px] font-semibold tracking-[0.18em] text-[color:var(--brand-text)] uppercase mb-1 font-['IBM_Plex_Mono']">
                            Overview
                        </p>
                        <h1 className="font-['Space_Grotesk'] text-[28px] font-semibold text-[color:var(--ink)] tracking-tight m-0">
                            Restaurant dashboard
                        </h1>
                        <p className="text-[13px] text-[color:var(--ink-3)] mt-1">
                            A snapshot of orders, sales, and stock right now
                        </p>
                    </div>

                    <button
                        onClick={handleRefresh}
                        disabled={refreshing}
                        className="flex items-center gap-2 px-4 py-2.5 bg-[color:var(--panel)] border border-[color:var(--border-soft)] rounded-lg text-[color:var(--ink-3)] text-[13px] font-medium hover:bg-[color:var(--panel-hover)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <RefreshCcw
                            className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
                        />
                        Refresh
                    </button>
                </div>

                {/* Current shift */}
                <div className="mb-5">
                    <div className="flex items-center justify-between mb-2">
                        <p className="text-[11px] font-semibold tracking-[0.18em] text-[color:var(--brand-text)] uppercase font-['IBM_Plex_Mono']">
                            Current shift
                            {shift?.has_shift && ` · ${shift.shift_number}`}
                        </p>
                        {shift?.has_shift && (
                            <span
                                className="text-[10px] font-semibold px-2 py-0.5 rounded-full font-['IBM_Plex_Mono'] border"
                                style={
                                    shift.remitted
                                        ? {
                                              backgroundColor: isDark
                                                  ? "rgba(62,207,142,0.12)"
                                                  : "#e4f3ec",
                                              color: isDark
                                                  ? "#4ade9d"
                                                  : "#155c42",
                                              borderColor: isDark
                                                  ? "rgba(62,207,142,0.3)"
                                                  : "#cfeedd",
                                          }
                                        : {
                                              backgroundColor: isDark
                                                  ? "rgba(234,179,8,0.12)"
                                                  : "#fbf1de",
                                              color: isDark
                                                  ? "#facc15"
                                                  : "#8a5a0f",
                                              borderColor: isDark
                                                  ? "rgba(234,179,8,0.3)"
                                                  : "#ecd9b0",
                                          }
                                }
                            >
                                {shift.remitted
                                    ? "Remitted"
                                    : "Not yet remitted"}
                            </span>
                        )}
                    </div>

                    {!shift?.has_shift ? (
                        <div
                            className="rounded-lg px-4 py-3 text-[13px] border"
                            style={{
                                backgroundColor: isDark
                                    ? "rgba(234,179,8,0.12)"
                                    : "#fbf1de",
                                borderColor: isDark
                                    ? "rgba(234,179,8,0.3)"
                                    : "#ecd9b0",
                                color: isDark ? "#facc15" : "#8a5a0f",
                            }}
                        >
                            No open shift. Open a shift to start counting sales
                            and cash.
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            {[
                                ["Shift sales", shift.total_sales],
                                ["Cash sales", shift.cash_sales],
                                ["Online sales", shift.online_sales],
                                ["Cash on drawer", shift.cash_on_drawer],
                            ].map(([label, val]: any) => (
                                <div
                                    key={label}
                                    className="rounded-lg p-4"
                                    style={{ backgroundColor: DARK_MINT }}
                                >
                                    <p className="text-[10px] font-semibold tracking-[0.16em] text-white/70 uppercase font-['IBM_Plex_Mono'] mb-1">
                                        {label}
                                    </p>
                                    <p className="font-['IBM_Plex_Mono'] text-xl font-semibold text-white tabular-nums">
                                        {formatCurrency(Number(val || 0))}
                                    </p>
                                    {label === "Shift sales" && (
                                        <p className="text-[11px] text-white/70 mt-1 font-['IBM_Plex_Mono']">
                                            {shift.total_orders} orders
                                        </p>
                                    )}
                                    {label === "Cash on drawer" && (
                                        <p className="text-[11px] text-white/70 mt-1 font-['IBM_Plex_Mono']">
                                            Started with{" "}
                                            {formatCurrency(
                                                Number(shift.starting_cash || 0),
                                            )}
                                        </p>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Stat cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
                    {/* Total Orders */}
                    <div className="bg-[color:var(--panel)] rounded-lg p-4 border border-[color:var(--border-soft)]">
                        <div className="flex items-center justify-between mb-2">
                            <p className="text-[10.5px] font-semibold text-[color:var(--ink-4)] uppercase tracking-wide font-['IBM_Plex_Mono']">
                                Total orders
                            </p>
                            <ShoppingBag className="w-4 h-4 text-[color:var(--ink-4)]" />
                        </div>
                        <p className="font-['Space_Grotesk'] text-xl font-semibold text-[color:var(--ink)] tabular-nums mb-2">
                            {totalOrders}
                        </p>
                        <div className="flex items-center gap-2 text-[11px] font-['IBM_Plex_Mono']">
                            <span className="text-[#1f7a5c] dark:text-[#4ade9d]">
                                Paid {paidOrders}
                            </span>
                            <span className="text-[color:var(--border-soft)]">
                                ·
                            </span>
                            <span className="text-[#c1861f] dark:text-[#facc15]">
                                Pending {pendingOrders}
                            </span>
                        </div>
                    </div>

                    {/* Total Sales */}
                    <div className="bg-[color:var(--panel)] rounded-lg p-4 border border-[color:var(--border-soft)]">
                        <div className="flex items-center justify-between mb-2">
                            <p className="text-[10.5px] font-semibold text-[color:var(--ink-4)] uppercase tracking-wide font-['IBM_Plex_Mono']">
                                Total sales
                            </p>
                            <PhilippinePeso className="w-4 h-4 text-[color:var(--ink-4)]" />
                        </div>
                        <p className="font-['Space_Grotesk'] text-xl font-semibold text-[color:var(--ink)] tabular-nums mb-2">
                            {formatCurrency(totalSales)}
                        </p>
                        <div className="text-[11px] text-[color:var(--ink-4)] font-['IBM_Plex_Mono']">
                            From {paidOrders} paid orders
                        </div>
                    </div>

                    {/* Pending Orders */}
                    <div className="bg-[color:var(--panel)] rounded-lg p-4 border border-[color:var(--border-soft)]">
                        <div className="flex items-center justify-between mb-2">
                            <p className="text-[10.5px] font-semibold text-[color:var(--ink-4)] uppercase tracking-wide font-['IBM_Plex_Mono']">
                                Pending orders
                            </p>
                            <Clock3 className="w-4 h-4 text-[color:var(--ink-4)]" />
                        </div>
                        <p className="font-['Space_Grotesk'] text-xl font-semibold text-[color:var(--ink)] tabular-nums mb-2">
                            {pendingOrders}
                        </p>
                        {pendingOrders > 0 && (
                            <div className="text-[11px] text-[color:var(--warn-ink)] font-['IBM_Plex_Mono']">
                                Needs attention
                            </div>
                        )}
                    </div>

                    {/* Low Stock */}
                    <div className="bg-[color:var(--panel)] rounded-lg p-4 border border-[color:var(--border-soft)]">
                        <div className="flex items-center justify-between mb-2">
                            <p className="text-[10.5px] font-semibold text-[color:var(--ink-4)] uppercase tracking-wide font-['IBM_Plex_Mono']">
                                Low stock items
                            </p>
                            <TriangleAlert className="w-4 h-4 text-[color:var(--ink-4)]" />
                        </div>
                        <p className="font-['Space_Grotesk'] text-xl font-semibold text-[color:var(--ink)] tabular-nums mb-2">
                            {lowStock.length}
                        </p>
                        {lowStock.length > 0 && (
                            <div className="text-[11px] text-[color:var(--danger-ink)] font-['IBM_Plex_Mono']">
                                {outOfStock.length} out of stock
                            </div>
                        )}
                    </div>
                </div>

                {/* Two column layout */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Low Stock Items */}
                    <div className="bg-[color:var(--panel)] rounded-lg border border-[color:var(--border-soft)] overflow-hidden">
                        <div className="px-5 py-4 border-b border-[color:var(--border-soft)] flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <Package className="w-4 h-4 text-[color:var(--danger-ink)]" />
                                <h2 className="font-['Space_Grotesk'] text-[15px] font-semibold text-[color:var(--ink)]">
                                    Low stock items
                                </h2>
                            </div>
                            <span className="text-[11px] text-[color:var(--ink-4)] font-['IBM_Plex_Mono']">
                                {lowStock.length} need attention
                            </span>
                        </div>

                        <div className="p-4">
                            {lowStock.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-10">
                                    <CheckCircle2 className="h-10 w-10 text-[color:var(--brand-text)] mb-3" />
                                    <p className="text-[color:var(--ink-4)] text-sm">
                                        All stock levels are healthy
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {lowStock.map((item) => {
                                        const zero =
                                            item.stock_quantity === 0;
                                        return (
                                            <div
                                                key={item.id}
                                                className="flex items-center justify-between p-3 bg-[color:var(--panel-hover)] rounded-md"
                                            >
                                                <div className="flex-1">
                                                    <p className="text-sm font-medium text-[color:var(--ink)]">
                                                        {item.name}
                                                    </p>
                                                    <p className="text-[11px] text-[color:var(--ink-4)] mt-0.5 font-['IBM_Plex_Mono']">
                                                        threshold{" "}
                                                        {item.low_stock_threshold ||
                                                            5}
                                                    </p>
                                                </div>
                                                <div className="text-right">
                                                    <span
                                                        className="text-sm font-semibold font-['IBM_Plex_Mono']"
                                                        style={{
                                                            color: zero
                                                                ? isDark
                                                                    ? "#f08a7a"
                                                                    : "#a1402f"
                                                                : isDark
                                                                  ? "#facc15"
                                                                  : "#8a5a0f",
                                                        }}
                                                    >
                                                        {item.stock_quantity}{" "}
                                                        left
                                                    </span>
                                                    {zero && (
                                                        <p className="text-[11px] text-[color:var(--danger-ink)] mt-0.5 flex items-center justify-end gap-1">
                                                            <PackageX className="w-3 h-3" />
                                                            Out of stock
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Recent Orders */}
                    <div className="bg-[color:var(--panel)] rounded-lg border border-[color:var(--border-soft)] overflow-hidden">
                        <div className="px-5 py-4 border-b border-[color:var(--border-soft)] flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <ShoppingBag className="w-4 h-4 text-[color:var(--ink-4)]" />
                                <h2 className="font-['Space_Grotesk'] text-[15px] font-semibold text-[color:var(--ink)]">
                                    Recent orders
                                </h2>
                            </div>
                            <span className="text-[11px] text-[color:var(--ink-4)] font-['IBM_Plex_Mono']">
                                Last 5
                            </span>
                        </div>

                        <div className="p-4">
                            {recentOrders.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-10">
                                    <ShoppingBag className="h-10 w-10 text-[color:var(--border-soft)] mb-3" />
                                    <p className="text-[color:var(--ink-4)] text-sm">
                                        No orders yet
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {recentOrders.map((order) => {
                                        const meta = statusMeta(
                                            order.order_status,
                                            isDark,
                                        );
                                        return (
                                            <div
                                                key={order.id}
                                                className="flex items-center justify-between p-3 bg-[color:var(--panel-hover)] rounded-md hover:opacity-90 transition-opacity"
                                            >
                                                <div className="flex-1">
                                                    <div className="flex items-center gap-2 mb-1">
                                                        <span className="font-['IBM_Plex_Mono'] font-semibold text-[color:var(--ink-2)] bg-[color:var(--panel)] border border-[color:var(--border-strong)] px-2 py-0.5 rounded text-xs">
                                                            {order.order_number ||
                                                                `#${order.id}`}
                                                        </span>
                                                        <span
                                                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold"
                                                            style={{
                                                                backgroundColor:
                                                                    meta.bg,
                                                                color: meta.text,
                                                            }}
                                                        >
                                                            <span
                                                                className="w-1.5 h-1.5 rounded-full"
                                                                style={{
                                                                    backgroundColor:
                                                                        meta.dot,
                                                                }}
                                                            />
                                                            {order.order_status}
                                                        </span>
                                                    </div>
                                                    <p className="text-[11px] text-[color:var(--ink-4)] font-['IBM_Plex_Mono']">
                                                        {new Date(
                                                            order.created_at ||
                                                                order.order_date,
                                                        ).toLocaleString()}
                                                    </p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="font-['IBM_Plex_Mono'] font-semibold text-sm text-[color:var(--brand-text)] tabular-nums">
                                                        {formatCurrency(
                                                            parseFloat(
                                                                order.total_amount ||
                                                                    0,
                                                            ),
                                                        )}
                                                    </p>
                                                    <p className="text-[11px] text-[color:var(--ink-4)] mt-0.5 font-['IBM_Plex_Mono']">
                                                        {order.items?.length ||
                                                            0}{" "}
                                                        items
                                                    </p>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Additional stats */}
                <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div
                        className="rounded-lg p-5 flex items-center justify-between"
                        style={{ backgroundColor: DARK_MINT }}
                    >
                        <div>
                            <p className="text-[10px] font-semibold tracking-[0.16em] text-white/70 uppercase font-['IBM_Plex_Mono'] mb-1">
                                Avg order value
                            </p>
                            <p className="font-['IBM_Plex_Mono'] text-xl font-semibold text-white tabular-nums">
                                {formatCurrency(
                                    paidOrders > 0 ? totalSales / paidOrders : 0,
                                )}
                            </p>
                        </div>
                        <TrendingUp className="w-6 h-6 text-white/70" />
                    </div>

                    <div
                        className="rounded-lg p-5 flex items-center justify-between"
                        style={{ backgroundColor: DARK_MINT }}
                    >
                        <div>
                            <p className="text-[10px] font-semibold tracking-[0.16em] text-white/70 uppercase font-['IBM_Plex_Mono'] mb-1">
                                Menu items
                            </p>
                            <p className="font-['IBM_Plex_Mono'] text-xl font-semibold text-white tabular-nums">
                                {menu.length}
                            </p>
                        </div>
                        <Package className="w-6 h-6 text-white/70" />
                    </div>

                    <div
                        className="rounded-lg p-5 flex items-center justify-between"
                        style={{ backgroundColor: DARK_MINT }}
                    >
                        <div>
                            <p className="text-[10px] font-semibold tracking-[0.16em] text-white/70 uppercase font-['IBM_Plex_Mono'] mb-1">
                                Completion rate
                            </p>
                            <p className="font-['IBM_Plex_Mono'] text-xl font-semibold text-white tabular-nums">
                                {totalOrders > 0
                                    ? Math.round(
                                          (paidOrders / totalOrders) * 100,
                                      )
                                    : 0}
                                %
                            </p>
                        </div>
                        <TrendingUp className="w-6 h-6 text-white/70" />
                    </div>
                </div>
            </div>
        </div>
    );
}