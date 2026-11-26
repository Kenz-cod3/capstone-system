// StaffCash.tsx
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
    AlertTriangle,
    ChevronLeft,
    ChevronRight,
    Pencil,
    Plus,
    Receipt,
    Scale,
    Trash2,
    TrendingDown,
    TrendingUp,
    X,
} from "lucide-react";

import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

import api from "@/services/api";
import { useShift } from "@/components/StaffComponents/ShiftContext";

// ─── INTERFACE DEFINITIONS ──────────────────────────────────────────────────────
interface Category {
    id: number;
    name: string;
}

interface UserRow {
    id: number;
    first_name: string;
    last_name: string;
    role?: string;
}

interface Transaction {
    id: number;
    type: "pay_in" | "pay_out";
    amount: number;
    category_id: number;
    category?: Category;
    user?: UserRow;
    description?: string;
    created_at: string;
}

type TxType = "pay_in" | "pay_out";

// ─── SHARED STYLE CONSTANTS (same as admin Cash pages) ──────────────────────────
const selectTriggerCls =
    "h-10 w-full gap-2 rounded-md !border !border-slate-200 !bg-white px-3 text-xs font-medium text-slate-700 shadow-[0_1px_2px_0_rgb(0_0_0/0.05)] outline-none transition-[color,box-shadow] hover:!border-slate-300 focus:!border-emerald-500 focus:!ring-[3px] focus:!ring-emerald-500/20 focus-visible:!border-emerald-500 focus-visible:!ring-[3px] focus-visible:!ring-emerald-500/20 data-[state=open]:!border-emerald-500 data-[state=open]:!ring-[3px] data-[state=open]:!ring-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50";
const selectContentCls =
    "rounded-md border border-slate-200 bg-white p-1 shadow-md outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0";
const selectItemCls =
    "cursor-pointer rounded-md py-2 pl-2 pr-8 text-xs font-medium text-slate-700 focus:bg-emerald-50 focus:text-emerald-700 data-[state=checked]:font-semibold data-[state=checked]:text-emerald-700";
const inputCls =
    "h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-xs text-slate-700 shadow-[0_1px_2px_0_rgb(0_0_0/0.05)] outline-none transition-[color,box-shadow] placeholder:text-slate-400 hover:border-slate-300 focus-visible:border-emerald-500 focus-visible:ring-[3px] focus-visible:ring-emerald-500/20 focus-visible:ring-offset-0";
const textareaCls =
    "min-h-[100px] w-full resize-y max-h-[240px] rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 shadow-[0_1px_2px_0_rgb(0_0_0/0.05)] outline-none transition-[color,box-shadow] placeholder:text-slate-400 hover:border-slate-300 focus-visible:border-emerald-500 focus-visible:ring-[3px] focus-visible:ring-emerald-500/20 focus-visible:ring-offset-0";
const labelCls =
    "text-[10px] font-semibold uppercase tracking-wide text-slate-500";
const badgeBase =
    "inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold capitalize";
const thCls =
    "px-3 py-3 text-[10px] font-semibold uppercase tracking-wide text-slate-500";
const pageBtnCls =
    "inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";
const primaryBtnCls =
    "h-9 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60";
const secondaryBtnCls =
    "h-9 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50";

const PER_PAGE_OPTIONS = ["10", "20", "50", "100"];
const ROLE_OPTIONS = [
    { value: "staff", label: "Staff" },
    { value: "housekeeper", label: "Housekeeper" },
    { value: "cashier", label: "Cashier" },
];

// ─── HELPERS ────────────────────────────────────────────────────────────────────
const peso = (n: number | string | null | undefined): string => {
    const v = Number(n ?? 0);
    const abs = Math.abs(v).toLocaleString("en-PH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
    return `${v < 0 ? "-" : ""}₱${abs}`;
};

const formatDate = (v?: string | null): string => {
    if (!v) return "—";
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
    });
};

const fullName = (
    user?: { first_name?: string; last_name?: string } | null,
): string => {
    const name = `${user?.first_name || ""} ${user?.last_name || ""}`.trim();
    return name || "—";
};

const errMsg = (e: any, fallback = "Something went wrong"): string => {
    const data = e?.response?.data;
    if (data?.errors) {
        const first = Object.values(data.errors)[0];
        if (Array.isArray(first) && first[0]) return String(first[0]);
    }
    return data?.message || fallback;
};

// ─── SMALL UI PIECES ────────────────────────────────────────────────────────────
const TONES = {
    emerald: "bg-emerald-100 text-emerald-700",
    red: "bg-red-100 text-red-700",
    slate: "bg-slate-100 text-slate-600",
} as const;

function StatCard({
    icon,
    tone,
    label,
    value,
    sub,
    valueCls = "text-slate-900",
}: {
    icon: React.ReactNode;
    tone: keyof typeof TONES;
    label: string;
    value: string;
    sub: string;
    valueCls?: string;
}) {
    return (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div
                className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${TONES[tone]}`}
            >
                {icon}
            </div>
            <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    {label}
                </p>
                <p
                    className={`truncate text-lg font-bold tabular-nums ${valueCls}`}
                >
                    {value}
                </p>
                <p className="text-[11px] text-slate-500">{sub}</p>
            </div>
        </div>
    );
}

// Bar-style spinner (12 bars that fade around a circle)
function BarSpinner({ className = "size-4" }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 24 24"
            role="status"
            aria-label="Loading"
            className={`shrink-0 ${className}`}
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
        >
            {Array.from({ length: 12 }).map((_, i) => (
                <line
                    key={i}
                    x1="12"
                    y1="2.5"
                    x2="12"
                    y2="6.5"
                    transform={`rotate(${i * 30} 12 12)`}
                    className="sc-bar"
                    style={{ animationDelay: `${-(1 - i / 12).toFixed(3)}s` }}
                />
            ))}
        </svg>
    );
}

function Field({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <div className="space-y-1.5">
            <Label className={labelCls}>{label}</Label>
            {children}
        </div>
    );
}

// ─── MAIN COMPONENT ─────────────────────────────────────────────────────────────
export default function StaffCash() {
    const queryClient = useQueryClient();
    const { viewOnly, openShiftModal } = useShift();

    // ─── FORM STATE ──────────────────────────────────────────────────────────────
    const [type, setType] = useState<TxType>("pay_out");
    const [categoryId, setCategoryId] = useState<string>("");
    const [amount, setAmount] = useState<string>("");
    const [description, setDescription] = useState<string>("");
    const [selectedRole, setSelectedRole] = useState<string>("");
    const [selectedUser, setSelectedUser] = useState<string>("");
    const [editingId, setEditingId] = useState<number | null>(null);
    const [submitting, setSubmitting] = useState<boolean>(false);
    const [formOpen, setFormOpen] = useState<boolean>(false);

    // ─── TABLE STATE ─────────────────────────────────────────────────────────────
    const [page, setPage] = useState<number>(1);
    const [perPage, setPerPage] = useState<number>(10);

    // ─── DIALOG STATE ────────────────────────────────────────────────────────────
    const [categoryModalOpen, setCategoryModalOpen] = useState<boolean>(false);
    const [newCategory, setNewCategory] = useState<string>("");
    const [addingCategory, setAddingCategory] = useState<boolean>(false);
    const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);
    const [deleting, setDeleting] = useState<boolean>(false);

    // ─── FETCH DATA ──────────────────────────────────────────────────────────────
    const categoriesQuery = useQuery({
        queryKey: ["staff-cash-categories"],
        queryFn: async () => {
            const res = await api.get("/cash-categories");
            return (res.data || []) as Category[];
        },
    });

    const transactionsQuery = useQuery({
        queryKey: ["staff-cash-transactions"],
        queryFn: async () => {
            const res = await api.get("/cash");
            return (res.data || []) as Transaction[];
        },
    });

    const usersQuery = useQuery({
        queryKey: ["staff-cash-users"],
        queryFn: async () => {
            const res = await api.get("/users");
            return (res.data?.data || []) as UserRow[];
        },
    });

    useEffect(() => {
        if (categoriesQuery.error)
            toast.error(
                errMsg(categoriesQuery.error, "Failed to fetch categories"),
            );
    }, [categoriesQuery.error]);

    useEffect(() => {
        if (transactionsQuery.error)
            toast.error(
                errMsg(transactionsQuery.error, "Failed to fetch transactions"),
            );
    }, [transactionsQuery.error]);

    const categories = useMemo(
        () => categoriesQuery.data ?? [],
        [categoriesQuery.data],
    );
    const transactions = useMemo(
        () => transactionsQuery.data ?? [],
        [transactionsQuery.data],
    );
    const users = useMemo(() => usersQuery.data ?? [], [usersQuery.data]);

    // ─── DERIVED VALUES ──────────────────────────────────────────────────────────
    const depositCategory = useMemo(
        () => categories.find((c) => c.name?.toLowerCase() === "deposit"),
        [categories],
    );

    // Categories for pay out (everything except "deposit")
    const payOutCategories = useMemo(
        () => categories.filter((c) => c.name?.toLowerCase() !== "deposit"),
        [categories],
    );

    const selectedCategory = categories.find(
        (c) => String(c.id) === categoryId,
    );

    const isCashAdvance =
        type === "pay_out" &&
        selectedCategory?.name?.toLowerCase() === "cash advance";

    const roleUsers = useMemo(
        () =>
            users.filter(
                (u) => u.role?.toLowerCase() === selectedRole.toLowerCase(),
            ),
        [users, selectedRole],
    );

    // Default category for a given type: deposit for pay in, bill for pay out
    const defaultCategoryFor = (t: TxType): string => {
        const wanted = t === "pay_in" ? "deposit" : "bill";
        const found = categories.find(
            (c) => c.name?.toLowerCase() === wanted,
        );
        return found ? String(found.id) : "";
    };

    // Pick the default category once categories finish loading
    useEffect(() => {
        if (editingId) return;
        if (categories.length === 0) return;
        if (categoryId) return;
        setCategoryId(defaultCategoryFor(type));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [categories]);

    // Summary (all loaded transactions)
    const totalDeposits = useMemo(
        () =>
            transactions
                .filter((t) => t.type === "pay_in")
                .reduce((s, t) => s + Number(t.amount), 0),
        [transactions],
    );
    const totalExpenses = useMemo(
        () =>
            transactions
                .filter((t) => t.type === "pay_out")
                .reduce((s, t) => s + Number(t.amount), 0),
        [transactions],
    );
    const netTotal = totalDeposits - totalExpenses;

    // Client-side pagination
    const total = transactions.length;
    const lastPage = Math.max(1, Math.ceil(total / perPage));
    const currentPage = Math.min(page, lastPage);
    const rows = transactions.slice(
        (currentPage - 1) * perPage,
        currentPage * perPage,
    );
    const from = total === 0 ? 0 : (currentPage - 1) * perPage + 1;
    const to = Math.min(from + rows.length - 1, total);

    // ─── HANDLERS ────────────────────────────────────────────────────────────────
    const resetPerson = () => {
        setSelectedRole("");
        setSelectedUser("");
    };

    const handleTypeChange = (next: TxType) => {
        if (next === type) return;
        setType(next);
        setCategoryId(defaultCategoryFor(next));
        resetPerson();
    };

    const handleCategoryChange = (value: string) => {
        setCategoryId(value);
        resetPerson();
    };

    const resetForm = () => {
        setEditingId(null);
        setType("pay_out");
        setCategoryId(defaultCategoryFor("pay_out"));
        setAmount("");
        setDescription("");
        resetPerson();
    };

    const closeForm = () => {
        setFormOpen(false);
        resetForm();
    };

    const openNew = () => {
        if (viewOnly) {
            toast.warning("View only mode: please open a shift first.");
            return;
        }
        resetForm();
        setFormOpen(true);
    };

    const refreshAll = () => {
        queryClient.invalidateQueries({
            queryKey: ["staff-cash-transactions"],
        });
        queryClient.invalidateQueries({ queryKey: ["staff-cash-categories"] });
    };

    const handleSubmit = async () => {
        if (viewOnly) {
            toast.warning("View only mode: please open a shift first.");
            return;
        }

        const amountNum = Number(amount);
        if (!amount || Number.isNaN(amountNum) || amountNum < 1) {
            toast.warning("Amount must be at least ₱1");
            return;
        }

        if (!categoryId) {
            toast.warning(
                type === "pay_in"
                    ? 'No "Deposit" category found. Please add one first.'
                    : "Please select a category",
            );
            return;
        }

        if (isCashAdvance && !selectedUser) {
            toast.warning("Please select a person for cash advance");
            return;
        }

        setSubmitting(true);
        try {
            if (editingId) {
                await api.put(`/cash/${editingId}`, {
                    type,
                    amount: amountNum,
                    category_id: Number(categoryId),
                    recorded_by: selectedUser ? Number(selectedUser) : null,
                    description: description.trim() || "Manual entry",
                });
                toast.success("Transaction updated successfully");
            } else {
                await api.post("/cash", {
                    type,
                    amount: amountNum,
                    category_id: Number(categoryId),
                    recorded_by: isCashAdvance ? Number(selectedUser) : null,
                    description: description.trim() || "Manual entry",
                });
                toast.success("Transaction created successfully");
            }
            closeForm();
            refreshAll();
        } catch (err: any) {
            toast.error(errMsg(err, "Error saving transaction"));
        } finally {
            setSubmitting(false);
        }
    };

    const handleEdit = (record: Transaction) => {
        if (viewOnly) {
            toast.warning("View only mode: please open a shift first.");
            return;
        }
        setEditingId(record.id);
        setType(record.type);
        setCategoryId(String(record.category_id));
        setAmount(String(record.amount));
        setDescription(
            record.description === "Manual entry"
                ? ""
                : record.description || "",
        );
        if (record.user) {
            setSelectedRole(record.user.role?.toLowerCase() || "");
            setSelectedUser(String(record.user.id));
        } else {
            resetPerson();
        }
        setFormOpen(true);
    };

    const confirmDelete = async () => {
        if (!deleteTarget) return;
        if (viewOnly) {
            toast.warning("View only mode: please open a shift first.");
            return;
        }
        setDeleting(true);
        try {
            await api.delete(`/cash/${deleteTarget.id}`);
            toast.success("Transaction deleted successfully");
            if (editingId === deleteTarget.id) resetForm();
            setDeleteTarget(null);
            refreshAll();
        } catch (err: any) {
            toast.error(errMsg(err, "Error deleting transaction"));
        } finally {
            setDeleting(false);
        }
    };

    const handleAddCategory = async () => {
        if (!newCategory.trim()) {
            toast.warning("Please enter category name");
            return;
        }
        setAddingCategory(true);
        try {
            await api.post("/cash-categories", { name: newCategory.trim() });
            toast.success("Category added successfully");
            setCategoryModalOpen(false);
            setNewCategory("");
            refreshAll();
        } catch (err: any) {
            toast.error(errMsg(err, "Failed to add category"));
        } finally {
            setAddingCategory(false);
        }
    };

    // ─── VIEW ONLY (no open shift) ───────────────────────────────────────────────
    // Keep this AFTER all hooks so the hook order never changes.
    if (viewOnly) {
        return (
            <div className="flex min-h-[calc(100vh-140px)] items-center justify-center">
                <div className="flex w-[340px] max-w-full flex-col items-center rounded-xl border border-amber-300 bg-white p-7 text-center shadow-sm">
                    <div className="mb-4 flex size-14 items-center justify-center rounded-2xl border border-amber-300 bg-amber-50">
                        <AlertTriangle className="size-6 text-amber-700" />
                    </div>
                    <h2 className="text-base font-bold text-slate-900">
                        View only mode
                    </h2>
                    <p className="mt-2 text-xs leading-relaxed text-slate-500">
                        You don't have an open shift. Open a shift to record
                        and manage cash transactions.
                    </p>
                    <Button
                        onClick={openShiftModal}
                        className={`${primaryBtnCls} mt-5 min-w-[140px]`}
                    >
                        Open Shift
                    </Button>
                </div>
            </div>
        );
    }

    const isLoading = transactionsQuery.isLoading;

    // ─── RENDER ──────────────────────────────────────────────────────────────────
    return (
        <div className="mx-auto max-w-7xl">
            <style>{`
                @keyframes sc-bar-fade {
                    0% { opacity: 1; }
                    100% { opacity: 0.15; }
                }
                .sc-bar {
                    animation: sc-bar-fade 1s linear infinite;
                }
                [data-slot="dialog-overlay"],
                [data-slot="alert-dialog-overlay"] {
                    background-color: rgba(15, 23, 42, 0.45) !important;
                    -webkit-backdrop-filter: blur(6px);
                    backdrop-filter: blur(6px);
                }
            `}</style>

            {/* ─── TITLE BAR ───────────────────────────────────────────────── */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-xl font-bold text-slate-900">
                        Cash Management
                    </h1>
                    <p className="text-xs text-slate-500">
                        Record and track all cash transactions
                    </p>
                </div>
                <Button
                    type="button"
                    onClick={openNew}
                    className={`${primaryBtnCls} gap-1.5`}
                >
                    <Plus className="size-3.5" />
                    New Transaction
                </Button>
            </div>

            {/* ─── SUMMARY CARDS ───────────────────────────────────────────── */}
            <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {isLoading ? (
                    Array.from({ length: 4 }).map((_, i) => (
                        <Skeleton
                            key={i}
                            className="h-[90px] rounded-xl bg-slate-200"
                        />
                    ))
                ) : (
                    <>
                        <StatCard
                            icon={<TrendingUp className="size-5" />}
                            tone="emerald"
                            label="Total Deposits"
                            value={peso(totalDeposits)}
                            sub={`${transactions.filter((t) => t.type === "pay_in").length} deposit(s)`}
                            valueCls="text-emerald-700"
                        />
                        <StatCard
                            icon={<TrendingDown className="size-5" />}
                            tone="red"
                            label="Total Expenses"
                            value={peso(totalExpenses)}
                            sub={`${transactions.filter((t) => t.type === "pay_out").length} expense(s)`}
                            valueCls="text-red-600"
                        />
                        <StatCard
                            icon={<Scale className="size-5" />}
                            tone={netTotal >= 0 ? "emerald" : "red"}
                            label="Net Balance"
                            value={peso(Math.abs(netTotal))}
                            sub="All time"
                            valueCls={
                                netTotal >= 0
                                    ? "text-emerald-700"
                                    : "text-red-600"
                            }
                        />
                        <StatCard
                            icon={<Receipt className="size-5" />}
                            tone="slate"
                            label="Total Records"
                            value={String(total)}
                            sub="Transactions found"
                        />
                    </>
                )}
            </div>

            {/* ─── TRANSACTION FORM MODAL ──────────────────────────────────── */}
            <Dialog
                open={formOpen}
                onOpenChange={(open) => {
                    if (open) setFormOpen(true);
                    else if (!submitting) closeForm();
                }}
            >
                <DialogContent
                    onOpenAutoFocus={(e) => e.preventDefault()}
                    className="!flex !max-h-[92vh] !w-[calc(100vw-2rem)] !flex-col !gap-0 !overflow-hidden !rounded-2xl !border !border-slate-200 !bg-white !p-0 !shadow-xl !outline-none !ring-0 focus:!outline-none focus-visible:!outline-none focus-visible:!ring-0 sm:!max-w-2xl data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:zoom-in-95 data-[state=closed]:zoom-out-95 data-[state=open]:slide-in-from-bottom-2 duration-200 [&>button]:right-5 [&>button]:top-5 [&>button]:rounded-md [&>button]:opacity-60 [&>button]:ring-0 [&>button]:ring-offset-0 [&>button]:hover:opacity-100 [&>button]:focus:outline-none [&>button]:focus:ring-0"
                >
                    <DialogHeader className="shrink-0 border-b border-slate-200 bg-white px-6 py-4 text-left">
                        <div className="min-w-0 pr-8">
                            <DialogTitle className="text-base font-bold uppercase tracking-wide text-slate-900">
                                {editingId
                                    ? "Edit Transaction"
                                    : "New Transaction"}
                            </DialogTitle>
                            <DialogDescription className="mt-1 text-xs text-slate-500">
                                {editingId
                                    ? "Update the details then save your changes"
                                    : "Record a deposit or an expense"}
                            </DialogDescription>
                        </div>
                    </DialogHeader>

                    <div className="min-h-0 min-w-0 flex-1 space-y-6 overflow-y-auto overflow-x-hidden px-6 py-6">
                    {/* Transaction type */}
                    <Field label="Transaction type">
                        <div
                            role="tablist"
                            aria-label="Transaction type"
                            className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-100 p-0.5"
                        >
                            <button
                                type="button"
                                role="tab"
                                aria-selected={type === "pay_in"}
                                onClick={() => handleTypeChange("pay_in")}
                                className={`inline-flex h-7 min-w-[92px] items-center justify-center gap-1.5 rounded-md px-3 text-xs font-semibold outline-none transition-all ${
                                    type === "pay_in"
                                        ? "bg-white text-emerald-700 shadow-sm ring-1 ring-emerald-200"
                                        : "text-slate-500 hover:text-slate-700"
                                }`}
                            >
                                <TrendingUp className="size-3.5" />
                                Pay In
                            </button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={type === "pay_out"}
                                onClick={() => handleTypeChange("pay_out")}
                                className={`inline-flex h-7 min-w-[92px] items-center justify-center gap-1.5 rounded-md px-3 text-xs font-semibold outline-none transition-all ${
                                    type === "pay_out"
                                        ? "bg-white text-red-600 shadow-sm ring-1 ring-red-200"
                                        : "text-slate-500 hover:text-slate-700"
                                }`}
                            >
                                <TrendingDown className="size-3.5" />
                                Pay Out
                            </button>
                        </div>
                    </Field>

                    <div className="grid gap-4 sm:grid-cols-2">
                        {/* Category */}
                        <Field label="Category">
                            {type === "pay_in" ? (
                                <div
                                    className={`flex h-10 items-center gap-2 rounded-lg border px-3 text-xs font-semibold ${
                                        depositCategory
                                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                            : "border-amber-200 bg-amber-50 text-amber-700"
                                    }`}
                                >
                                    <span
                                        className={`size-1.5 rounded-full ${
                                            depositCategory
                                                ? "bg-emerald-500"
                                                : "bg-amber-500"
                                        }`}
                                    />
                                    {depositCategory
                                        ? "Deposit"
                                        : 'No "deposit" category found'}
                                </div>
                            ) : (
                                <div className="flex gap-2">
                                    <Select
                                        value={categoryId}
                                        onValueChange={handleCategoryChange}
                                        disabled={categoriesQuery.isLoading}
                                    >
                                        <SelectTrigger
                                            className={`${selectTriggerCls} !h-10 min-w-0 flex-1`}
                                        >
                                            <SelectValue placeholder="Select category" />
                                        </SelectTrigger>
                                        <SelectContent
                                            className={selectContentCls}
                                        >
                                            {payOutCategories.map((c) => (
                                                <SelectItem
                                                    key={c.id}
                                                    value={String(c.id)}
                                                    className={`${selectItemCls} capitalize`}
                                                >
                                                    {c.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setCategoryModalOpen(true)
                                        }
                                        className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-emerald-700 shadow-sm hover:bg-emerald-50"
                                        aria-label="Add new category"
                                    >
                                        <Plus className="size-3.5" />
                                        New
                                    </button>
                                </div>
                            )}
                        </Field>

                        {/* Amount */}
                        <Field label="Amount">
                            <div className="relative">
                                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                                    ₱
                                </span>
                                <Input
                                    type="number"
                                    inputMode="decimal"
                                    min={1}
                                    step="0.01"
                                    value={amount}
                                    onChange={(e) => setAmount(e.target.value)}
                                    placeholder="0.00"
                                    className={`${inputCls} pl-7 tabular-nums`}
                                />
                            </div>
                        </Field>
                    </div>

                    {/* Cash advance: assign person */}
                    {isCashAdvance && (
                        <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/40 p-4">
                            <p className="mb-3 text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                                Cash advance: assign person
                            </p>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field label="Role">
                                    <Select
                                        value={selectedRole}
                                        onValueChange={(v) => {
                                            setSelectedRole(v);
                                            setSelectedUser("");
                                        }}
                                    >
                                        <SelectTrigger
                                            className={`${selectTriggerCls} !h-10`}
                                        >
                                            <SelectValue placeholder="Select role" />
                                        </SelectTrigger>
                                        <SelectContent
                                            className={selectContentCls}
                                        >
                                            {ROLE_OPTIONS.map((r) => (
                                                <SelectItem
                                                    key={r.value}
                                                    value={r.value}
                                                    className={selectItemCls}
                                                >
                                                    {r.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </Field>

                                <Field label="Person">
                                    <Select
                                        value={selectedUser}
                                        onValueChange={setSelectedUser}
                                        disabled={!selectedRole}
                                    >
                                        <SelectTrigger
                                            className={`${selectTriggerCls} !h-10`}
                                        >
                                            <SelectValue placeholder="Select person" />
                                        </SelectTrigger>
                                        <SelectContent
                                            className={selectContentCls}
                                        >
                                            {roleUsers.length === 0 ? (
                                                <div className="px-3 py-2 text-xs text-slate-400">
                                                    No users found
                                                </div>
                                            ) : (
                                                roleUsers.map((u) => (
                                                    <SelectItem
                                                        key={u.id}
                                                        value={String(u.id)}
                                                        className={
                                                            selectItemCls
                                                        }
                                                    >
                                                        {fullName(u)}
                                                    </SelectItem>
                                                ))
                                            )}
                                        </SelectContent>
                                    </Select>
                                </Field>
                            </div>
                        </div>
                    )}

                    {/* Note */}
                    <Field label="Note / purpose (optional)">
                        <Textarea
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            maxLength={255}
                            placeholder={
                                type === "pay_in"
                                    ? "e.g. Cash deposit from owner"
                                    : "e.g. Bought cleaning supplies for Room 3"
                            }
                            className={textareaCls}
                        />
                        <p className="text-right text-[11px] tabular-nums text-slate-400">
                            {description.length} / 255
                        </p>
                    </Field>

                    </div>

                    <div className="flex shrink-0 items-center justify-end gap-3 border-t border-slate-200 bg-white px-6 py-4">
                        <button
                            type="button"
                            onClick={closeForm}
                            disabled={submitting}
                            className={`${secondaryBtnCls} !h-10 min-w-[110px] disabled:opacity-60`}
                        >
                            Cancel
                        </button>
                        <Button
                            type="button"
                            onClick={handleSubmit}
                            disabled={submitting}
                            className={`${primaryBtnCls} !h-10 min-w-[160px]`}
                        >
                            {submitting && (
                                <BarSpinner className="mr-2 size-4" />
                            )}
                            {submitting
                                ? "Processing..."
                                : editingId
                                  ? "Update Transaction"
                                  : "Create Transaction"}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            {/* ─── TRANSACTION HISTORY TABLE CARD ──────────────────────────── */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50/60 px-5 py-3">
                    <div className="min-w-0 flex-1">
                        <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900">
                            Transaction History
                        </h2>
                        <p className="truncate text-xs text-slate-500">
                            Every deposit and expense recorded
                        </p>
                    </div>
                    <span
                        className={`${badgeBase} border-emerald-200 bg-emerald-50 text-emerald-700`}
                    >
                        {total} records
                    </span>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                        <thead className="bg-slate-100/70">
                            <tr className="border-b border-slate-200">
                                <th className={`${thCls} text-left`}>Type</th>
                                <th className={`${thCls} text-left`}>
                                    Category
                                </th>
                                <th className={`${thCls} text-left`}>Person</th>
                                <th className={`${thCls} text-left`}>Note</th>
                                <th className={`${thCls} text-right`}>
                                    Amount
                                </th>
                                <th className={`${thCls} text-left`}>
                                    Date &amp; Time
                                </th>
                                <th className={`${thCls} text-right`}>
                                    Actions
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading ? (
                                Array.from({ length: 5 }).map((_, r) => (
                                    <tr
                                        key={r}
                                        className="border-b border-slate-100"
                                    >
                                        {Array.from({ length: 7 }).map(
                                            (_, c) => (
                                                <td
                                                    key={c}
                                                    className="px-3 py-3"
                                                >
                                                    <Skeleton className="h-4 w-16 bg-slate-200" />
                                                </td>
                                            ),
                                        )}
                                    </tr>
                                ))
                            ) : rows.length === 0 ? (
                                <tr>
                                    <td colSpan={7}>
                                        <div className="py-16 text-center">
                                            <p className="font-semibold text-slate-600">
                                                No transactions yet
                                            </p>
                                            <p className="mt-1 text-xs text-slate-400">
                                                Create your first transaction
                                                using the form above.
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                rows.map((t) => {
                                    const isDeposit = t.type === "pay_in";
                                    const hasNote =
                                        !!t.description &&
                                        t.description !== "Manual entry";

                                    return (
                                        <tr
                                            key={t.id}
                                            className={`border-b border-slate-100 hover:bg-emerald-50/40 ${
                                                editingId === t.id
                                                    ? "bg-amber-50/50"
                                                    : ""
                                            }`}
                                        >
                                            <td className="px-3 py-3">
                                                {isDeposit ? (
                                                    <span
                                                        className={`${badgeBase} border-emerald-200 bg-emerald-50 text-emerald-700`}
                                                    >
                                                        Deposit
                                                    </span>
                                                ) : (
                                                    <span
                                                        className={`${badgeBase} border-red-200 bg-red-50 text-red-600`}
                                                    >
                                                        Expense
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-3 py-3 font-medium capitalize text-slate-700">
                                                {t.category?.name || "—"}
                                            </td>
                                            <td className="px-3 py-3">
                                                {t.user ? (
                                                    <span className="font-medium text-slate-900">
                                                        {fullName(t.user)}
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-400">
                                                        —
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-3 py-3">
                                                <span
                                                    title={
                                                        hasNote
                                                            ? t.description
                                                            : undefined
                                                    }
                                                    className={`inline-block max-w-[220px] truncate align-middle ${
                                                        hasNote
                                                            ? "text-slate-600"
                                                            : "text-slate-300"
                                                    }`}
                                                >
                                                    {hasNote
                                                        ? t.description
                                                        : "—"}
                                                </span>
                                            </td>
                                            <td
                                                className={`px-3 py-3 text-right font-bold tabular-nums ${
                                                    isDeposit
                                                        ? "text-emerald-700"
                                                        : "text-red-600"
                                                }`}
                                            >
                                                {isDeposit ? "+" : "-"}
                                                {peso(
                                                    Math.abs(Number(t.amount)),
                                                )}
                                            </td>
                                            <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                                                {formatDate(t.created_at)}
                                            </td>
                                            <td className="px-3 py-3">
                                                <div className="flex justify-end gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            handleEdit(t)
                                                        }
                                                        className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                                    >
                                                        <Pencil className="size-3" />
                                                        Edit
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setDeleteTarget(t)
                                                        }
                                                        className="inline-flex h-7 items-center gap-1 rounded-md border border-red-200 bg-white px-2 text-[11px] font-semibold text-red-600 hover:bg-red-50"
                                                    >
                                                        <Trash2 className="size-3" />
                                                        Delete
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* FOOTER PAGINATION */}
                {total > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/40 px-5 py-3">
                        <p className="text-xs text-slate-500">
                            Showing{" "}
                            <span className="font-semibold text-slate-700">
                                {from}
                            </span>
                            –
                            <span className="font-semibold text-slate-700">
                                {to}
                            </span>{" "}
                            of{" "}
                            <span className="font-semibold text-slate-700">
                                {total}
                            </span>{" "}
                            records · Page{" "}
                            <span className="font-semibold text-slate-700">
                                {currentPage}
                            </span>{" "}
                            of{" "}
                            <span className="font-semibold text-slate-700">
                                {lastPage}
                            </span>
                        </p>

                        <div className="flex items-center gap-2">
                            <Select
                                value={String(perPage)}
                                onValueChange={(v) => {
                                    setPerPage(Number(v));
                                    setPage(1);
                                }}
                            >
                                <SelectTrigger
                                    className={`${selectTriggerCls} !h-8 !w-[110px]`}
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent className={selectContentCls}>
                                    {PER_PAGE_OPTIONS.map((n) => (
                                        <SelectItem
                                            key={n}
                                            value={n}
                                            className={selectItemCls}
                                        >
                                            {n} / page
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            <button
                                type="button"
                                onClick={() =>
                                    setPage(Math.max(1, currentPage - 1))
                                }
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
                                onClick={() =>
                                    setPage(Math.min(lastPage, currentPage + 1))
                                }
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

            {/* ─── ADD CATEGORY DIALOG ─────────────────────────────────────── */}
            <Dialog
                open={categoryModalOpen}
                onOpenChange={(open) => {
                    if (addingCategory) return;
                    setCategoryModalOpen(open);
                    if (!open) setNewCategory("");
                }}
            >
                <DialogContent
                    onOpenAutoFocus={(e) => e.preventDefault()}
                    className="!flex !w-[calc(100vw-2rem)] !flex-col !gap-0 !overflow-hidden !rounded-2xl !border !border-slate-200 !bg-white !p-0 !shadow-xl !outline-none !ring-0 focus:!outline-none focus-visible:!outline-none focus-visible:!ring-0 sm:!max-w-md data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:zoom-in-95 data-[state=closed]:zoom-out-95 data-[state=open]:slide-in-from-bottom-2 duration-200 [&>button]:right-5 [&>button]:top-5 [&>button]:rounded-md [&>button]:opacity-60 [&>button]:ring-0 [&>button]:ring-offset-0 [&>button]:hover:opacity-100 [&>button]:focus:outline-none [&>button]:focus:ring-0"
                >
                    <DialogHeader className="shrink-0 border-b border-slate-200 bg-white px-6 py-4 text-left">
                        <DialogTitle className="text-base font-bold uppercase tracking-wide text-slate-900">
                            Add Category
                        </DialogTitle>
                        <DialogDescription className="mt-1 text-xs text-slate-500">
                            Create a new category for your expenses.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-2 px-6 py-6">
                        <Label className={labelCls}>Category name</Label>
                        <Input
                            value={newCategory}
                            onChange={(e) => setNewCategory(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleAddCategory();
                                }
                            }}
                            placeholder="e.g. Transportation"
                            maxLength={50}
                            className={inputCls}
                        />
                    </div>

                    <div className="flex shrink-0 items-center justify-end gap-3 border-t border-slate-200 bg-white px-6 py-4">
                        <button
                            type="button"
                            onClick={() => {
                                setCategoryModalOpen(false);
                                setNewCategory("");
                            }}
                            disabled={addingCategory}
                            className={`${secondaryBtnCls} !h-10 min-w-[100px] disabled:opacity-60`}
                        >
                            Cancel
                        </button>
                        <Button
                            type="button"
                            onClick={handleAddCategory}
                            disabled={addingCategory}
                            className={`${primaryBtnCls} !h-10 min-w-[130px]`}
                        >
                            {addingCategory && (
                                <BarSpinner className="mr-2 size-4" />
                            )}
                            Add Category
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            {/* ─── DELETE CONFIRM ──────────────────────────────────────────── */}
            <AlertDialog
                open={!!deleteTarget}
                onOpenChange={(open) => {
                    if (!open && !deleting) setDeleteTarget(null);
                }}
            >
                <AlertDialogContent className="!gap-0 !overflow-hidden !rounded-2xl !border !border-slate-200 !bg-white !p-0 !shadow-xl !outline-none !ring-0 focus:!outline-none focus-visible:!ring-0 sm:!max-w-md data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:zoom-in-95 data-[state=closed]:zoom-out-95 data-[state=open]:slide-in-from-bottom-2 duration-200">
                    <AlertDialogHeader className="px-6 pb-5 pt-6 text-left">
                        <AlertDialogTitle className="text-sm font-bold text-slate-900">
                            Delete this transaction?
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-xs text-slate-500">
                            {deleteTarget
                                ? `${deleteTarget.type === "pay_in" ? "Deposit" : "Expense"} of ${peso(deleteTarget.amount)} will be removed and your expected cash will be recalculated. This cannot be undone.`
                                : ""}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-white px-6 py-4">
                        <AlertDialogCancel
                            disabled={deleting}
                            className={`${secondaryBtnCls} !mt-0 !h-10 min-w-[100px]`}
                        >
                            Cancel
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={(e) => {
                                e.preventDefault();
                                confirmDelete();
                            }}
                            disabled={deleting}
                            className="!h-10 min-w-[100px] rounded-lg bg-red-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-red-700 disabled:opacity-60"
                        >
                            {deleting && (
                                <BarSpinner className="mr-2 size-4" />
                            )}
                            Delete
                        </AlertDialogAction>
                    </div>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}