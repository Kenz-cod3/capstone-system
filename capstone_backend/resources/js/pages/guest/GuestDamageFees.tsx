import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    BedDouble,
    CheckCircle2,
    Hash,
    Loader2,
    QrCode,
    ShieldCheck,
    X,
} from "lucide-react";
import api from "@/services/api";

interface Incident {
    id: number;
    charged_booking_id?: number | null;
    damage_cost: string | number | null;
    note?: string | null;
    description?: string | null;
    reported_at?: string;
    created_at?: string;
    photo_urls?: string[];
    room_number?: string;
    booking_reference?: string;
    room?: { room_number?: string };
    booking?: {
        booking_reference?: string;
        reference?: string;
        room?: { room_number?: string };
    };
}

interface QrState {
    incidentId: number;
    amount: number;
    imageUrl: string | null;
    testUrl: string | null;
    room: string;
}

const roomNo = (i: Incident) =>
    i.room?.room_number ?? i.booking?.room?.room_number ?? i.room_number ?? "—";

const bookingRef = (i: Incident) =>
    i.booking?.booking_reference ??
    i.booking?.reference ??
    i.booking_reference ??
    "";

const peso = (n: number) =>
    new Intl.NumberFormat("en-PH", {
        style: "currency",
        currency: "PHP",
        minimumFractionDigits: 2,
    }).format(n);

export default function GuestDamageFees() {
    const navigate = useNavigate();
    const [fees, setFees] = useState<Incident[]>([]);
    const [loading, setLoading] = useState(true);
    const [payingId, setPayingId] = useState<number | null>(null);
    const [error, setError] = useState("");
    const [preview, setPreview] = useState<string | null>(null);
    const [qr, setQr] = useState<QrState | null>(null);

    const fetchFees = useCallback(async (silent = false) => {
        try {
            if (!silent) setLoading(true);
            const res = await api.get("/incidents/my-unsettled");
            setFees(Array.isArray(res.data) ? res.data : []);
        } catch {
            setFees([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchFees();
    }, [fetchFees]);

    // Pagbalik galing PayMongo tab, i-refresh ang listahan.
    useEffect(() => {
        const onFocus = () => fetchFees(true);
        window.addEventListener("focus", onFocus);
        document.addEventListener("visibilitychange", onFocus);
        return () => {
            window.removeEventListener("focus", onFocus);
            document.removeEventListener("visibilitychange", onFocus);
        };
    }, [fetchFees]);

    // Kapag zero na, kusang lilipat sa dashboard.
    useEffect(() => {
        if (!loading && fees.length === 0) {
            const t = setTimeout(
                () => navigate("/guest-dashboard", { replace: true }),
                2200,
            );
            return () => clearTimeout(t);
        }
    }, [loading, fees.length, navigate]);

    // Isara ang photo preview / QR modal gamit ang Escape.
    useEffect(() => {
        if (!preview && !qr) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                setPreview(null);
                setQr(null);
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [preview, qr]);

    // Poll the DB (read-only). Only the PayMongo webhook marks it paid.
    useEffect(() => {
        if (!qr) return;
        const incidentId = qr.incidentId;
        const t = window.setInterval(async () => {
            try {
                const res = await api.get(
                    `/incidents/${incidentId}/payment-status`,
                );
                if (res.data?.paid === true) {
                    window.clearInterval(t);
                    setQr(null);
                    await fetchFees(true);
                }
            } catch {
                /* try again next tick */
            }
        }, 4000);
        return () => window.clearInterval(t);
    }, [qr?.incidentId, fetchFees]);

    const total = fees.reduce((s, f) => s + Number(f.damage_cost || 0), 0);

    const handlePay = async (f: Incident) => {
        // Na-charge na sa isang booking: doon babayaran, hindi hiwalay
        if (f.charged_booking_id) {
            navigate(`/guest/bookings/${f.charged_booking_id}`);
            return;
        }

        try {
            setPayingId(f.id);
            setError("");
            const res = await api.post(`/incidents/${f.id}/pay-qr`);

            if (!res.data?.qr_image_url) {
                setError("Could not generate the QR. Please try again.");
                return;
            }

            setQr({
                incidentId: f.id,
                amount: Number(f.damage_cost) || 0,
                imageUrl: res.data.qr_image_url,
                testUrl: res.data.test_url ?? null,
                room: roomNo(f),
            });
        } catch (e: any) {
            setError(
                e.response?.data?.message ||
                    "Could not start the payment. Please try again.",
            );
        } finally {
            setPayingId(null);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center py-32">
                <Loader2 className="w-6 h-6 animate-spin text-[#1a4a35]" />
            </div>
        );
    }

    if (fees.length === 0) {
        return (
            <div className="max-w-sm mx-auto px-4 py-28 text-center font-['Inter']">
                <div className="w-14 h-14 rounded-full bg-[#eaf3ea] flex items-center justify-center mx-auto mb-5">
                    <CheckCircle2 className="w-7 h-7 text-[#1a4a35]" />
                </div>
                <h1 className="text-[#0d2e1f] text-2xl font-bold font-['Playfair_Display'] mb-2">
                    No outstanding balance
                </h1>
                <p className="text-gray-500 text-sm">
                    Taking you to your dashboard…
                </p>
            </div>
        );
    }

    return (
        <div className="max-w-xl mx-auto px-4 sm:px-6 py-10 font-['Inter']">
            {/* Summary */}
            <div className="rounded-3xl bg-[#0d2e1f] text-white p-6 sm:p-8 mb-6 border-b-4 border-[#c9a96e]">
                <p className="text-[#c9a96e] text-xs tracking-wide mb-1">
                    Total unsettled
                </p>
                <p className="text-4xl sm:text-5xl font-bold font-['Playfair_Display'] mb-4">
                    {peso(total)}
                </p>
                <p className="text-white/70 text-sm max-w-[16rem]">
                    Settle your damage fees to unlock booking again.
                </p>
            </div>

            {error && (
                <div
                    role="alert"
                    className="mb-4 bg-red-50 border border-red-100 text-red-700 px-4 py-3 rounded-xl text-sm"
                >
                    {error}
                </div>
            )}

            {/* Fee list */}
            <div className="space-y-3 mb-6">
                {fees.map((f) => {
                    const ref = bookingRef(f);
                    const busy = payingId === f.id;
                    const photos = f.photo_urls ?? [];
                    const reported = f.reported_at ?? f.created_at;
                    return (
                        <div
                            key={f.id}
                            className="bg-white rounded-2xl border border-gray-200 p-5"
                        >
                            <div className="flex items-start justify-between gap-4">
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap mb-2">
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#eaf3ea] text-[#1a4a35] text-xs font-medium">
                                            <BedDouble className="w-3.5 h-3.5" />
                                            Room {roomNo(f)}
                                        </span>
                                        {ref && (
                                            <span className="inline-flex items-center gap-1 text-gray-400 text-xs font-mono">
                                                <Hash className="w-3 h-3" />
                                                {ref}
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-gray-900 text-base capitalize">
                                        {f.note ||
                                            f.description ||
                                            "Damage fee"}
                                    </p>
                                    {reported && (
                                        <p className="text-gray-400 text-xs mt-1">
                                            Reported{" "}
                                            {new Date(
                                                reported,
                                            ).toLocaleDateString("en-PH", {
                                                month: "short",
                                                day: "numeric",
                                                year: "numeric",
                                            })}
                                        </p>
                                    )}
                                </div>
                                <p className="text-[#0d2e1f] text-xl font-bold font-['Playfair_Display'] shrink-0">
                                    {peso(Number(f.damage_cost || 0))}
                                </p>
                            </div>

                            {photos.length > 0 && (
                                <div className="mt-4">
                                    <p className="text-gray-400 text-xs mb-2">
                                        Photo evidence
                                    </p>
                                    <div className="flex gap-2 flex-wrap">
                                        {photos.map((url, i) => (
                                            <button
                                                key={url}
                                                type="button"
                                                onClick={() => setPreview(url)}
                                                aria-label={`View damage photo ${i + 1}`}
                                                className="w-20 h-20 rounded-xl overflow-hidden border border-gray-200 bg-gray-50 hover:opacity-90 transition-opacity focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1a4a35]"
                                            >
                                                <img
                                                    src={url}
                                                    alt={`Damage photo ${i + 1}`}
                                                    loading="lazy"
                                                    className="w-full h-full object-cover"
                                                />
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <button
                                onClick={() => handlePay(f)}
                                disabled={busy}
                                className="mt-4 w-full inline-flex items-center justify-center gap-2 h-11 rounded-xl bg-[#1a4a35] text-white text-sm font-medium hover:bg-[#0d2e1f] transition-colors disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1a4a35]"
                            >
                                {busy ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <QrCode className="w-4 h-4" />
                                )}
                                {f.charged_booking_id
                                    ? "View booking to pay"
                                    : "Pay via QR Ph"}
                            </button>
                        </div>
                    );
                })}
            </div>

            <p className="flex items-center justify-center gap-2 text-gray-400 text-xs text-center">
                <ShieldCheck className="w-4 h-4 text-[#1a4a35] shrink-0" />
                Secure payment. Booking unlocks right after you pay.
            </p>

            {/* QR Ph payment modal */}
            {qr && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
                    onClick={() => setQr(null)}
                >
                    <div
                        className="bg-white rounded-2xl p-6 w-full max-w-sm text-center"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <button
                            type="button"
                            onClick={() => setQr(null)}
                            aria-label="Close"
                            className="ml-auto flex w-8 h-8 items-center justify-center rounded-full hover:bg-gray-100"
                        >
                            <X className="w-4 h-4" />
                        </button>
                        <p className="text-gray-500 text-sm">Room {qr.room}</p>
                        <p className="text-[#0d2e1f] text-3xl font-bold font-['Playfair_Display'] my-2">
                            {peso(qr.amount)}
                        </p>
                        {qr.imageUrl && (
                            <img
                                src={qr.imageUrl}
                                alt="QR Ph"
                                className="mx-auto w-60 h-60 rounded-xl border border-gray-200 p-2"
                            />
                        )}
                        <p className="flex items-center justify-center gap-2 text-gray-500 text-xs mt-3">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Waiting for payment…
                        </p>
                        {qr.testUrl && (
                            <a
                                href={qr.testUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-block mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700"
                            >
                                Test mode: simulate payment ↗
                            </a>
                        )}
                    </div>
                </div>
            )}

            {/* Photo preview */}
            {preview && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
                    onClick={() => setPreview(null)}
                >
                    <button
                        type="button"
                        onClick={() => setPreview(null)}
                        aria-label="Close photo"
                        className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
                    >
                        <X className="w-5 h-5" />
                    </button>
                    <img
                        src={preview}
                        alt="Damage photo"
                        className="max-w-full max-h-[85dvh] rounded-xl object-contain"
                        onClick={(e) => e.stopPropagation()}
                    />
                </div>
            )}
        </div>
    );
}