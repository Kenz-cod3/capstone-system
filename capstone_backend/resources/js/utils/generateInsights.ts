// ============================================
// TYPES
// ============================================

export type Insight = {
    id: string;
    type: "positive" | "warning" | "danger" | "info";
    message: string;
};

export interface InsightStats {
    revenue?: number | null;
    expenses?: number | null;
    profit?: number | null;
    revenue_change?: number | null;
    expenses_change?: number | null;
    profit_change?: number | null;
    bookings?: number | null;
    guests?: number | null;
}

export interface InsightRoomStatus {
    name?: string | null;
    value?: number | null;
}

export interface InsightRoom {
    status?: string | null;
    room_number?: string | number | null;
    expected_checkout_at?: string | null;
}

export interface InsightTrendPoint {
    occupancy?: number | null;
    fullDate?: string | null;
}

export interface InsightFinancialPoint {
    date?: string | null;
    revenue?: number | null;
    expenses?: number | null;
    profit?: number | null;
}

export interface InsightInput {
    stats?: InsightStats | null;
    occupancy?: number | null;
    roomStatus?: readonly InsightRoomStatus[] | null;
    rooms?: readonly InsightRoom[] | null;
    trend?: readonly InsightTrendPoint[] | null;
    thirtyDayTrend?: readonly InsightTrendPoint[] | null;
    financialTrend?: readonly InsightFinancialPoint[] | null;
    recentActivity?: readonly unknown[] | null;
}

// ============================================
// THRESHOLDS
// ============================================

const QUEUED_ROOMS_WARNING_THRESHOLD = 5;
const OCCUPANCY_DELTA_POINTS = 10;
const EXPENSES_GROWTH_WARNING_THRESHOLD = 10; // percent
const LOW_PROFIT_MARGIN_THRESHOLD = 10; // percent
const BUSIEST_DAY_MIN_DAYS = 14;
const MAX_ROOM_NUMBERS_SHOWN = 3;
const OCCUPANCY_AVERAGE_DAYS = 7;

// ============================================
// HELPERS
// ============================================

const SEVERITY: Record<Insight["type"], number> = {
    danger: 0,
    warning: 1,
    info: 2,
    positive: 3,
};

const WEEKDAY_NAMES = [
    "Sundays",
    "Mondays",
    "Tuesdays",
    "Wednesdays",
    "Thursdays",
    "Fridays",
    "Saturdays",
] as const;

const toNumber = (value: unknown): number | null =>
    typeof value === "number" && Number.isFinite(value) ? value : null;

const pluralize = (count: number, singular: string, plural: string): string =>
    count === 1 ? singular : plural;

const formatPercent = (value: number): string => {
    const rounded = Math.round(value * 10) / 10;
    return Number.isInteger(rounded)
        ? `${rounded}%`
        : `${rounded.toFixed(1)}%`;
};

const formatPeso = (value: number): string =>
    new Intl.NumberFormat("en-PH", {
        style: "currency",
        currency: "PHP",
        maximumFractionDigits: 0,
    }).format(Math.abs(value));

const parseTimestamp = (value?: string | null): Date | null => {
    if (!value) return null;

    // Laravel often returns "YYYY-MM-DD HH:mm:ss"; Safari prefers a "T".
    const normalized = value.includes("T") ? value : value.replace(" ", "T");
    const date = new Date(normalized);

    return Number.isNaN(date.getTime()) ? null : date;
};

const weekdayFromDate = (value?: string | null): number | null => {
    if (!value) return null;

    const datePart = value.slice(0, 10);
    const date = new Date(`${datePart}T00:00:00`);

    return Number.isNaN(date.getTime()) ? null : date.getDay();
};

const getRoomStatusValue = (
    roomStatus: readonly InsightRoomStatus[] | null | undefined,
    name: string,
): number | null => {
    if (!roomStatus) return null;

    const entry = roomStatus.find(
        (item) => (item.name ?? "").toLowerCase() === name.toLowerCase(),
    );

    return toNumber(entry?.value);
};

// ============================================
// GENERATOR
// ============================================

export function generateInsights(
    input: InsightInput,
    role: string,
): Insight[] {
    const insights: Insight[] = [];
    const now = Date.now();

    const rooms = input.rooms ?? [];
    const roomStatus = input.roomStatus;
    const stats = input.stats;

    // ---------- OPERATIONS (admin + staff) ----------

    // Overdue checkouts
    const overdueRooms = rooms.filter((room) => {
        if (room.status !== "occupied") return false;

        const checkout = parseTimestamp(room.expected_checkout_at);
        return checkout !== null && checkout.getTime() < now;
    });

    if (overdueRooms.length > 0) {
        const roomNumbers = overdueRooms
            .map((room) => room.room_number)
            .filter(
                (roomNumber): roomNumber is string | number =>
                    roomNumber !== null &&
                    roomNumber !== undefined &&
                    String(roomNumber).trim() !== "",
            )
            .map(String);

        const count = overdueRooms.length;
        let message = `${count} ${pluralize(
            count,
            "room is",
            "rooms are",
        )} overdue for checkout`;

        if (roomNumbers.length > 0) {
            const shown = roomNumbers.slice(0, MAX_ROOM_NUMBERS_SHOWN);
            const remaining = roomNumbers.length - shown.length;
            const list =
                remaining > 0
                    ? `${shown.join(", ")} +${remaining} more`
                    : shown.join(", ");

            message += ` (${list})`;
        }

        insights.push({
            id: "overdue-checkouts",
            type: "danger",
            message,
        });
    }

    // Queued rooms waiting for housekeeping
    const queuedRooms = getRoomStatusValue(roomStatus, "Preparing");

    if (
        queuedRooms !== null &&
        queuedRooms >= QUEUED_ROOMS_WARNING_THRESHOLD
    ) {
        insights.push({
            id: "queued-rooms",
            type: "warning",
            message: `${queuedRooms} ${pluralize(
                queuedRooms,
                "room is",
                "rooms are",
            )} waiting for housekeeping`,
        });
    }

    // Rooms under maintenance
    const maintenanceRooms = getRoomStatusValue(roomStatus, "Maintenance");

    if (maintenanceRooms !== null && maintenanceRooms > 0) {
        insights.push({
            id: "maintenance-rooms",
            type: "info",
            message: `${maintenanceRooms} ${pluralize(
                maintenanceRooms,
                "room is",
                "rooms are",
            )} under maintenance and not bookable`,
        });
    }

    // No available rooms (only when there are rooms at all)
    const availableRooms = getRoomStatusValue(roomStatus, "Available");
    const totalRooms = (roomStatus ?? []).reduce(
        (total, item) => total + (toNumber(item.value) ?? 0),
        0,
    );

    if (availableRooms !== null && totalRooms > 0 && availableRooms === 0) {
        insights.push({
            id: "no-available-rooms",
            type: "warning",
            message: "No rooms available right now (fully booked)",
        });
    }

    // Occupancy vs the 7-day average
    const occupancy = toNumber(input.occupancy);
    const recentOccupancy = (input.trend ?? [])
        .slice(-OCCUPANCY_AVERAGE_DAYS)
        .map((point) => toNumber(point.occupancy))
        .filter((value): value is number => value !== null);

    if (occupancy !== null && recentOccupancy.length > 0) {
        const average =
            recentOccupancy.reduce((total, value) => total + value, 0) /
            recentOccupancy.length;
        const difference = occupancy - average;

        if (difference >= OCCUPANCY_DELTA_POINTS) {
            insights.push({
                id: "occupancy-above-average",
                type: "positive",
                message: `Occupancy is ${Math.round(
                    difference,
                )} points above the 7-day average (${formatPercent(
                    average,
                )})`,
            });
        } else if (difference <= -OCCUPANCY_DELTA_POINTS) {
            insights.push({
                id: "occupancy-below-average",
                type: "warning",
                message: `Occupancy is ${Math.round(
                    Math.abs(difference),
                )} points below the 7-day average (${formatPercent(
                    average,
                )})`,
            });
        }
    }

    // ---------- FINANCE (admin only) ----------

    if (role !== "staff") {
        const revenueChange = toNumber(stats?.revenue_change);
        const expensesChange = toNumber(stats?.expenses_change);
        const revenue = toNumber(stats?.revenue);
        const profit = toNumber(stats?.profit);

        if (revenueChange !== null && revenueChange > 0) {
            insights.push({
                id: "revenue-up",
                type: "positive",
                message: `Revenue is up ${formatPercent(
                    revenueChange,
                )} vs the previous period`,
            });
        } else if (revenueChange !== null && revenueChange < 0) {
            insights.push({
                id: "revenue-down",
                type: "warning",
                message: `Revenue is down ${formatPercent(
                    Math.abs(revenueChange),
                )} vs the previous period`,
            });
        }

        if (
            revenueChange !== null &&
            expensesChange !== null &&
            expensesChange > revenueChange &&
            expensesChange > EXPENSES_GROWTH_WARNING_THRESHOLD
        ) {
            insights.push({
                id: "expenses-growing-faster",
                type: "warning",
                message: "Expenses are growing faster than revenue",
            });
        }

        if (profit !== null && profit < 0) {
            insights.push({
                id: "profit-negative",
                type: "danger",
                message: `You are operating at a loss (${formatPeso(
                    profit,
                )} below break-even)`,
            });
        } else if (
            profit !== null &&
            revenue !== null &&
            revenue > 0
        ) {
            const profitMargin = (profit / revenue) * 100;

            if (profitMargin < LOW_PROFIT_MARGIN_THRESHOLD) {
                insights.push({
                    id: "low-profit-margin",
                    type: "warning",
                    message: `Profit margin is only ${formatPercent(
                        profitMargin,
                    )}, below the ${LOW_PROFIT_MARGIN_THRESHOLD}% target`,
                });
            }
        }

        // Busiest day of the week from the last 30 days
        const weekdayStats = new Map<
            number,
            { total: number; count: number }
        >();

        for (const point of input.thirtyDayTrend ?? []) {
            const pointOccupancy = toNumber(point.occupancy);
            const weekday = weekdayFromDate(point.fullDate);

            if (pointOccupancy === null || weekday === null) continue;

            const current = weekdayStats.get(weekday) ?? {
                total: 0,
                count: 0,
            };

            weekdayStats.set(weekday, {
                total: current.total + pointOccupancy,
                count: current.count + 1,
            });
        }

        let dayCount = 0;
        for (const value of weekdayStats.values()) {
            dayCount += value.count;
        }

        if (dayCount >= BUSIEST_DAY_MIN_DAYS) {
            let bestWeekday: number | null = null;
            let bestAverage = -1;

            for (const [weekday, value] of weekdayStats) {
                const average = value.total / value.count;

                if (average > bestAverage) {
                    bestAverage = average;
                    bestWeekday = weekday;
                }
            }

            const bestDayName =
                bestWeekday !== null
                    ? WEEKDAY_NAMES[bestWeekday]
                    : undefined;

            if (bestDayName && bestAverage > 0) {
                insights.push({
                    id: "busiest-day",
                    type: "info",
                    message: `${bestDayName} are your busiest day (avg ${formatPercent(
                        bestAverage,
                    )} occupancy)`,
                });
            }
        }
    }

    return insights.sort(
        (left, right) => SEVERITY[left.type] - SEVERITY[right.type],
    );
}
