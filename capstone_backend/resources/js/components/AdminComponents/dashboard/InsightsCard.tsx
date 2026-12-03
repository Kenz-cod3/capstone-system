import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Lightbulb } from "lucide-react";
import type { Insight } from "@/utils/generateInsights";

const MAX_VISIBLE_INSIGHTS = 4;

const DOT_COLORS: Record<Insight["type"], string> = {
    positive: "bg-emerald-500",
    warning: "bg-amber-500",
    danger: "bg-red-500",
    info: "bg-blue-500",
};

export default function InsightsCard({ insights }: { insights: Insight[] }) {
    const [expanded, setExpanded] = React.useState(false);

    const hasMore = insights.length > MAX_VISIBLE_INSIGHTS;
    const hiddenCount = Math.max(0, insights.length - MAX_VISIBLE_INSIGHTS);

    React.useEffect(() => {
        if (!hasMore) setExpanded(false);
    }, [hasMore]);

    const allInsights: Insight[] =
        insights.length > 0
            ? insights
            : [
                  {
                      id: "all-good",
                      type: "positive",
                      message: "Everything looks good today.",
                  },
              ];

    const visibleInsights =
        expanded || !hasMore
            ? allInsights
            : allInsights.slice(0, MAX_VISIBLE_INSIGHTS);

    return (
        <div className="bg-white rounded-2xl p-5 text-gray-800 shadow-sm border border-gray-200">
            <div className="mb-3">
                <div className="flex items-center gap-2">
                    <Lightbulb className="h-4 w-4 text-amber-500" />
                    <h2 className="text-lg font-semibold">Insights</h2>
                </div>
                <p className="text-xs text-gray-400 mt-0.5">
                    Quick takeaways from today&apos;s data.
                </p>
            </div>

            <ul className="space-y-3">
                <AnimatePresence initial={false}>
                    {visibleInsights.map((insight) => (
                        <motion.li
                            key={insight.id}
                            layout
                            initial={{ opacity: 0, y: -6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.25 }}
                            className="flex gap-3"
                        >
                            <span
                                className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${
                                    DOT_COLORS[insight.type]
                                }`}
                            />
                            <p className="text-sm text-gray-800">
                                {insight.message}
                            </p>
                        </motion.li>
                    ))}
                </AnimatePresence>
            </ul>

            {hasMore && (
                <button
                    type="button"
                    onClick={() => setExpanded((prev) => !prev)}
                    className="mt-3 text-xs font-medium text-gray-500 hover:text-gray-700"
                >
                    {expanded ? "Show less" : `+${hiddenCount} more`}
                </button>
            )}
        </div>
    );
}
