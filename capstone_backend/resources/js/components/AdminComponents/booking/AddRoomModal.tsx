import React from "react";
import { useQuery } from "@tanstack/react-query";
import dayjs, { type Dayjs } from "dayjs";
import {
    CalendarIcon,
    ChevronDown,
    Home,
    Loader2,
} from "lucide-react";
import { toast } from "sonner";

import api from "@/services/api";
import { cn } from "@/lib/utils";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Alert, AlertDescription } from "@/components/ui/alert";

const MINT_GREEN = "#10b981";
const MINT_GREEN_BG = "#ecfdf5";
const INK = "#0f172a";
const BORDER = "#e8edf2";

/** Removes the dark focus ring/outline while keeping the rounded corners. */
const NO_RING =
    "outline-none focus:outline-none focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0";

type StayType = "overnight" | "short_stay";

export interface AddRoomTarget {
    bookingId: number;
    guestName?: string;
    bookingReference?: string;
    /** room ids already in this booking (hidden from the picker) */
    existingRoomIds?: number[];
}

interface AddRoomModalProps {
    open: boolean;
    target: AddRoomTarget | null;
    onClose: () => void;
    onAdded: () => void | Promise<void>;
    /** Collects payment first, then runs `run` (which creates the room) */
    onCharge?: (req: {
        amount: number;
        note: string;
        roomNumber?: string;
        run: () => Promise<void>;
    }) => void;
}

interface RoomOption {
    id: number;
    room_number: string;
    status?: string;
    type_name: string;
    base_price: number;
    short_stay_price: number | null;
    image_url?: string;
}

const normalizeRooms = (raw: any): RoomOption[] => {
    const list = Array.isArray(raw) ? raw : (raw?.data ?? []);
    return list.map((r: any) => {
        const rt = r.room_type ?? r.roomType ?? {};
        return {
            id: r.id,
            room_number: String(r.room_number ?? r.id),
            status: r.status,
            type_name: rt.type_name ?? "-",
            base_price: Number(rt.base_price ?? 0),
            short_stay_price:
                rt.short_stay_price !== null &&
                rt.short_stay_price !== undefined
                    ? Number(rt.short_stay_price)
                    : null,
            image_url: r.image_url,
        };
    });
};

const peso = (n: number) =>
    `₱${n.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

const FieldLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <Label
        className="mb-1.5 block text-[11px] font-normal tracking-wide text-slate-500"
        style={{ letterSpacing: "0.2px" }}
    >
        {children}
    </Label>
);

interface DateFieldProps {
    value: Dayjs;
    onChange: (value: Dayjs) => void;
    disabledDate?: (date: Date) => boolean;
}

const DateField: React.FC<DateFieldProps> = ({
    value,
    onChange,
    disabledDate,
}) => {
    const [open, setOpen] = React.useState(false);

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    type="button"
                    variant="outline"
                    className={cn(
                        "h-9 w-full justify-start gap-2 rounded-lg border-input bg-transparent px-3 text-left text-sm font-normal text-slate-700 hover:bg-slate-50",
                        NO_RING,
                    )}
                >
                    <CalendarIcon className="size-3.5 shrink-0 text-slate-400" />
                    <span>{value.format("MMM D, YYYY")}</span>
                    <ChevronDown className="ml-auto size-3.5 shrink-0 text-slate-400" />
                </Button>
            </PopoverTrigger>
            <PopoverContent
                align="start"
                className={cn(
                    "z-[70] w-auto rounded-xl p-0 ring-0",
                    NO_RING,
                )}
            >
                <Calendar
                    mode="single"
                    selected={value.toDate()}
                    defaultMonth={value.toDate()}
                    onSelect={(date) => {
                        if (date) {
                            onChange(dayjs(date));
                            setOpen(false);
                        }
                    }}
                    disabled={disabledDate}
                    className="rounded-xl"
                    classNames={{
                        day_button: cn(
                            "data-[selected-single=true]:bg-emerald-500 data-[selected-single=true]:text-white",
                            "group-data-[focused=true]/day:border-transparent group-data-[focused=true]/day:ring-0",
                            "focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0",
                        ),
                    }}
                />
            </PopoverContent>
        </Popover>
    );
};

const AddRoomModal: React.FC<AddRoomModalProps> = ({
    open,
    target,
    onClose,
    onAdded,
    onCharge,
}) => {
    const [stayType, setStayType] = React.useState<StayType>("overnight");
    const [checkIn, setCheckIn] = React.useState<Dayjs>(dayjs().startOf("day"));
    const [checkOut, setCheckOut] = React.useState<Dayjs>(
        dayjs().startOf("day").add(1, "day"),
    );
    const [roomId, setRoomId] = React.useState<number | undefined>(undefined);
    const [submitting, setSubmitting] = React.useState(false);
    const [error, setError] = React.useState<string | null>(null);

    // Reset every time the modal opens
    React.useEffect(() => {
        if (open) {
            setStayType("overnight");
            setCheckIn(dayjs().startOf("day"));
            setCheckOut(dayjs().startOf("day").add(1, "day"));
            setRoomId(undefined);
            setError(null);
            setSubmitting(false);
        }
    }, [open]);

    const { data: rooms = [], isLoading } = useQuery({
        queryKey: ["add-room-modal-rooms"],
        queryFn: async () => {
            const { data } = await api.get("/rooms");
            return normalizeRooms(data);
        },
        enabled: open,
    });

    const selectableRooms = React.useMemo(
        () =>
            rooms.filter(
                (r) =>
                    r.status !== "maintenance" &&
                    !(target?.existingRoomIds ?? []).includes(r.id),
            ),
        [rooms, target],
    );

    const selectedRoom = selectableRooms.find((r) => r.id === roomId);

    const nights =
        stayType === "short_stay"
            ? 1
            : Math.max(
                  1,
                  checkOut.startOf("day").diff(checkIn.startOf("day"), "day"),
              );

    const rate = selectedRoom
        ? stayType === "short_stay"
            ? (selectedRoom.short_stay_price ?? selectedRoom.base_price)
            : selectedRoom.base_price
        : 0;

    const subtotal = stayType === "short_stay" ? rate : rate * nights;

    const handleStayTypeChange = (value: StayType) => {
        setStayType(value);
        setError(null);
        if (value === "overnight" && !checkOut.isAfter(checkIn, "day")) {
            setCheckOut(checkIn.add(1, "day"));
        }
    };

    const handleCheckInChange = (d: Dayjs) => {
        setCheckIn(d.startOf("day"));
        setError(null);
        if (!checkOut.isAfter(d, "day")) {
            setCheckOut(d.startOf("day").add(1, "day"));
        }
    };

    const handleSubmit = async () => {
        if (!target) return;
        if (!selectedRoom) {
            setError("Please select a room.");
            return;
        }

        setSubmitting(true);
        setError(null);

        const effectiveCheckOut =
            stayType === "short_stay" ? checkIn : checkOut;

        const payload = {
            booking_id: target.bookingId,
            room_id: selectedRoom.id,
            status: "pending",
            stay_type: stayType,
            check_in_date: checkIn.format("YYYY-MM-DD"),
            check_out_date: effectiveCheckOut.format("YYYY-MM-DD"),
            price_at_time_of_booking: rate,
            subtotal,
        };

        try {
            // 1. Dry run: make sure the room is free BEFORE taking any money
            await api.post("/booked-rooms", {
                ...payload,
                validate_only: true,
            });

            // 2. The real creation (runs after payment is collected)
            const isPaidUpfront = !!onCharge && subtotal > 0;

            const createRoom = async () => {
                await api.post("/booked-rooms", {
                    ...payload,
                    // Bayad na (onCharge) = confirmed na agad
                    status: isPaidUpfront ? "confirmed" : "pending",
                });
                toast.success(`Room ${selectedRoom.room_number} added`);
                await onAdded();
            };

            if (onCharge && subtotal > 0) {
                onCharge({
                    amount: subtotal,
                    note:
                        stayType === "short_stay"
                            ? "Short stay"
                            : `${nights} night${nights > 1 ? "s" : ""}`,
                    roomNumber: selectedRoom.room_number,
                    run: createRoom,
                });
                onClose();
                return;
            }

            await createRoom();
            onClose();
        } catch (err: any) {
            const data = err?.response?.data;
            const firstValidation = data?.errors
                ? (Object.values(data.errors)[0] as string[])?.[0]
                : undefined;
            setError(firstValidation || data?.message || "Failed to add room.");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Dialog
            open={open}
            onOpenChange={(nextOpen) => {
                if (!nextOpen && !submitting) onClose();
            }}
        >
            <DialogContent
                showCloseButton={false}
                className={cn(
                    "z-[60] w-full max-w-[calc(100%-2rem)] gap-0 rounded-xl border-0 bg-white p-0 text-gray-900 shadow-none ring-0 ring-offset-0 sm:max-w-[480px]",
                    NO_RING,
                )}
                style={{ outline: "none", boxShadow: "none", border: "none" }}
                onInteractOutside={(event) => {
                    if (submitting) event.preventDefault();
                }}
                onEscapeKeyDown={(event) => {
                    if (submitting) event.preventDefault();
                }}
            >
                <DialogHeader className="gap-1 px-6 pt-5 text-left">
                    <DialogTitle
                        className="flex items-center gap-2 text-base font-semibold"
                        style={{ color: INK }}
                    >
                        <Home className="size-4" style={{ color: MINT_GREEN }} />
                        Add Room
                    </DialogTitle>
                    <DialogDescription className="text-xs text-slate-500">
                        Add another room to this booking.
                    </DialogDescription>
                </DialogHeader>

                <div className="px-6 py-4">
                    {target?.guestName && (
                        <div
                            className="mb-4 rounded-lg border px-3 py-2"
                            style={{
                                background: MINT_GREEN_BG,
                                borderColor: BORDER,
                            }}
                        >
                            <p className="text-[11px] text-slate-500">
                                Adding to booking
                            </p>
                            <div className="flex flex-wrap items-baseline gap-x-2">
                                <span
                                    className="text-[13px] font-semibold"
                                    style={{ color: INK }}
                                >
                                    {target.guestName}
                                </span>
                                {target.bookingReference && (
                                    <span className="text-[11px] text-slate-500">
                                        {target.bookingReference}
                                    </span>
                                )}
                            </div>
                        </div>
                    )}

                    <div className="mb-3.5">
                        <FieldLabel>Stay Type</FieldLabel>
                        <ToggleGroup
                            type="single"
                            variant="outline"
                            value={stayType}
                            onValueChange={(value) => {
                                if (value) {
                                    handleStayTypeChange(value as StayType);
                                }
                            }}
                            className="w-full gap-2"
                        >
                            <ToggleGroupItem
                                value="overnight"
                                className={cn(
                                    "h-9 flex-1 border-input data-[state=on]:border-emerald-500 data-[state=on]:bg-emerald-50 data-[state=on]:text-emerald-700",
                                    NO_RING,
                                )}
                            >
                                Overnight
                            </ToggleGroupItem>
                            <ToggleGroupItem
                                value="short_stay"
                                className={cn(
                                    "h-9 flex-1 border-input data-[state=on]:border-emerald-500 data-[state=on]:bg-emerald-50 data-[state=on]:text-emerald-700",
                                    NO_RING,
                                )}
                            >
                                Short Stay
                            </ToggleGroupItem>
                        </ToggleGroup>
                    </div>

                    <div
                        className="mb-3.5 grid gap-3"
                        style={{
                            gridTemplateColumns:
                                stayType === "overnight" ? "1fr 1fr" : "1fr",
                        }}
                    >
                        <div>
                            <FieldLabel>Check-in Date</FieldLabel>
                            <DateField
                                value={checkIn}
                                onChange={handleCheckInChange}
                                disabledDate={(date) =>
                                    dayjs(date).isBefore(dayjs(), "day")
                                }
                            />
                        </div>

                        {stayType === "overnight" && (
                            <div>
                                <FieldLabel>Check-out Date</FieldLabel>
                                <DateField
                                    value={checkOut}
                                    onChange={(d) => {
                                        setCheckOut(d.startOf("day"));
                                        setError(null);
                                    }}
                                    disabledDate={(date) =>
                                        !dayjs(date).isAfter(checkIn, "day")
                                    }
                                />
                            </div>
                        )}
                    </div>

                    <div className="mb-3.5">
                        <FieldLabel>Room</FieldLabel>
                        <Select
                            value={
                                roomId !== undefined
                                    ? String(roomId)
                                    : undefined
                            }
                            onValueChange={(value) => {
                                setRoomId(Number(value));
                                setError(null);
                            }}
                            disabled={isLoading}
                        >
                            <SelectTrigger
                                className={cn(
                                    "h-9 w-full rounded-lg border-input bg-transparent px-3 text-sm text-slate-700",
                                    NO_RING,
                                )}
                            >
                                <SelectValue
                                    placeholder={
                                        isLoading
                                            ? "Loading rooms..."
                                            : "Select a room"
                                    }
                                />
                                {isLoading && (
                                    <Loader2 className="size-3.5 animate-spin text-slate-400" />
                                )}
                            </SelectTrigger>
                            <SelectContent className="z-[70] rounded-lg ring-0">
                                {selectableRooms.length === 0 ? (
                                    <div className="px-2 py-3 text-center text-xs text-slate-500">
                                        No rooms found
                                    </div>
                                ) : (
                                    selectableRooms.map((r) => {
                                        const price =
                                            stayType === "short_stay"
                                                ? (r.short_stay_price ??
                                                  r.base_price)
                                                : r.base_price;
                                        return (
                                            <SelectItem
                                                key={r.id}
                                                value={String(r.id)}
                                                className={cn(
                                                    "py-1.5",
                                                    NO_RING,
                                                )}
                                            >
                                                <span className="flex w-full items-center justify-between gap-3">
                                                    <span className="flex min-w-0 items-center gap-1.5">
                                                        <strong className="font-semibold">
                                                            Room {r.room_number}
                                                        </strong>
                                                        <span className="truncate text-xs text-slate-500">
                                                            {r.type_name}
                                                        </span>
                                                    </span>
                                                    <span
                                                        className="shrink-0 text-xs font-semibold"
                                                        style={{
                                                            color: MINT_GREEN,
                                                        }}
                                                    >
                                                        {peso(price)}
                                                    </span>
                                                </span>
                                            </SelectItem>
                                        );
                                    })
                                )}
                            </SelectContent>
                        </Select>
                    </div>

                    {selectedRoom && (
                        <div
                            className="mb-3.5 rounded-lg border px-3 py-2.5"
                            style={{ borderColor: BORDER }}
                        >
                            <div className="mb-1.5 flex justify-between">
                                <span className="text-xs text-slate-500">
                                    {stayType === "short_stay"
                                        ? "Short stay rate"
                                        : `Rate × ${nights} night${nights > 1 ? "s" : ""}`}
                                </span>
                                <span className="text-xs text-slate-700">
                                    {stayType === "short_stay"
                                        ? peso(rate)
                                        : `${peso(rate)} × ${nights}`}
                                </span>
                            </div>
                            <div className="flex justify-between border-t border-dashed border-slate-200 pt-1.5">
                                <span className="text-[13px] font-semibold text-slate-800">
                                    Room Total
                                </span>
                                <span
                                    className="text-[15px] font-bold"
                                    style={{ color: MINT_GREEN }}
                                >
                                    {peso(subtotal)}
                                </span>
                            </div>
                        </div>
                    )}

                    {error && (
                        <Alert
                            variant="destructive"
                            className="rounded-lg border-red-200 bg-red-50 py-2"
                        >
                            <AlertDescription className="text-xs text-red-600">
                                {error}
                            </AlertDescription>
                        </Alert>
                    )}
                </div>

                <DialogFooter className="mx-0 mb-0 flex-row justify-end gap-2 rounded-b-xl border-t border-slate-100 bg-slate-50/60 px-6 py-3.5 sm:justify-end">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={onClose}
                        disabled={submitting}
                        className={cn(
                            "h-9 rounded-lg border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-700",
                            NO_RING,
                        )}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        onClick={handleSubmit}
                        disabled={!selectedRoom || submitting}
                        className={cn(
                            "h-9 rounded-lg px-4 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50",
                            NO_RING,
                        )}
                        style={{ background: MINT_GREEN }}
                    >
                        {submitting ? (
                            <>
                                <Loader2 className="size-3.5 animate-spin" />
                                Please wait...
                            </>
                        ) : onCharge && subtotal > 0 ? (
                            "Continue to Payment"
                        ) : (
                            "Add Room"
                        )}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

export default AddRoomModal;
