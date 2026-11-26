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
            {/* TOP */}
            <div className="flex justify-end min-h-[22px]">
                <div
                    className={`flex items-center gap-1 text-xs font-medium rounded-full px-2 py-0.5 ${
                        !change ? "hidden" : badgeColor
                    }`}
                >
                    {trend === "up" ? (
                        <ArrowUpRight className="h-3 w-3" />
                    ) : trend === "down" ? (
                        <ArrowDownRight className="h-3 w-3" />
                    ) : null}
                    {change}
                </div>
            </div>

            {/* VALUE */}
            <div className="mt-1">
                <p className="text-2xl relative top-6 font-semibold text-gray-800">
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

                <p className="text-xs text-gray-500 relative top-3">{label}</p>
            </div>
        </div>
    );
}