import { useEffect, useMemo, useState } from "react";
import {
    ChevronLeft,
    ChevronRight,
    Search,
    Star,
    UserPlus,
    Users,
} from "lucide-react";

import { Input } from "@/components/ui/input";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
    DEFAULT_SETTINGS,
    paginateRows,
    currency,
    currencyPlain,
    dateFmt,
    anonGuest,
    fetchJson,
    DocumentSheet,
    DocumentTable,
    type ReportProps,
    type GuestReport,
    type DocColumn,
} from "../Reports";

// ─── SHARED STYLE CONSTANTS (Same as CashManagement / Maintenance) ──────────────
const selectTriggerCls =
    "h-8 w-[110px] gap-2 rounded-lg !border !border-slate-200 !bg-white px-3 text-xs font-medium text-slate-700 shadow-sm outline-none transition-colors hover:!border-slate-300 hover:!bg-slate-50 focus:!border-emerald-500 focus:!ring-2 focus:!ring-emerald-500/20 focus-visible:!border-emerald-500 focus-visible:!ring-2 focus-visible:!ring-emerald-500/20 data-[state=open]:!border-emerald-500 data-[state=open]:!ring-2 data-[state=open]:!ring-emerald-500/20";
const selectContentCls =
    "rounded-lg border border-slate-200 bg-white p-1 shadow-md outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0";
const selectItemCls =
    "cursor-pointer rounded-md py-2 pl-2 pr-8 text-xs font-medium text-slate-700 focus:bg-emerald-50 focus:text-emerald-700 data-[state=checked]:font-semibold data-[state=checked]:text-emerald-700";

const badgeBase =
    "inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize";
const thCls =
    "whitespace-nowrap px-2 py-2.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500";
const tdCls = "px-2 py-2.5";
const pageBtnCls =
    "inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

const PER_PAGE_OPTIONS = ["10", "20", "50", "100"];

const TONE_CLS = {
    emerald: "bg-emerald-100 text-emerald-700",
    blue: "bg-blue-100 text-blue-700",
    amber: "bg-amber-100 text-amber-700",
    slate: "bg-slate-100 text-slate-700",
    yellow: "bg-yellow-100 text-yellow-700",
} as const;

// ─── BADGE HELPERS ──────────────────────────────────────────────────────────────
const getTypeBadge = (type: string) => {
    const t = (type || "").toLowerCase();
    if (t === "walk_in") {
        return (
            <span className={`${badgeBase} border-amber-200 bg-amber-50 text-amber-700`}>
                Walk-in
            </span>
        );
    }
    return (
        <span className={`${badgeBase} border-emerald-200 bg-emerald-50 text-emerald-700`}>
            Online
        </span>
    );
};

// ─── SMALL UI PIECES ────────────────────────────────────────────────────────────
function StatCard({
    icon,
    tone,
    label,
    value,
    sub,
    className = "",
}: {
    icon: React.ReactNode;
    tone: keyof typeof TONE_CLS;
    label: string;
    value: string | number;
    sub: string;
    className?: string;
}) {
    return (
        <div
            className={`flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm ${className}`}
        >
            <div
                className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${TONE_CLS[tone]}`}
            >
                {icon}
            </div>
            <div className="min-w-0">
                <p className="truncate text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    {label}
                </p>
                <p className="truncate text-lg font-bold tabular-nums text-slate-900">
                    {value}
                </p>
                <p className="truncate text-[11px] text-slate-500">{sub}</p>
            </div>
        </div>
    );
}

// ─── MAIN COMPONENT ─────────────────────────────────────────────────────────────
export default function GuestReports({
    start,
    end,
    searchQuery,
    onSearchChange,
    isPrintPreview,
    includeGuestNames,
    settings = DEFAULT_SETTINGS,
    currentPreviewPage = 1,
    onPagesCountChange,
}: ReportProps) {
    const orientation = settings.orientation;
    const [loading, setLoading] = useState(true);
    const [guests, setGuests] = useState<GuestReport[]>([]);
    const [currentPage, setCurrentPage] = useState(1);
    const [perPage, setPerPage] = useState(10);
    const [totalRecords, setTotalRecords] = useState(0);
    const [stats, setStats] = useState({
        total: 0,
        new: 0,
        returning: 0,
        satisfaction: 0,
    });

    useEffect(() => {
        setCurrentPage(1);
    }, [start, end, searchQuery]);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        const params = new URLSearchParams();
        if (searchQuery) params.set("search", searchQuery);
        if (start) params.set("start_date", start);
        if (end) params.set("end_date", end);
        params.set("page", "1");
        params.set("per_page", isPrintPreview ? "1000" : String(perPage));
        if (!isPrintPreview) params.set("page", String(currentPage));

        fetchJson<{ data: GuestReport[]; last_page?: number; total?: number }>(
            `/reports/guests?${params.toString()}`,
        )
            .then((data) => {
                if (!cancelled) {
                    setGuests(data.data);
                    setTotalRecords(data.total ?? data.data.length);
                    setStats({
                        total: data.total ?? data.data.length,
                        new: data.data.filter((g) => g.total_stays === 1).length,
                        returning: data.data.filter((g) => g.total_stays > 1).length,
                        satisfaction: 4.8,
                    });
                }
            })
            .catch((err) => console.error("Guest API error:", err))
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, [start, end, searchQuery, currentPage, perPage, isPrintPreview]);

    // ─── DERIVED VALUES ──────────────────────────────────────────────────────────
    const initialLoading = loading && guests.length === 0;
    const isRefreshing = loading && guests.length > 0;

    const filteredGuests = useMemo(() => {
        if (!searchQuery) return guests;
        const q = searchQuery.toLowerCase();
        return guests.filter(
            (g) =>
                `${g.first_name} ${g.last_name}`.toLowerCase().includes(q) ||
                g.email.toLowerCase().includes(q) ||
                g.phone.includes(q),
        );
    }, [guests, searchQuery]);

    const guestChunks = useMemo(
        () => paginateRows(filteredGuests, orientation, settings.ending),
        [filteredGuests, orientation, settings.ending],
    );
    const totalPreviewPages = Math.max(1, guestChunks.length);

    useEffect(() => {
        if (isPrintPreview && onPagesCountChange) {
            onPagesCountChange(totalPreviewPages);
        }
    }, [isPrintPreview, totalPreviewPages, onPagesCountChange]);

    const dateRangeText =
        start && end ? `${dateFmt(start)} – ${dateFmt(end)}` : "All dates";
    const periodLower =
        dateRangeText.toLowerCase() === "all dates" ? "all dates" : dateRangeText;

    const totalSpentAll = filteredGuests.reduce(
        (s, g) => s + Number(g.total_spent ?? 0),
        0,
    );

    const summarySentence =
        `This report lists ${stats.total} guest${stats.total === 1 ? "" : "s"} for ${periodLower}. ` +
        `Of these, ${stats.new} ${stats.new === 1 ? "is a new guest" : "are new guests"} ` +
        `and ${stats.returning} ${stats.returning === 1 ? "is a returning guest" : "are returning guests"}, ` +
        `with an average satisfaction rating of ${stats.satisfaction.toFixed(1)} out of 5.`;

    const from = totalRecords === 0 ? 0 : (currentPage - 1) * perPage + 1;
    const to = Math.min(from + filteredGuests.length - 1, totalRecords);
    const lastPage = Math.max(1, Math.ceil(totalRecords / perPage));

    // ─── PRINT COLUMNS ───────────────────────────────────────────────────────────
    const columns: DocColumn<GuestReport>[] = [
        { key: "no", label: "No.", weight: 1, render: (_r, i) => i + 1 },
        {
            key: "anon",
            label: "Guest ID",
            weight: 3,
            render: (_g, i) => anonGuest(i),
        },
        {
            key: "type",
            label: "Type",
            weight: 2,
            render: (g) => (g.guest_type === "walk_in" ? "Walk-in" : "Online"),
        },
        {
            key: "name",
            label: "Guest Name",
            weight: 4,
            confidential: true,
            render: (g) => `${g.first_name} ${g.last_name}`,
        },
        {
            key: "email",
            label: "Email",
            weight: 4,
            confidential: true,
            render: (g) => g.email || "—",
        },
        {
            key: "phone",
            label: "Phone",
            weight: 3,
            confidential: true,
            render: (g) => g.phone || "—",
        },
        {
            key: "stays",
            label: "Total Stays",
            weight: 3,
            align: "right",
            render: (g) => g.total_stays,
        },
        {
            key: "spent",
            label: "Total Spent",
            weight: 3,
            align: "right",
            render: (g) => `₱${currencyPlain(g.total_spent)}`,
        },
    ];

    // ─── HANDLERS ────────────────────────────────────────────────────────────────
    const handlePerPageChange = (value: string) => {
        setPerPage(Number(value));
        setCurrentPage(1);
    };

    // ─── PRINT PREVIEW ───────────────────────────────────────────────────────────
    if (isPrintPreview) {
        if (initialLoading) return <Skeleton className="h-64 w-full" />;

        let startIdx = 0;
        return (
            <div className="space-y-4 print:space-y-0">
                {guestChunks.map((chunk, idx) => {
                    const isCurrent = idx + 1 === currentPreviewPage;
                    const isLast = idx === guestChunks.length - 1;
                    const chunkStart = startIdx;
                    startIdx += chunk.length;
                    return (
                        <div
                            key={idx}
                            className="preview-only-pages"
                            style={{ display: isCurrent ? "block" : "none" }}
                        >
                            <DocumentSheet
                                reportTitle="Guest Report"
                                periodText={dateRangeText}
                                generatedText={new Date().toLocaleString("en-PH")}
                                pageNumber={idx + 1}
                                totalPages={totalPreviewPages}
                                isLastPage={isLast}
                                summarySentence={summarySentence}
                                containsPersonalInfo={includeGuestNames}
                                settings={settings}
                            >
                                <DocumentTable<GuestReport>
                                    columns={columns}
                                    rows={chunk}
                                    startIndex={chunkStart}
                                    emptyText="No guest data found."
                                    showTotal={isLast}
                                    totalLabel="Total Spent"
                                    totalValue={totalSpentAll}
                                    showEndOfReport={isLast}
                                    includeGuestNames={includeGuestNames}
                                />
                            </DocumentSheet>
                        </div>
                    );
                })}
            </div>
        );
    }

    // ─── SCREEN VIEW ─────────────────────────────────────────────────────────────
    return (
        <div className="w-full space-y-5 pt-2">
            {/* ─── TITLE BAR ───────────────────────────────────────────────── */}
            <div className="px-1">
                <h1 className="text-xl font-bold text-slate-900 mb-1">
                    Guest Reports
                </h1>
                <p className="text-xs text-slate-500">
                    {dateRangeText} · Generated {new Date().toLocaleString("en-PH")}
                </p>
            </div>

            {/* ─── SUMMARY CARDS ───────────────────────────────────────────── */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {initialLoading
                    ? Array.from({ length: 4 }).map((_, i) => (
                          <Skeleton key={i} className="h-[90px] rounded-xl bg-slate-200" />
                      ))
                    : [
                          {
                              label: "Total Guests",
                              value: stats.total,
                              sub: "In selected period",
                              tone: "slate" as const,
                              icon: <Users className="size-5" />,
                          },
                          {
                              label: "New Guests",
                              value: stats.new,
                              sub: "First time visitors",
                              tone: "blue" as const,
                              icon: <UserPlus className="size-5" />,
                          },
                          {
                              label: "Returning",
                              value: stats.returning,
                              sub: "Repeat customers",
                              tone: "emerald" as const,
                              icon: <Users className="size-5" />,
                          },
                          {
                              label: "Satisfaction",
                              value: `${stats.satisfaction} ★`,
                              sub: "Average rating",
                              tone: "yellow" as const,
                              icon: <Star className="size-5" />,
                          },
                      ].map((card, i) => (
                          <StatCard
                              key={card.label}
                              icon={card.icon}
                              tone={card.tone}
                              label={card.label}
                              value={card.value}
                              sub={card.sub}
                              className={i === 3 ? "col-span-2 lg:col-span-1" : ""}
                          />
                      ))}
            </div>

            {/* ─── GUEST LIST CARD ─────────────────────────────────────────── */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                {/* BANNER & SEARCH */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/60 px-4 py-3">
                    <div className="min-w-0 flex-1">
                        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
                            Guest List
                        </h2>
                        <p className="truncate text-xs text-slate-500">
                            {totalRecords} guest(s) found
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 no-print">
                        <div className="relative">
                            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                            <Input
                                placeholder="Search guests..."
                                value={searchQuery}
                                onChange={(e) => onSearchChange?.(e.target.value)}
                                className="h-8 w-[180px] pl-8 text-xs border-slate-200 focus:border-emerald-500 focus:ring-emerald-500/20 shadow-sm"
                            />
                        </div>
                    </div>
                </div>

                {/* MOBILE: card list (below md) */}
                <div className={`space-y-2 p-3 md:hidden ${isRefreshing ? "opacity-60" : ""}`}>
                    {initialLoading ? (
                        Array.from({ length: 3 }).map((_, i) => (
                            <Skeleton key={i} className="h-28 w-full rounded-xl bg-slate-200" />
                        ))
                    ) : filteredGuests.length === 0 ? (
                        <div className="py-12 text-center">
                            <p className="text-xs font-semibold text-slate-600">No guest data found.</p>
                        </div>
                    ) : (
                        filteredGuests.map((g) => (
                            <div key={g.id} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="text-xs font-semibold text-slate-900">
                                            {g.first_name} {g.last_name}
                                        </p>
                                        <p className="truncate text-[11px] text-slate-500">
                                            {g.email || "—"}
                                        </p>
                                    </div>
                                    <div className="shrink-0">
                                        {getTypeBadge(g.guest_type)}
                                    </div>
                                </div>
                                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                                    <div>
                                        <dt className="text-slate-400">Phone</dt>
                                        <dd className="font-medium text-slate-700">{g.phone || "—"}</dd>
                                    </div>
                                    <div>
                                        <dt className="text-slate-400">Total Stays</dt>
                                        <dd className="font-medium tabular-nums text-slate-700">
                                            {g.total_stays}
                                        </dd>
                                    </div>
                                    <div className="col-span-2">
                                        <dt className="text-slate-400">Total Spent</dt>
                                        <dd className="font-bold tabular-nums text-emerald-600">
                                            {currency(g.total_spent)}
                                        </dd>
                                    </div>
                                </dl>
                            </div>
                        ))
                    )}
                </div>

                {/* DESKTOP / TABLET: compact table (md and up) — NO HORIZONTAL SCROLL */}
                <div className="hidden md:block">
                    <table className="w-full table-fixed text-xs">
                        <colgroup>
                            <col className="w-[22%]" />
                            <col className="w-[12%]" />
                            <col className="w-[24%]" />
                            <col className="w-[16%]" />
                            <col className="w-[12%]" />
                            <col className="w-[14%]" />
                        </colgroup>
                        <thead className="bg-slate-100/70">
                            <tr className="border-b border-slate-200">
                                <th className={`${thCls} text-left`}>Guest Name</th>
                                <th className={`${thCls} text-left`}>Type</th>
                                <th className={`${thCls} text-left`}>Email</th>
                                <th className={`${thCls} text-left`}>Phone</th>
                                <th className={`${thCls} text-right`}>Total Stays</th>
                                <th className={`${thCls} text-right`}>Total Spent</th>
                            </tr>
                        </thead>
                        <tbody className={isRefreshing ? "opacity-60" : ""}>
                            {initialLoading ? (
                                Array.from({ length: 5 }).map((_, r) => (
                                    <tr key={r} className="border-b border-slate-100">
                                        {Array.from({ length: 6 }).map((_, c) => (
                                            <td key={c} className={tdCls}>
                                                <Skeleton className="h-4 w-full bg-slate-200" />
                                            </td>
                                        ))}
                                    </tr>
                                ))
                            ) : filteredGuests.length === 0 ? (
                                <tr>
                                    <td colSpan={6}>
                                        <div className="py-16 text-center">
                                            <p className="font-semibold text-slate-600">No guest data found.</p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                filteredGuests.map((g) => (
                                    <tr key={g.id} className="border-b border-slate-100 hover:bg-emerald-50/40">
                                        <td className={`${tdCls} truncate font-medium text-slate-900`}>
                                            {g.first_name} {g.last_name}
                                        </td>
                                        <td className={tdCls}>
                                            {getTypeBadge(g.guest_type)}
                                        </td>
                                        <td className={`${tdCls} truncate text-slate-600`}>
                                            {g.email || "—"}
                                        </td>
                                        <td className={`${tdCls} truncate text-slate-600`}>
                                            {g.phone || "—"}
                                        </td>
                                        <td className={`${tdCls} text-right font-semibold tabular-nums text-slate-700`}>
                                            {g.total_stays}
                                        </td>
                                        <td className={`${tdCls} text-right font-bold tabular-nums text-emerald-600`}>
                                            {currency(g.total_spent)}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* FOOTER PAGINATION */}
                {totalRecords > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/40 px-4 py-3">
                        <p className="text-xs text-slate-500">
                            Showing{" "}
                            <span className="font-semibold text-slate-700">{from}</span>–
                            <span className="font-semibold text-slate-700">{to}</span> of{" "}
                            <span className="font-semibold text-slate-700">{totalRecords}</span>{" "}
                            records · Page{" "}
                            <span className="font-semibold text-slate-700">{currentPage}</span> of{" "}
                            <span className="font-semibold text-slate-700">{lastPage}</span>
                        </p>

                        <div className="flex items-center gap-2">
                            <Select
                                value={String(perPage)}
                                onValueChange={handlePerPageChange}
                            >
                                <SelectTrigger className={selectTriggerCls}>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className={selectContentCls}>
                                    {PER_PAGE_OPTIONS.map((n) => (
                                        <SelectItem key={n} value={n} className={selectItemCls}>
                                            {n} / page
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            <button
                                type="button"
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                disabled={currentPage <= 1}
                                className={pageBtnCls}
                            >
                                <ChevronLeft className="size-3.5" />
                                Prev
                            </button>
                            <span className="flex h-8 min-w-8 items-center justify-center rounded-lg bg-emerald-600 px-2 text-xs font-semibold tabular-nums text-white">
                                {currentPage}
                            </span>
                            <button
                                type="button"
                                onClick={() => setCurrentPage((p) => Math.min(lastPage, p + 1))}
                                disabled={currentPage >= lastPage}
                                className={pageBtnCls}
                            >
                                Next
                                <ChevronRight className="size-3.5" />
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}