import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
    Home,
    ChevronRight,
    ChevronLeft,
    ArrowLeft,
    Copy,
    Check,
    Calendar,
    Moon,
    Users,
    Maximize2,
    Wifi,
    Snowflake,
    Bath,
    Tv,
    Droplet,
    Sparkles,
    CreditCard,
    User,
    Mail,
    Phone,
    Headphones,
    Mail as MailIcon,
    Edit2,
    Loader2,
    Info,
    Camera,
} from "lucide-react";

import api from "../../services/api";

interface RoomImage {
    id: number;
    image_path: string;
    image_type?: "normal" | "360" | string;
}

interface RoomType {
    id?: number;
    type_name?: string;
    description?: string;
    base_price?: number;
    short_stay_price?: number;
    max_occupancy?: number;
    size?: number;
    amenities?: string[] | string | null;
}

interface RoomAmenity {
    id: number;
    name: string;
}

interface RoomData {
    id: number;
    room_number?: string;
    image_url?: string | null;
    images?: RoomImage[];
    panorama_url?: string | null;
    amenities?: RoomAmenity[];
    room_type?: RoomType;
}

interface BookedRoomData {
    id: number;
    status?: string;
    stay_type?: string;
    check_in_date?: string;
    check_out_date?: string;
    price_at_time_of_booking?: number;
    subtotal?: number;
    room?: RoomData;
}

interface GuestUser {
    first_name?: string;
    last_name?: string;
    email?: string;
    contact_number?: string;
}

interface PaymentData {
    id: number;
    payment_method?: string;
    reference_number?: string;
    gcash_reference?: string;
    bank_reference?: string;
    payment_status?: string;
    payment_date?: string;
    amount?: number;
}

interface HistoryData {
    id: number;
    new_status?: string;
    changed_at?: string;
}

interface BookingData {
    id: number;
    booking_reference: string;
    total_price: number;
    damage_fee?: number | string;
    created_at?: string;
    user?: GuestUser | null;
    walk_in_guest?: GuestUser | null;
    booked_rooms?: BookedRoomData[];
    payments?: PaymentData[];
    histories?: HistoryData[];
}

const STATUS_CONFIG: Record<
    string,
    { bg: string; text: string; dot: string; label: string }
> = {
    pending: {
        bg: "bg-amber-50",
        text: "text-amber-700",
        dot: "bg-amber-500",
        label: "Pending",
    },
       confirmed: {
        bg: "bg-green-50",
        text: "text-green-700",
        dot: "bg-green-500",
        label: "Confirmed",
    },
    checked_in: {
        bg: "bg-blue-50",
        text: "text-blue-700",
        dot: "bg-blue-500",
        label: "Checked In",
    },
    checked_out: {
        bg: "bg-green-50",
        text: "text-green-700",
        dot: "bg-green-500",
        label: "Checked Out",
    },
    cancelled: {
        bg: "bg-red-50",
        text: "text-red-700",
        dot: "bg-red-500",
        label: "Cancelled",
    },
    refunded: {
        bg: "bg-purple-50",
        text: "text-purple-700",
        dot: "bg-purple-500",
        label: "Refunded",
    },
    awaiting_payment: {
        bg: "bg-gray-100",
        text: "text-gray-700",
        dot: "bg-gray-400",
        label: "Awaiting Payment",
    },
    awaiting_confirmation: {
        bg: "bg-amber-50",
        text: "text-amber-700",
        dot: "bg-amber-500",
        label: "Awaiting Confirmation",
    },
};

const getAmenityIcon = (label: string) => {
    const l = label.toLowerCase();
    if (l.includes("wifi")) return Wifi;
    if (l.includes("air") || l.includes("aircon")) return Snowflake;
    if (l.includes("bathroom")) return Bath;
    if (l.includes("tv") || l.includes("television")) return Tv;
    if (l.includes("shower") || l.includes("hot") || l.includes("water"))
        return Droplet;
    return Sparkles;
};

const API_ORIGIN = (api.defaults.baseURL || "").replace(/\/api\/?$/, "");
const buildImageUrl = (path?: string | null) => {
    if (!path) return null;
    if (path.startsWith("http")) return path;
    return `${API_ORIGIN}/storage/${path}`;
};

const formatPrice = (price: number) =>
    new Intl.NumberFormat("en-PH", {
        style: "currency",
        currency: "PHP",
        minimumFractionDigits: 0,
    }).format(price || 0);

const formatDate = (dateStr?: string) => {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleDateString("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
};

const formatDateTime = (dateStr?: string) => {
    if (!dateStr) return "—";
    return new Date(dateStr).toLocaleString("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
    });
};

const NOOP = () => {};

const CONFIRM_WITHIN_MINUTES = 15; // palitan base sa realistic na response ng staff

const formatAgo = (ms: number) => {
    const mins = Math.floor(Math.max(0, ms) / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins} min ago`;
    const h = Math.floor(mins / 60);
    return `${h}h ${mins % 60}m ago`;
};

const formatDuration = (ms: number) => {
    const mins = Math.max(1, Math.round(ms / 60000));
    if (mins < 60) return `${mins} minute${mins > 1 ? "s" : ""}`;
    const h = Math.floor(mins / 60);
    return `${h}h ${mins % 60}m`;
};

export default function GuestBookingDetails() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();

    const [booking, setBooking] = useState<BookingData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [activeImage, setActiveImage] = useState(0);
    const [copied, setCopied] = useState(false);

    const [now, setNow] = useState(Date.now());

    const fetchBooking = useCallback(
        async (silent = false) => {
            try {
                if (!silent) setLoading(true);
                const res = await api.get(`/bookings/${id}`);
                setBooking(res.data);
            } catch (err) {
                console.log("BOOKING DETAILS ERROR:", err);
                if (!silent) setError("Failed to load booking details.");
            } finally {
                if (!silent) setLoading(false);
            }
        },
        [id],
    );

    useEffect(() => {
        if (id) fetchBooking();
    }, [id, fetchBooking]);

    // update ng "Paid X ago" bawat 30s
    useEffect(() => {
        const t = setInterval(() => setNow(Date.now()), 30000);
        return () => clearInterval(t);
    }, []);

    const _room = booking?.booked_rooms?.[0];
    const _paid = booking?.payments?.some((p) => p.payment_status === "paid");
    const isWaiting =
        (_room?.status || "").toLowerCase() === "pending" && !!_paid;

    // auto-refresh bawat 10s habang naghihintay ng confirmation
    useEffect(() => {
        if (!isWaiting) return;
        const t = setInterval(() => fetchBooking(true), 10000);
        return () => clearInterval(t);
    }, [isWaiting, fetchBooking]);

    if (loading) {
        return (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 flex flex-col items-center justify-center">
                <Loader2 className="w-8 h-8 text-[#1a4a35] animate-spin mb-4" />
                <p className="text-[#1a4a35]/60 text-sm">
                    Loading booking details…
                </p>
            </div>
        );
    }

    if (error || !booking) {
        return (
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center">
                <p className="text-gray-500">{error || "Booking not found."}</p>
                <Link
                    to="/guest/bookings"
                    className="inline-block mt-4 px-6 py-2.5 bg-[#c9a96e] text-[#0d2e1f] rounded-full font-medium hover:bg-[#d9bb84] transition-colors"
                >
                    Back to My Bookings
                </Link>
            </div>
        );
    }

    const bookedRoom = booking.booked_rooms?.[0];
    const room = bookedRoom?.room;
    const roomType = room?.room_type;
    // Kunin ang PAID payment, hindi basta unang row
    const payment =
        booking.payments?.find((p) => p.payment_status === "paid") ??
        booking.payments?.[0];
    const isPaid = payment?.payment_status === "paid";
    const guest = booking.user || booking.walk_in_guest;
    const damageFee = Number(booking.damage_fee || 0);
    const grandTotal = Number(booking.total_price || 0) + damageFee;

    const rawStatus = (bookedRoom?.status || "pending")
        .toLowerCase()
        .replace("-", "_");

    const status =
        rawStatus === "pending"
            ? isPaid
                ? "awaiting_confirmation"
                : "awaiting_payment"
            : rawStatus;

    const statusCfg = STATUS_CONFIG[status] ?? {
        bg: "bg-gray-100",
        text: "text-gray-700",
        dot: "bg-gray-400",
        label: status,
    };

    const paidAt = payment?.payment_date
        ? new Date(payment.payment_date).getTime()
        : null;

    const confirmedAtStr = booking.histories?.find(
        (h) => h.new_status === "confirmed",
    )?.changed_at;
    const confirmedAt = confirmedAtStr
        ? new Date(confirmedAtStr).getTime()
        : null;

    const waitedMs = paidAt ? now - paidAt : 0;
    const overExpected = waitedMs > CONFIRM_WITHIN_MINUTES * 60 * 1000;
    const confirmDurationMs =
        paidAt && confirmedAt ? confirmedAt - paidAt : null;

    const nights =
        bookedRoom?.check_in_date && bookedRoom?.check_out_date
            ? Math.max(
                  1,
                  Math.round(
                      (new Date(bookedRoom.check_out_date).getTime() -
                          new Date(bookedRoom.check_in_date).getTime()) /
                          (1000 * 60 * 60 * 24),
                  ),
              )
            : null;

    const images: string[] = (() => {
        if (room?.images && room.images.length > 0) {
            const normalOnly = room.images.filter(
                (img) => (img.image_type ?? "normal") !== "360",
            );
            return (normalOnly.length > 0 ? normalOnly : room.images)
                .map((img) => buildImageUrl(img.image_path))
                .filter((u): u is string => Boolean(u));
        }
        if (room?.image_url) return [room.image_url];
        return [];
    })();

    const thumbnails = images.filter((_, i) => i !== activeImage).slice(0, 3);
    const remainingCount = Math.max(0, images.length - 1 - thumbnails.length);

    const goPrev = () =>
        setActiveImage((i) =>
            images.length ? (i - 1 + images.length) % images.length : 0,
        );
    const goNext = () =>
        setActiveImage((i) => (images.length ? (i + 1) % images.length : 0));

    const handleCopyReference = async () => {
        try {
            await navigator.clipboard.writeText(booking.booking_reference);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch {
            // clipboard API unavailable — silently ignore
        }
    };

    const amenities: string[] = (() => {
        if (room?.amenities && Array.isArray(room.amenities)) {
            const names = room.amenities
                .map((a) => a?.name)
                .filter((n): n is string => Boolean(n));
            if (names.length > 0) return names;
        }

        const raw = roomType?.amenities;
        if (!raw) return [];
        if (Array.isArray(raw)) return raw;

        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) return parsed;
        } catch {
            /* not JSON — fall through */
        }

        return raw
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
    })();

    // Payment reference — try all common field names so a booking paid via
    // GCash, bank, or any future method still shows something.
    const paymentReference =
        payment?.reference_number ||
        payment?.gcash_reference ||
        payment?.bank_reference ||
        null;

    return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            {/* Breadcrumb */}
            <div className="flex items-center gap-2 text-sm text-gray-500 mb-4">
                <Home className="w-4 h-4" />
                <Link
                    to="/guest/bookings"
                    className="hover:text-[#1a4a35] transition-colors"
                >
                    My Bookings
                </Link>
                <ChevronRight className="w-3.5 h-3.5" />
                <span className="text-gray-700">Booking Details</span>
            </div>

            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
                <div>
                    <h1
                        className="text-3xl font-bold text-[#0d2e1f]"
                        style={{ fontFamily: "Georgia" }}
                    >
                        Booking Details
                    </h1>
                    <p className="text-gray-500 mt-1">
                        Here are the details of your reservation.
                    </p>
                </div>
                <button
                    onClick={() => navigate("/guest/bookings")}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gray-100 text-gray-700 text-sm font-medium hover:bg-gray-200 transition-colors"
                >
                    <ArrowLeft className="w-4 h-4" />
                    Back to My Bookings
                </button>
            </div>

            {status === "awaiting_confirmation" && (
                <div className="mb-6 rounded-3xl border border-amber-100 bg-amber-50 p-6 flex items-start gap-3">
                    <Loader2 className="w-5 h-5 text-amber-600 animate-spin shrink-0 mt-0.5" />
                    <div>
                        <p className="font-semibold text-amber-800">
                            Payment received. Waiting for staff confirmation.
                        </p>
                        <p className="text-sm text-amber-700 mt-1">
                            Our staff will confirm your booking within{" "}
                            <span className="font-semibold">
                                {CONFIRM_WITHIN_MINUTES} minutes
                            </span>
                            . We'll notify you as soon as it's confirmed.
                        </p>
                        <p className="text-xs text-amber-700/80 mt-2">
                            Paid {formatAgo(waitedMs)}. This page updates
                            automatically.
                        </p>
                        {overExpected && (
                            <p className="text-xs font-medium text-amber-800 mt-2">
                                This is taking longer than usual. Please contact
                                our support team.
                            </p>
                        )}
                    </div>
                </div>
            )}

            {status === "awaiting_payment" && (
                <div className="mb-6 rounded-3xl border border-gray-100 bg-gray-50 p-6">
                    <p className="text-sm text-gray-600">
                        We haven't received your payment yet.
                    </p>
                </div>
            )}

            {rawStatus === "confirmed" && confirmDurationMs !== null && (
                <div className="mb-6 rounded-3xl border border-green-100 bg-green-50 p-6">
                    <p className="text-sm font-medium text-green-700">
                        Your booking was confirmed{" "}
                        {formatDuration(confirmDurationMs)} after payment. See
                        you soon!
                    </p>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* ── LEFT COLUMN ── */}
                <div className="lg:col-span-2 flex flex-col gap-6">
                    {/* Gallery + room info */}
                    <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
                        <div className="flex flex-col md:flex-row gap-6">
                            {/* Gallery */}
                            <div className="flex gap-3 md:w-[62%] shrink-0">
                                <div className="relative flex-1 h-[380px] rounded-2xl overflow-hidden bg-gray-100">
                                    {images.length > 0 ? (
                                        <img
                                            src={images[activeImage]}
                                            alt={
                                                roomType?.type_name ||
                                                "Room photo"
                                            }
                                            className="w-full h-full object-cover"
                                        />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center">
                                            <Camera className="w-10 h-10 text-gray-300" />
                                        </div>
                                    )}

                                    {roomType?.type_name && (
                                        <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-white/90 text-xs font-medium text-[#0d2e1f] flex items-center gap-1.5">
                                            <Calendar className="w-3 h-3" />
                                            {roomType.type_name}
                                        </span>
                                    )}

                                    {images.length > 1 && (
                                        <>
                                            <button
                                                onClick={goPrev}
                                                className="absolute left-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/50 hover:bg-black/70 flex items-center justify-center transition-colors"
                                                aria-label="Previous photo"
                                            >
                                                <ChevronLeft className="w-4 h-4 text-white" />
                                            </button>
                                            <button
                                                onClick={goNext}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/50 hover:bg-black/70 flex items-center justify-center transition-colors"
                                                aria-label="Next photo"
                                            >
                                                <ChevronRight className="w-4 h-4 text-white" />
                                            </button>
                                            <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-black/60 text-white text-[11px] flex items-center gap-1">
                                                <Camera className="w-3 h-3" />
                                                {activeImage + 1} /{" "}
                                                {images.length}
                                            </span>
                                        </>
                                    )}
                                </div>

                                {thumbnails.length > 0 && (
                                    <div className="flex flex-col gap-3 w-24">
                                        {thumbnails.map((src, i) => {
                                            const isLast =
                                                i === thumbnails.length - 1;
                                            const realIndex =
                                                images.indexOf(src);
                                            return (
                                                <button
                                                    key={src + i}
                                                    onClick={() =>
                                                        setActiveImage(
                                                            realIndex,
                                                        )
                                                    }
                                                    className="relative flex-1 rounded-xl overflow-hidden bg-gray-100"
                                                >
                                                    <img
                                                        src={src}
                                                        alt=""
                                                        className="w-full h-full object-cover"
                                                    />
                                                    {isLast &&
                                                        remainingCount > 0 && (
                                                            <div className="absolute inset-0 bg-black/50 flex items-center justify-center text-white font-semibold text-sm">
                                                                +
                                                                {remainingCount}
                                                            </div>
                                                        )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            {/* Room info */}
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-3 flex-wrap mb-1">
                                    <h2
                                        className="text-xl font-bold text-[#0d2e1f]"
                                        style={{ fontFamily: "Georgia" }}
                                    >
                                        Room {room?.room_number ?? "N/A"}
                                    </h2>
                                    <span
                                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${statusCfg.bg} ${statusCfg.text}`}
                                    >
                                        <span
                                            className={`w-1.5 h-1.5 rounded-full ${statusCfg.dot}`}
                                        />
                                        {statusCfg.label}
                                    </span>
                                </div>

                                <p className="text-gray-700 font-medium mb-2">
                                    {roomType?.type_name || "Room"}
                                </p>

                                <p className="text-sm text-gray-500 leading-relaxed mb-4">
                                    {roomType?.description ||
                                        "A cozy and comfortable room perfect for relaxation. Ideal for couples, families, or business travelers."}
                                </p>

                                <div className="border-t border-gray-100 pt-4 grid grid-cols-2 gap-y-3 gap-x-4 text-sm text-gray-600">
                                    {roomType?.max_occupancy && (
                                        <div className="flex items-center gap-2">
                                            <Users className="w-4 h-4 text-gray-400" />
                                            {roomType.max_occupancy} guests
                                        </div>
                                    )}
                                    {roomType?.size && (
                                        <div className="flex items-center gap-2">
                                            <Maximize2 className="w-4 h-4 text-gray-400" />
                                            {roomType.size} m²
                                        </div>
                                    )}
                                    {amenities.map((label) => {
                                        const Icon = getAmenityIcon(label);
                                        return (
                                            <div
                                                key={label}
                                                className="flex items-center gap-2"
                                            >
                                                <Icon className="w-4 h-4 text-gray-400" />
                                                {label}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Stay Information */}
                    <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-2">
                                <Calendar className="w-4 h-4 text-[#0d2e1f]" />
                                <p className="text-[#0d2e1f] font-semibold">
                                    Stay Information
                                </p>
                            </div>
                            <button
                                onClick={NOOP}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
                            >
                                <Edit2 className="w-3.5 h-3.5" />
                                Edit
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-gray-50 rounded-2xl p-4">
                            <div className="flex items-center gap-3">
                                <Calendar className="w-4 h-4 text-gray-400 shrink-0" />
                                <div>
                                    <p className="text-xs text-gray-500">
                                        Check-in Date
                                    </p>
                                    <p className="text-sm font-medium text-gray-900">
                                        {formatDate(bookedRoom?.check_in_date)}
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-3">
                                <Calendar className="w-4 h-4 text-gray-400 shrink-0" />
                                <div>
                                    <p className="text-xs text-gray-500">
                                        Check-out Date
                                    </p>
                                    <p className="text-sm font-medium text-gray-900">
                                        {formatDate(bookedRoom?.check_out_date)}
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-3">
                                <Moon className="w-4 h-4 text-gray-400 shrink-0" />
                                <div>
                                    <p className="text-xs text-gray-500">
                                        Length of Stay
                                    </p>
                                    <p className="text-sm font-medium text-gray-900">
                                        {nights
                                            ? `${nights} night${nights > 1 ? "s" : ""}`
                                            : "—"}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="mt-4 flex items-start gap-3 rounded-2xl bg-blue-50 px-4 py-3">
                            <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                            <p className="text-sm text-blue-700">
                                You can request changes to your booking by
                                contacting our support team.
                            </p>
                        </div>
                    </div>

                    {/* Payment Information */}
                    <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
                        <div className="flex items-center gap-2 mb-4">
                            <CreditCard className="w-4 h-4 text-[#0d2e1f]" />
                            <p className="text-[#0d2e1f] font-semibold">
                                Payment Information
                            </p>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-6 sm:items-center sm:justify-between">
                            <div className="space-y-3 text-sm">
                                <div className="flex justify-between gap-8">
                                    <span className="text-gray-500">
                                        Payment Method
                                    </span>
                                    <span className="font-medium text-gray-900 uppercase">
                                        {payment?.payment_method || "—"}
                                    </span>
                                </div>
                                <div className="flex justify-between gap-8">
                                    <span className="text-gray-500">
                                        Transaction ID
                                    </span>
                                    <span className="font-medium text-gray-900">
                                        {paymentReference
                                            ? `#${paymentReference}`
                                            : "—"}
                                    </span>
                                </div>
                                <div className="flex justify-between gap-8">
                                    <span className="text-gray-500">
                                        Payment Date
                                    </span>
                                    <span className="font-medium text-gray-900">
                                        {formatDateTime(payment?.payment_date)}
                                    </span>
                                </div>
                                <div className="flex justify-between gap-8">
                                    <span className="text-gray-500">
                                        Amount Paid
                                    </span>
                                    <span className="font-medium text-gray-900">
                                        {formatPrice(
                                            payment?.amount ?? grandTotal,
                                        )}
                                    </span>
                                </div>
                            </div>

                            {payment?.payment_status === "paid" && (
                                <div className="rounded-2xl bg-green-50 px-5 py-4 flex items-center gap-3 sm:w-64 shrink-0">
                                    <div className="w-8 h-8 rounded-full bg-green-500 flex items-center justify-center shrink-0">
                                        <Check
                                            className="w-4 h-4 text-white"
                                            strokeWidth={3}
                                        />
                                    </div>
                                    <div>
                                        <p className="text-sm font-semibold text-green-700">
                                            Payment Successful
                                        </p>
                                        <p className="text-xs text-green-600/80">
                                            Thank you for your payment!
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* ── RIGHT COLUMN ── */}
                <div className="flex flex-col gap-6">
                    {/* Booking Reference */}
                    <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
                        <div className="rounded-2xl bg-[#eaf3ea] px-4 py-3 flex items-center justify-between mb-5">
                            <div>
                                <p className="text-xs text-[#1a4a35]/70">
                                    Booking Reference
                                </p>
                                <p className="text-sm font-bold text-[#0d2e1f]">
                                    #{booking.booking_reference}
                                </p>
                            </div>
                            <button
                                onClick={handleCopyReference}
                                className="w-8 h-8 rounded-full bg-white flex items-center justify-center hover:bg-gray-50 transition-colors shrink-0"
                                aria-label="Copy booking reference"
                            >
                                {copied ? (
                                    <Check className="w-4 h-4 text-green-600" />
                                ) : (
                                    <Copy className="w-4 h-4 text-[#1a4a35]" />
                                )}
                            </button>
                        </div>

                        <div className="space-y-3 text-sm">
                            <div className="flex justify-between">
                                <span className="text-gray-500">
                                    Booking Date
                                </span>
                                <span className="font-medium text-gray-900">
                                    {formatDate(booking.created_at)}
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-gray-500">Check-in</span>
                                <span className="font-medium text-gray-900">
                                    {formatDate(bookedRoom?.check_in_date)}
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-gray-500">Check-out</span>
                                <span className="font-medium text-gray-900">
                                    {formatDate(bookedRoom?.check_out_date)}
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-gray-500">Nights</span>
                                <span className="font-medium text-gray-900">
                                    {nights
                                        ? `${nights} night${nights > 1 ? "s" : ""}`
                                        : "—"}
                                </span>
                            </div>
                            {roomType?.max_occupancy && (
                                <div className="flex justify-between">
                                    <span className="text-gray-500">
                                        Guests
                                    </span>
                                    <span className="font-medium text-gray-900">
                                        {roomType.max_occupancy} guests
                                    </span>
                                </div>
                            )}
                        </div>

                        {damageFee > 0 && (
                            <div className="border-t border-gray-100 mt-4 pt-4 space-y-2 text-sm">
                                <div className="flex justify-between">
                                    <span className="text-gray-500">
                                        Room total
                                    </span>
                                    <span className="font-medium text-gray-900">
                                        {formatPrice(
                                            Number(booking.total_price),
                                        )}
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-amber-700">
                                        Previous damage fee
                                    </span>
                                    <span className="font-medium text-amber-800">
                                        {formatPrice(damageFee)}
                                    </span>
                                </div>
                            </div>
                        )}

                        <div className="border-t border-gray-100 mt-4 pt-4 flex items-center justify-between">
                            <div>
                                <p className="text-xs text-gray-500">
                                    Total Amount
                                </p>
                                <p
                                    className="text-2xl font-bold text-[#c9a96e]"
                                    style={{ fontFamily: "Georgia" }}
                                >
                                    {formatPrice(grandTotal)}
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center justify-between mt-3">
                            <span className="text-sm text-gray-500">
                                Payment Status
                            </span>
                            {payment?.payment_status === "paid" ? (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-500 text-white text-xs font-medium">
                                    <Check
                                        className="w-3 h-3"
                                        strokeWidth={3}
                                    />
                                    Paid
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-700 text-xs font-medium">
                                    {payment?.payment_status || "Pending"}
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Guest Information */}
                    <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-2">
                                <User className="w-4 h-4 text-[#0d2e1f]" />
                                <p className="text-[#0d2e1f] font-semibold">
                                    Guest Information
                                </p>
                            </div>
                            <button
                                onClick={NOOP}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
                            >
                                <Edit2 className="w-3.5 h-3.5" />
                                Edit
                            </button>
                        </div>

                        <div className="space-y-3 text-sm">
                            <div className="flex justify-between gap-4">
                                <span className="text-gray-500">Name</span>
                                <span className="font-medium text-gray-900 text-right">
                                    {guest
                                        ? `${guest.first_name ?? ""} ${guest.last_name ?? ""}`.trim()
                                        : "—"}
                                </span>
                            </div>
                            <div className="flex justify-between gap-4">
                                <span className="text-gray-500">Email</span>
                                <span className="font-medium text-gray-900 text-right break-all">
                                    {guest?.email || "—"}
                                </span>
                            </div>
                            <div className="flex justify-between gap-4">
                                <span className="text-gray-500">Phone</span>
                                <span className="font-medium text-gray-900 text-right">
                                    {guest?.contact_number || "—"}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Need Help */}
                    <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
                        <div className="flex items-center gap-2 mb-3">
                            <Headphones className="w-4 h-4 text-[#0d2e1f]" />
                            <p className="text-[#0d2e1f] font-semibold">
                                Need Help?
                            </p>
                        </div>
                        <p className="text-sm text-gray-500 mb-4">
                            If you have any questions about your booking, feel
                            free to contact our support team.
                        </p>
                        <button
                            onClick={NOOP}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 text-sm font-medium text-[#0d2e1f] hover:bg-gray-50 transition-colors"
                        >
                            <MailIcon className="w-4 h-4" />
                            Contact Support
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
