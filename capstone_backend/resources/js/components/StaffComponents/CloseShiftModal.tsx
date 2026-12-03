import { useEffect, useState } from "react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

interface Shift {
    id: number;
    shift_number: string;
    opened_at: string;
    starting_cash: number;
    expected_cash: number;
    drawer_cash?: number;
    department?: string;
    handled_bookings: number;
    remitted?: boolean;
    remittance?: {
        counted_cash: number;
        remit_amount: number;
        float_kept: number;
    } | null;
}

interface CloseShiftModalProps {
    open: boolean;
    shift: Shift | null;
    onClose: () => void;
    onLogout: (closedCash: number) => void;
    loading?: boolean;
}

export default function CloseShiftModal({
    open,
    shift,
    onClose,
    onLogout,
    loading = false,
}: CloseShiftModalProps) {
    const [closeDate, setCloseDate] = useState("");

    useEffect(() => {
        if (open && shift) {
            setCloseDate(
                new Date().toLocaleString("en-PH", {
                    year: "numeric",
                    month: "short",
                    day: "2-digit",
                    hour: "numeric",
                    minute: "2-digit",
                    hour12: true,
                }),
            );
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, shift?.id]);

    if (!shift) {
        return null;
    }

    // Closing cash is computed from the drawer — no manual input.
    const parsedCash = Number(
        shift.drawer_cash ??
            shift.remittance?.float_kept ??
            shift.expected_cash ??
            0,
    );
    const isCashValid = Number.isFinite(parsedCash) && parsedCash >= 0;

    const formatMoney = (value: number) => {
        return Number(value || 0).toLocaleString("en-PH", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });
    };

    const formatDate = (date: string) => {
        return new Date(date).toLocaleString("en-PH", {
            year: "numeric",
            month: "short",
            day: "2-digit",
            hour: "numeric",
            minute: "2-digit",
            hour12: true,
        });
    };

    return (
        <Dialog
            open={open}
            onOpenChange={(nextOpen) => {
                if (!nextOpen && !loading) {
                    onClose();
                }
            }}
        >
            <DialogContent
                showCloseButton={false}
                style={{ outline: "none", boxShadow: "none", border: "none" }}
                onInteractOutside={(event) => event.preventDefault()}
                onEscapeKeyDown={(event) => event.preventDefault()}
                className="z-[60] w-full max-w-md gap-0 rounded-2xl border-0 bg-white p-6 text-gray-900 shadow-none ring-0 ring-offset-0 outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 sm:max-w-md"
            >
                {/* Header */}
                <DialogHeader className="mb-5 gap-0 text-left">
                    <div className="mb-2 flex items-center gap-2">
                        <div className="h-3 w-3 rounded-full bg-red-500" />

                        <DialogTitle className="text-lg font-semibold text-gray-900">
                            Close Shift & Logout
                        </DialogTitle>
                    </div>

                    <DialogDescription className="text-sm leading-6 text-gray-500">
                        Your shift is currently open. Please review the shift
                        details before logging out.
                    </DialogDescription>
                </DialogHeader>

                {/* Current Shift */}
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Current Shift
                    </p>

                    <div className="space-y-3">
                        <div className="flex justify-between gap-4">
                            <span className="text-sm text-gray-500">
                                Shift Number
                            </span>
                            <span className="text-right text-sm font-semibold text-gray-900">
                                {shift.shift_number}
                            </span>
                        </div>

                        <div className="flex justify-between gap-4">
                            <span className="text-sm text-gray-500">
                                Opened Date
                            </span>
                            <span className="text-right text-sm font-medium text-gray-700">
                                {formatDate(shift.opened_at)}
                            </span>
                        </div>

                        <div className="flex justify-between gap-4">
                            <span className="text-sm text-gray-500">
                                Starting Cash
                            </span>
                            <span className="text-sm font-semibold text-green-600">
                                ₱{formatMoney(shift.starting_cash)}
                            </span>
                        </div>

                        <div className="flex justify-between gap-4">
                            <span className="text-sm text-gray-500">
                                Expected Cash
                            </span>
                            <span className="text-sm font-semibold text-green-600">
                                ₱
                                {formatMoney(
                                    shift.drawer_cash ?? shift.expected_cash,
                                )}
                            </span>
                        </div>

                        <div className="flex justify-between gap-4">
                            <span className="text-sm text-gray-500">
                                {shift.department === "restaurant"
                                    ? "Handled Orders"
                                    : "Handled Bookings"}
                            </span>
                            <span className="text-sm font-semibold text-gray-900">
                                {shift.handled_bookings || 0}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Closing Details */}
                <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-red-500">
                        Closing Details
                    </p>

                    <div className="space-y-3">
                        <div className="flex justify-between gap-4">
                            <span className="text-sm text-gray-500">
                                Close Date
                            </span>
                            <span className="text-right text-sm font-medium text-gray-700">
                                {closeDate}
                            </span>
                        </div>

                        {shift.remitted && shift.remittance && (
                            <div className="flex justify-between gap-4">
                                <span className="text-sm text-gray-500">
                                    Remitted
                                </span>
                                <span className="text-sm font-bold text-emerald-600">
                                    ₱
                                    {formatMoney(shift.remittance.remit_amount)}
                                </span>
                            </div>
                        )}

                        <div className="border-t border-red-200 pt-3">
                            <Label
                                htmlFor="closing-cash"
                                className="mb-1.5 block text-sm font-medium text-gray-700"
                            >
                                {shift.remitted
                                    ? "Cash in Drawer"
                                    : "Closing Cash"}
                            </Label>

                            <div
                                id="closing-cash"
                                aria-readonly="true"
                                className="flex items-center justify-end gap-1 bg-transparent py-1 text-right text-sm font-bold text-gray-900"
                            >
                                <span className="text-sm font-semibold text-gray-500">
                                    ₱
                                </span>
                                <span>{formatMoney(parsedCash)}</span>
                            </div>

                            <p className="mt-2 text-xs leading-5 text-gray-500">
                                This is the cash automatically counted in the
                                drawer. It is read-only and becomes the next
                                shift's starting cash.
                            </p>
                        </div>
                    </div>
                </div>

                {/* Buttons */}
                <div className="mt-5 flex gap-3">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={onClose}
                        disabled={loading}
                        className="h-auto flex-1 rounded-xl border-gray-300 bg-white px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        Cancel
                    </Button>

                    <Button
                        type="button"
                        onClick={() => onLogout(parsedCash)}
                        disabled={loading || !isCashValid}
                        className="h-auto flex-1 gap-2 rounded-xl bg-red-500 px-4 py-3 text-sm font-semibold text-white hover:bg-red-600 disabled:cursor-not-allowed disabled:bg-red-400"
                    >
                        {loading ? (
                            <>
                                <span
                                    aria-hidden="true"
                                    className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
                                />
                                <span>Closing...</span>
                            </>
                        ) : (
                            <span>Close &amp; Logout</span>
                        )}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
