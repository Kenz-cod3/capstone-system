import React from "react";
import { ArrowUpRight, ArrowDownRight } from "lucide-react";
import CountUp from "react-countup";

type Rounded = "none" | "sm" | "md" | "lg" | "xl" | "2xl" | "3xl";

interface StatCardProps {
    label: string;
    value: string;
    change?: string;
    trend?: "up" | "down" | "neutral";
    kind?: "money" | "percent" | "count";
    rounded?: Rounded;
    description?: string;
}

const roundedClasses: Record<Rounded, string> = {
    none: "rounded-none",
    sm: "rounded-sm",
    md: "rounded-md",
    lg: "rounded-lg",
    xl: "rounded-xl",
    "2xl": "rounded-2xl",
    "3xl": "rounded-3xl",
};

export default function StatCard({
    label,
    value,
    change,
    trend = "neutral",
    kind = "count",
    rounded = "xl",
    description,
}: StatCardProps) {
    const isMoney = kind === "money";
    const isPercent = kind === "percent";
    const isPlaceholder = value === "---------";

    const numericValue =
        parseFloat(String(value).replace(/[^0-9.-]+/g, "")) || 0;

    const decimals = numericValue % 1 !== 0 ? 2 : 0;

    const badgeColor =
        trend === "up"
            ? "bg-emerald-50 text-emerald-600"
            : trend === "down"
              ? "bg-red-50 text-red-600"
              : "bg-gray-100 text-gray-500";

    return (
        <div
            className={`bg-white ${roundedClasses[rounded] || roundedClasses.xl} p-4 border border-gray-200 shadow-sm hover:shadow-md transition flex flex-col`}
        >
            {/* TITLE + CHANGE (stays at the top) */}
            <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 truncate text-xs text-gray-500">
                    {label}
                </p>

                {change && (
                    <span
                        className={`flex items-center gap-0.5 text-[10px] leading-none font-medium rounded-full px-1.5 py-0.5 shrink-0 whitespace-nowrap ${badgeColor}`}
                    >
                        {trend === "up" ? (
                            <ArrowUpRight className="h-2.5 w-2.5" />
                        ) : trend === "down" ? (
                            <ArrowDownRight className="h-2.5 w-2.5" />
                        ) : null}
                        {change}
                    </span>
                )}
            </div>

            {/* VALUE */}
            <div className="mt-3 flex flex-1 flex-col">
                <p className="text-2xl font-semibold text-gray-800">
                    {isPlaceholder ? (
                        "---------"
                    ) : (
                        <CountUp
                            end={numericValue}
                            decimals={decimals}
                            duration={1.2}
                            separator=","
                            prefix={isMoney ? "₱ " : ""}
                            suffix={isPercent ? "%" : ""}
                            preserveValue
                        />
                    )}
                </p>

                {description && (
                    <p className="mt-auto pt-2 text-[11px] text-gray-400 leading-snug">
                        {description}
                    </p>
                )}
            </div>
        </div>
    );
}