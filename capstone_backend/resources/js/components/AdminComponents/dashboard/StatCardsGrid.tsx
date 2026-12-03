import React from "react";
import { motion } from "framer-motion";
import StatCard from "./StatCard";
import { useShiftModalOpen } from "../../StaffComponents/ShiftContext";

//---------TYPES---->
interface RemitSummary {
    pending_count: number;
    pending_amount: number;
    received_amount: number;
    discrepancy_count: number;
}

interface DashboardStats {
    guests: number;
    rooms: number;
    bookings: number;
    revenue: number;
    expenses: number;
    profit: number;
    cash_on_drawer?: number;
    shift_scope?: "current" | "last_closed" | "none" | null;
    shift_number?: string | null;
    remittances?: {
        all: RemitSummary;
        inn: RemitSummary;
        restaurant: RemitSummary;
    } | null;

    revenue_change: number;
    expenses_change: number;
    profit_change: number;
}

type CardKind = "money" | "percent" | "count";

interface CardData {
    key: string; // stable key (hindi nagbabago kahit mag-iba ang label)
    label: string;
    kind: CardKind;
    value: string;
    change: string;
    trend: "up" | "down" | "neutral";
    description: string;
}

//---------ANIMATION VARIANTS---->
const gridContainerVariants = {
    hidden: {},
    show: {
        transition: {
            staggerChildren: 0.09,
            delayChildren: 0.05,
        },
    },
};

const cardItemVariants = {
    hidden: { opacity: 0, y: 16, scale: 0.96 },
    show: {
        opacity: 1,
        y: 0,
        scale: 1,
        transition: {
            duration: 0.4,
            ease: [0.22, 1, 0.36, 1] as const,
        },
    },
};

//---------COMPONENT---->
export default function StatCardsGrid({
    stats: rawStats,
    occupancy,
    role,
    cardRounded = "xl",
    gap = 2,
}: {
    stats: DashboardStats | undefined;
    occupancy: number;
    role: string;
    cardRounded?: "none" | "sm" | "md" | "lg" | "xl" | "2xl" | "3xl";
    gap?: number;
}) {
    const isStaff = role === "staff";

    //---------ZERO WHILE SHIFT MODAL IS OPEN---->
    // Staff: 0 habang bukas ang modal. Pag nag-click ng View Only / Open Shift,
    // magsasara ang modal at magco-count up ang cards papunta sa totoong values.
    const modalOpen = useShiftModalOpen();
    const hideData = isStaff && modalOpen;
    const stats = hideData ? undefined : rawStats;

    //---------FORMAT CURRENCY---->
    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat("en-PH", {
            style: "currency",
            currency: "PHP",
            minimumFractionDigits: 0,
        }).format(amount);
    };

    //---------FORMAT CHANGE (%)---->
    const formatChange = (val: number) => {
        if (val === 0) return "0.0%";
        const sign = val > 0 ? "+" : "";
        return `${sign}${val.toFixed(1)}%`;
    };

    //---------TREND LOGIC---->
    // invert = true para sa expenses (tumaas ang gastos = "down" / masama)
    const getTrend = (val: number, invert = false): CardData["trend"] => {
        if (val === 0) return "neutral";
        const isUp = val > 0;
        return (invert ? !isUp : isUp) ? "up" : "down";
    };

    //---------STAT CARDS DATA---->
    const statCards: CardData[] = [
        {
            key: "revenue",
            label: isStaff ? "Shift Revenue" : "Total Revenue",
            kind: "money",
            value: formatCurrency(stats?.revenue ?? 0),
            change: formatChange(stats?.revenue_change ?? 0),
            trend: getTrend(stats?.revenue_change ?? 0),
            description: isStaff
                ? "Revenue for this shift"
                : "Revenue for this period",
        },
        {
            key: "expenses",
            label: isStaff ? "Shift Expenses" : "Total Expenses",
            kind: "money",
            value: formatCurrency(stats?.expenses ?? 0),
            change: formatChange(stats?.expenses_change ?? 0),
            trend: getTrend(stats?.expenses_change ?? 0, true),
            description: isStaff
                ? "Expenses for this shift"
                : "Expenses for this period",
        },
        {
            // Staff: Cash on Drawer (hindi profit). Admin: Total Profit.
            key: "profit",
            label: isStaff ? "Cash on Drawer" : "Total Profit",
            kind: "money",
            value: formatCurrency(
                isStaff ? (stats?.cash_on_drawer ?? 0) : (stats?.profit ?? 0),
            ),
            change: formatChange(stats?.profit_change ?? 0),
            trend: getTrend(stats?.profit_change ?? 0),
            description: isStaff
                ? "Cash on hand for this shift"
                : "Revenue left after expenses",
        },
        {
            key: "occupancy",
            label: "Occupancy Rate",
            kind: "percent",
            value: `${hideData ? 0 : (occupancy ?? 0)}`,
            change: "",
            trend: "neutral",
            description: "Rooms currently occupied",
        },
        {
            key: "bookings",
            label: isStaff ? "Active Bookings" : "Total Bookings",
            kind: "count",
            value: (stats?.bookings ?? 0).toString(),
            change: "",
            trend: "neutral",
            description: isStaff
                ? "Bookings active this shift"
                : "Bookings for this period",
        },
        {
            key: "guests",
            label: isStaff ? "Active Guests" : "Total Guests",
            kind: "count",
            value: (stats?.guests ?? 0).toString(),
            change: "",
            trend: "neutral",
            description: isStaff
                ? "Guests currently checked in"
                : "Guests for this period",
        },
    ];

    //---------STAFF: SHIFT LABEL INSTEAD OF % CHANGE---->
    // % change is a weekly, whole-inn figure, which doesn't match shift totals.
    const shiftTag =
        stats?.shift_scope === "current"
            ? "Current shift"
            : stats?.shift_scope === "last_closed"
              ? "Last shift"
              : "No shift";

    const visibleCards: CardData[] = isStaff
        ? statCards.map((c) => ({
              ...c,
              change:
                  c.key === "revenue" || c.key === "expenses" ? shiftTag : "",
              trend: "neutral" as const,
          }))
        : statCards;

    const gapClasses: Record<number, string> = {
        0: "gap-0",
        1: "gap-1",
        2: "gap-2",
        3: "gap-3",
        4: "gap-4",
        5: "gap-5",
        6: "gap-6",
        7: "gap-7",
        8: "gap-8",
    };

    //---------RENDER---->
    return (
        <motion.div
            variants={gridContainerVariants}
            initial="hidden"
            animate="show"
            className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 ${gapClasses[gap] || gapClasses[2]}`}
        >
            {visibleCards.map((stat) => (
                <motion.div key={stat.key} variants={cardItemVariants}>
                    <StatCard
                        label={stat.label}
                        kind={stat.kind}
                        value={stat.value}
                        change={stat.change}
                        trend={stat.trend}
                        rounded={cardRounded}
                        description={stat.description}
                    />
                </motion.div>
            ))}
        </motion.div>
    );
}
