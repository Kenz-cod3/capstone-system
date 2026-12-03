import { useState } from "react";
import { toast } from "sonner";
import api from "@/services/api";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface Props {
    open: boolean;
    onSuccess: () => void;
}

export default function OpenShiftModal({ open, onSuccess }: Props) {
    const [startingCash, setStartingCash] = useState<number | null>(null);
    const [loading, setLoading] = useState(false);

    const handleOpenShift = async () => {
        if (startingCash === null || startingCash < 0) {
            toast.warning("Please enter starting cash");
            return;
        }

        setLoading(true);

        try {
            await api.post("/shift/open", {
                starting_cash: startingCash,
            });

            toast.success("Shift opened successfully");

            setStartingCash(null);

            onSuccess();
        } catch (error: any) {
            toast.error(
                error.response?.data?.message || "Failed to open shift",
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={open}>
            <DialogContent
                showCloseButton={false}
                style={{ outline: "none", boxShadow: "none", border: "none" }}
                onInteractOutside={(event) => event.preventDefault()}
                onEscapeKeyDown={(event) => event.preventDefault()}
                className="z-[60] w-full max-w-md gap-0 rounded-2xl border-0 bg-white p-6 text-gray-900 shadow-none ring-0 ring-offset-0 outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 sm:max-w-md"
            >
                <DialogHeader className="mb-5 gap-0 text-left">
                    <DialogTitle className="text-lg font-semibold text-gray-900">
                        Open Shift
                    </DialogTitle>
                    <DialogDescription className="text-sm text-gray-500">
                        Enter the starting cash to begin your shift.
                    </DialogDescription>
                </DialogHeader>

                <div className="mt-1">
                    <Label
                        htmlFor="starting-cash"
                        className="mb-2 block text-xs font-semibold uppercase tracking-wide text-[#8a8878]"
                    >
                        Starting Cash
                    </Label>

                    <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-gray-500">
                            ₱
                        </span>

                        <Input
                            id="starting-cash"
                            type="number"
                            min={0}
                            step="0.01"
                            inputMode="decimal"
                            placeholder="0.00"
                            value={startingCash ?? ""}
                            onChange={(event) =>
                                setStartingCash(
                                    event.target.value === ""
                                        ? null
                                        : Number(event.target.value),
                                )
                            }
                            disabled={loading}
                            className="h-[42px] rounded-[10px] border-gray-300 bg-white pl-7 pr-3 text-right text-sm font-semibold text-gray-900 focus-visible:border-[#3eb489] focus-visible:ring-[#3eb489]/20"
                        />
                    </div>

                    <Button
                        type="button"
                        onClick={handleOpenShift}
                        disabled={loading}
                        className="mt-5 h-11 w-full gap-2 rounded-[10px] bg-[#3eb489] font-semibold text-white hover:bg-[#36a67d] disabled:opacity-70"
                    >
                        {loading ? (
                            <>
                                <span
                                    aria-hidden="true"
                                    className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
                                />
                                <span>Opening...</span>
                            </>
                        ) : (
                            <span>Open Shift</span>
                        )}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
