import React from "react";
import {
    useParams,
    useNavigate,
    useLocation,
    useNavigationType,
} from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import api from "@/services/api";
import { message, Modal, Input, Typography, Button, Alert } from "antd";
import { Spin } from "antd";
import { WarningOutlined } from "@ant-design/icons";
import BookingDetails, {
    type BookingData,
    type RoomDetail,
    type StaffAttribution,
    type TimelineItem,
} from "@/components/AdminComponents/booking/BookingDetailsPage";
import PageLoader from "@/components/PageLoader";
import dayjs from "dayjs";
import FeePaymentModal, {
    FeePaymentRequest,
    FeeType,
    recordFeePayment,
} from "@/components/AdminComponents/booking/FeePaymentModal";
import AddOnsModal from "@/components/AdminComponents/booking/AddOnsModal";
import AddRoomModal from "@/components/AdminComponents/booking/AddRoomModal";
import nProgress from "nprogress";
import ProcessingOverlay, {
    useProcessing,
} from "@/components/ProcessingOverlay";
import "nprogress/nprogress.css";

const { Text } = Typography;

// Dapat pareho ng LATE_CHECKOUT_GRACE_MINUTES sa BookedRoomController
const LATE_CHECKOUT_GRACE_MINUTES = 60;

// Configure NProgress
nProgress.configure({
    minimum: 0.2,
    easing: "ease",
    speed: 500,
    showSpinner: false,
    trickleSpeed: 200,
});

// ---- helpers (same logic used in Bookings.tsx) ----

const formatDate = (date: string): string => {
    if (!date) return "-";
    return new Date(date).toLocaleDateString("en-PH", {
        year: "numeric",
        month: "short",
        day: "numeric",
    });
};

const formatDateTime = (datetime: string): string => {
    if (!datetime) return "-";
    return new Date(datetime).toLocaleString("en-PH", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
};

const formatTime = (datetime: string): string => {
    if (!datetime) return "-";
    return new Date(datetime).toLocaleTimeString("en-PH", {
        hour: "2-digit",
        minute: "2-digit",
    });
};

const formatStandardTime = (time: string): string => {
    if (!time) return "-";
    const [hours = 0, minutes = 0] = time.split(":").map(Number);
    const d = new Date();
    d.setHours(hours, minutes, 0, 0);
    return d.toLocaleTimeString("en-PH", {
        hour: "2-digit",
        minute: "2-digit",
    });
};

const getGuestName = (booking: any): string => {
    if (booking.booking_type === "online") {
        const firstName = booking.user?.first_name ?? "";
        const lastName = booking.user?.last_name ?? "";
        return `${firstName} ${lastName}`.trim() || "N/A";
    }
    return booking.walk_in_guest?.full_name || "Guest";
};

const getGuestPhone = (booking: any): string => {
    if (booking.booking_type === "online") {
        return booking.user?.contact_number || "N/A";
    }
    return booking.walk_in_guest?.contact_number || "N/A";
};

const getGuestEmail = (booking: any): string | undefined => {
    if (booking.booking_type === "online") {
        return booking.user?.email || undefined;
    }
    return booking.walk_in_guest?.email || undefined;
};

const getGuestAddress = (booking: any): string | undefined => {
    if (booking.booking_type === "online") {
        return booking.user?.address || undefined;
    }
    return booking.walk_in_guest?.address || undefined;
};

// Online guests lang ang may profile image (walk-in walang image field)
const getGuestAvatar = (booking: any): string | undefined => {
    if (booking.booking_type === "online") {
        return booking.user?.avatar_url || undefined;
    }
    return undefined;
};

const getGuestId = (booking: any): string | undefined => {
    if (booking.booking_type === "online") {
        return booking.user?.id_number || undefined;
    }
    return booking.walk_in_guest?.id_number || undefined;
};

/**
 * Derives the overall booking status from the individual booked_rooms' statuses.
 */
const deriveBookingStatus = (bookedRooms: any[], fallback: string): string => {
    if (!bookedRooms || bookedRooms.length === 0) return fallback;

    const statuses = bookedRooms.map((br) => br.status);

    if (statuses.every((s) => s === "checked_out")) return "checked_out";
    if (statuses.some((s) => s === "checked_in")) return "checked_in";
    if (statuses.every((s) => s === "cancelled")) return "cancelled";
    if (statuses.every((s) => s === "refunded")) return "refunded";
    if (statuses.every((s) => s === "confirmed" || s === "checked_out"))
        return "confirmed";
    if (statuses.some((s) => s === "confirmed")) return "confirmed";

    return fallback;
};

/**
 * Transforms the raw API booking response into the shape
 * required by the <BookingDetails /> component.
 */
const mapBookingToBookingData = (booking: any): BookingData => {
    const bookedRooms = booking.booked_rooms || [];
    const histories = booking.histories || [];
    const firstRoom = bookedRooms[0];

    // Build rooms with refund + adjustment + per-room add-ons information
    const rooms: RoomDetail[] = bookedRooms.map((br: any) => {
        const isRefunded = br.status === "refunded";
        const refundAmount = isRefunded ? Number(br.subtotal ?? 0) : 0;

        // Per-room add-ons
        const roomAddOns = (br.booking_add_ons || []).map((addon: any) => ({
            id: addon.id,
            name: addon.add_on?.add_on_name || "Unknown",
            price: Number(addon.add_on?.price || 0),
            quantity: addon.quantity || 1,
            subtotal: Number(addon.subtotal || 0),
        }));

        // Prefer overdue_started_at if present, fallback to expected_checkout_at
        const effectiveExpectedCheckout =
            br.overdue_started_at || br.expected_checkout_at || null;

        return {
            id: br.id,
            room_number: br.room?.room_number || "N/A",
            room_type: br.room?.room_type?.type_name || "-",
            rate_plan:
                br.stay_type === "short_stay" ? "Short Stay" : "Overnight",
            rate: Number(br.price_at_time_of_booking ?? br.subtotal ?? 0),
            subtotal: Number(br.subtotal ?? 0),
            nights: 1,
            guests: `${booking.user ? 2 : 1} Adults`,
            dates: `${formatDate(br.check_in_date)} - ${formatDate(br.check_out_date)}`,
            expected_checkout_at: effectiveExpectedCheckout,
            check_in_time: br.check_in_time || null,
            check_out_time: br.check_out_time || null,
            status: (br.status || "pending").replace(/_/g, " ").toUpperCase(),
            image_url: br.room?.image_url || undefined,
            original_price: br.room?.room_type?.base_price || undefined,
            refund_amount: refundAmount,
            is_refunded: isRefunded,

            // ✅ NEW FIELDS
            is_extended: br.is_extended === true,
            is_early_checkin: br.is_early_checkin === true,
            early_checkin_fee: Number(br.early_checkin_fee ?? 0),
            is_late_checkout: br.is_late_checkout === true,
            late_checkout_fee: Number(br.late_checkout_fee ?? 0),
            checkout_status: br.checkout_status || "ontime",
            key_returned: br.key_returned === true,
            overdue_started_at: br.overdue_started_at || null,
            stay_type: br.stay_type,
            add_ons: roomAddOns,
        };
    });

    // Build timeline with proper user attribution and status transitions
    const timeline: TimelineItem[] = [];

    // Helper function to format status
    const formatStatus = (status: string): string => {
        if (!status || status === "none") return "PENDING";
        return status.replace(/_/g, " ").toUpperCase();
    };

    // 1. Add "Booking Created" event
    let createdBy = "System";
    let createdRole = "";
    if (booking.created_by) {
        createdBy =
            `${booking.created_by.first_name || ""} ${booking.created_by.last_name || ""}`.trim() ||
            "System";
        createdRole = booking.created_by.role || "";
    }

    const bookingCreatedRaw =
        booking.created_at || booking.check_in_date || new Date().toISOString();

    timeline.push({
        title: "Booking Created",
        description: "Booking request submitted",
        time: formatDateTime(bookingCreatedRaw),
        raw_time: bookingCreatedRaw,
        by: createdBy,
        by_role: createdRole,
        status: "completed",
        old_status: undefined,
        new_status: "PENDING",
        is_override: false,
        override_reason: undefined,
    });

    // 2. Process ALL history entries
    histories.forEach((h: any) => {
        // Skip "none -> pending" entries (these are just the initial creation)
        if (h.old_status === "none" && h.new_status === "pending") {
            return;
        }

        let userName = "System";
        let userRole = "";

        if (h.user) {
            userName =
                `${h.user.first_name || ""} ${h.user.last_name || ""}`.trim() ||
                "System";
            userRole = h.user.role || "";
        } else if (h.changed_by_user) {
            userName =
                `${h.changed_by_user.first_name || ""} ${h.changed_by_user.last_name || ""}`.trim() ||
                "System";
            userRole = h.changed_by_user.role || "";
        }

        // Format statuses with proper handling of 'none'
        const oldFormatted = h.old_status
            ? formatStatus(h.old_status)
            : "PENDING";
        const newFormatted = h.new_status
            ? formatStatus(h.new_status)
            : "PENDING";

        let title = "";
        let description = "";

        // Determine title and description based on status change
        const oldStatus =
            h.old_status === "none" ? "pending" : h.old_status || "pending";
        const newStatus =
            h.new_status === "none" ? "pending" : h.new_status || "pending";

        // Check if this is an archived (trash) entry
        if (newStatus === "archived") {
            title = "Room Moved to Trash";
            description = `${oldFormatted} → ${newFormatted}`;
        }
        // Check if this is a restore entry
        else if (
            h.change_note &&
            h.change_note.toLowerCase().includes("restored")
        ) {
            title = "Room Restored";
            description = `${oldFormatted} → ${newFormatted}`;
        }
        // Check if this is an extend entry
        else if (
            h.change_note &&
            h.change_note.toLowerCase().includes("extended")
        ) {
            title = "Stay Extended";
            description = h.change_note || `${oldFormatted} → ${newFormatted}`;
        }
        // Check status transitions
        else if (oldStatus === "pending" && newStatus === "confirmed") {
            title = "Booking Confirmed";
            description = `${oldFormatted} → ${newFormatted}`;
        } else if (
            (oldStatus === "confirmed" || oldStatus === "pending") &&
            newStatus === "checked_in"
        ) {
            title = "Guest Checked In";
            description = `${oldFormatted} → ${newFormatted}`;

            if (h.change_note && h.change_note.includes("Early Check-in")) {
                const match = h.change_note.match(/\(([^)]+)\)/);
                if (match) {
                    description += ` • ${match[1]}`;
                }
            }
        } else if (oldStatus === "checked_in" && newStatus === "checked_out") {
            title = "Guest Checked Out";

            const checkInDate = booking.check_in_date
                ? formatDate(booking.check_in_date)
                : "-";

            description = `${oldFormatted} → ${newFormatted} • Check-in Date: ${checkInDate}`;
        } else if (newStatus === "cancelled") {
            title = "Booking Cancelled";
            description =
                oldFormatted !== "PENDING"
                    ? `${oldFormatted} → ${newFormatted}`
                    : newFormatted;
        } else if (newStatus === "refunded") {
            title = "Booking Refunded";
            description =
                oldFormatted !== "PENDING"
                    ? `${oldFormatted} → ${newFormatted}`
                    : newFormatted;
        } else {
            // Use change_note if available
            title = h.change_note || `Status Updated`;
            description = `${oldFormatted} → ${newFormatted}`;
        }

        // Add override info if present
        if (h.is_override && h.override_reason) {
            description += ` (Override: ${h.override_reason})`;
        }

        // Only add if title is not empty
        if (title) {
            const rawTime =
                h.changed_at || h.created_at || new Date().toISOString();

            timeline.push({
                title: title,
                description: description,
                time: formatDateTime(rawTime),
                raw_time: rawTime,
                by: userName,
                by_role: userRole,
                status: newStatus === "checked_out" ? "completed" : "pending",
                old_status: h.old_status
                    ? formatStatus(h.old_status)
                    : undefined,
                new_status: h.new_status
                    ? formatStatus(h.new_status)
                    : undefined,
                is_override: h.is_override || false,
                override_reason: h.override_reason || undefined,
            });
        }
    });

    // Sort by time (oldest first), using the raw ISO timestamp
    // (not the formatted display string, which drops seconds
    // and causes same-minute entries to sort unpredictably)
    timeline.sort(
        (a, b) =>
            new Date(a.raw_time ?? a.time).getTime() -
            new Date(b.raw_time ?? b.time).getTime(),
    );

    // Build staff attribution
    const staffAttribution: StaffAttribution[] = [];

    // 1. Created By / Handled By
    if (booking.created_by) {
        const name =
            `${booking.created_by.first_name || ""} ${booking.created_by.last_name || ""}`.trim() ||
            "System";
        staffAttribution.push({
            label:
                booking.booking_type === "walk_in"
                    ? "Handled By"
                    : "Created By",
            name: name,
            role: booking.created_by.role || undefined,
        });
    }

    // 2. Confirmed By - ONLY for online bookings
    if (booking.booking_type === "online") {
        const confirmedHistory = histories.find((h: any) => {
            return (
                h.new_status === "confirmed" ||
                (h.old_status === "pending" && h.new_status === "confirmed") ||
                h.change_note?.toLowerCase().includes("confirm")
            );
        });

        if (confirmedHistory) {
            let confirmedBy = "System";
            let confirmedRole = "";
            let isOverride = false;
            let overrideReason = "";

            const user =
                confirmedHistory.user ||
                confirmedHistory.changed_by_user ||
                confirmedHistory.performed_by;

            if (user) {
                confirmedBy =
                    `${user.first_name || ""} ${user.last_name || ""}`.trim() ||
                    "System";
                confirmedRole = user.role || "";
                isOverride = confirmedHistory.is_override || false;
                overrideReason = confirmedHistory.override_reason || "";
            }

            staffAttribution.push({
                label: "Confirmed By",
                name: confirmedBy,
                role: confirmedRole,
                is_override: isOverride,
                override_reason: overrideReason,
            });
        } else if (booking.booking_status === "confirmed") {
            const lastHistory =
                histories.length > 0 ? histories[histories.length - 1] : null;
            if (lastHistory && lastHistory.user) {
                const user = lastHistory.user;
                const name =
                    `${user.first_name || ""} ${user.last_name || ""}`.trim() ||
                    "System";
                staffAttribution.push({
                    label: "Confirmed By",
                    name: name,
                    role: user.role || undefined,
                });
            } else if (booking.updated_by) {
                const name =
                    `${booking.updated_by.first_name || ""} ${booking.updated_by.last_name || ""}`.trim() ||
                    "System";
                staffAttribution.push({
                    label: "Confirmed By",
                    name: name,
                    role: booking.updated_by.role || undefined,
                });
            }
        }
    }

    // 3. Checked-in By
    const checkedInHistory = histories.find(
        (h: any) => h.new_status === "checked_in",
    );
    if (checkedInHistory) {
        let checkedInBy = "System";
        let checkedInRole = "";
        let isOverride = false;
        let overrideReason = "";

        const user = checkedInHistory.user || checkedInHistory.changed_by_user;
        if (user) {
            checkedInBy =
                `${user.first_name || ""} ${user.last_name || ""}`.trim() ||
                "System";
            checkedInRole = user.role || "";
            isOverride = checkedInHistory.is_override || false;
            overrideReason = checkedInHistory.override_reason || "";
        }

        staffAttribution.push({
            label: "Checked-in By",
            name: checkedInBy,
            role: checkedInRole,
            is_override: isOverride,
            override_reason: overrideReason,
        });
    }

    // 4. Checked-out By
    const checkedOutHistory = histories.find(
        (h: any) => h.new_status === "checked_out",
    );
    if (checkedOutHistory) {
        let checkedOutBy = "System";
        let checkedOutRole = "";
        let isOverride = false;
        let overrideReason = "";

        const user =
            checkedOutHistory.user || checkedOutHistory.changed_by_user;
        if (user) {
            checkedOutBy =
                `${user.first_name || ""} ${user.last_name || ""}`.trim() ||
                "System";
            checkedOutRole = user.role || "";
            isOverride = checkedOutHistory.is_override || false;
            overrideReason = checkedOutHistory.override_reason || "";
        }

        staffAttribution.push({
            label: "Checked-out By",
            name: checkedOutBy,
            role: checkedOutRole,
            is_override: isOverride,
            override_reason: overrideReason,
        });
    }

    // 5. Override By - find any override entries
    const overrideHistory = histories.find((h: any) => h.is_override === true);
    if (overrideHistory) {
        let overrideBy = "System";
        let overrideRole = "";

        const user = overrideHistory.user || overrideHistory.changed_by_user;
        if (user) {
            overrideBy =
                `${user.first_name || ""} ${user.last_name || ""}`.trim() ||
                "System";
            overrideRole = user.role || "";
        }

        staffAttribution.push({
            label: "Override By",
            name: overrideBy,
            role: overrideRole,
            is_override: true,
            override_reason: overrideHistory.override_reason || undefined,
        });
    }

    // Prefer the latest PAID payment when there are several
    const paidPayment = (booking.payments || []).find(
        (p: any) => p.payment_status === "paid",
    );
    const refundedPayment = (booking.payments || []).find(
        (p: any) => p.payment_status === "refunded",
    );
    const firstPayment = paidPayment || booking.payments?.[0];

    // All paid payments (split: Cash + QR Ph, etc.)
    const paidPayments = (booking.payments || [])
        .filter((p: any) => ["paid", "pending"].includes(p.payment_status))
        .map((p: any) => ({
            id: p.id,
            method: (p.payment_method || "cash").toUpperCase(),
            amount: Number(p.amount ?? 0),
            reference: p.gcash_reference || p.bank_reference || undefined,
            receipt_number: p.receipt_number || undefined,
            paid_on: p.payment_date
                ? formatDateTime(p.payment_date)
                : undefined,
            received_by: p.receiver
                ? `${p.receiver.first_name || ""} ${p.receiver.last_name || ""}`.trim()
                : undefined,
        }));
    const isSplit = paidPayments.length > 1;
    // e.g. "CASH + QRPH"
    const splitMethodLabel = Array.from(
        new Set(paidPayments.map((p: any) => p.method)),
    ).join(" + ");

    // Payment received by / refunded by
    let paymentReceivedBy: { name: string; role?: string } | undefined;
    let refundedBy: { name: string; role?: string } | undefined;

    if (refundedPayment && refundedPayment.receiver) {
        refundedBy = {
            name:
                `${refundedPayment.receiver.first_name || ""} ${refundedPayment.receiver.last_name || ""}`.trim() ||
                "System",
            role: refundedPayment.receiver.role || undefined,
        };
    } else if (firstPayment && firstPayment.receiver) {
        paymentReceivedBy = {
            name:
                `${firstPayment.receiver.first_name || ""} ${firstPayment.receiver.last_name || ""}`.trim() ||
                "System",
            role: firstPayment.receiver.role || undefined,
        };
    }

    const roomCharges = bookedRooms.reduce(
        (sum: number, br: any) => sum + Number(br.subtotal ?? 0),
        0,
    );
    const addOnTotal = bookedRooms.reduce((sum: number, br: any) => {
        const rowAddOns = (br.booking_add_ons || []).reduce(
            (s: number, addon: any) => s + Number(addon.subtotal ?? 0),
            0,
        );
        return sum + rowAddOns;
    }, 0);
    const totalAmount =
        Number(booking.total_price || roomCharges || 0) + addOnTotal;

    // Calculate total refund amount from refunded rooms
    const totalRefundAmount = bookedRooms.reduce(
        (sum: number, br: any) =>
            sum + (br.status === "refunded" ? Number(br.subtotal ?? 0) : 0),
        0,
    );

    // ✅ Aggregate fee totals
    const totalEarlyCheckinFee = bookedRooms.reduce(
        (sum: number, br: any) => sum + Number(br.early_checkin_fee ?? 0),
        0,
    );
    const totalLateCheckoutFee = bookedRooms.reduce(
        (sum: number, br: any) => sum + Number(br.late_checkout_fee ?? 0),
        0,
    );
    // Extension fee is typically ₱100/hour — adjust if backend gives actual amount
    const totalExtensionFee = bookedRooms
        .filter((br: any) => br.is_extended)
        .reduce((sum: number, br: any) => sum + 100, 0);

    const extendedRoomsCount = bookedRooms.filter(
        (br: any) => br.is_extended,
    ).length;
    const overdueRoomsCount = bookedRooms.filter(
        (br: any) => br.checkout_status === "overdue",
    ).length;

    // ✅ Shift info from first paid payment
    const shift = firstPayment?.shift;

    // Derive the badge status from room-level statuses
    const derivedStatus = deriveBookingStatus(
        bookedRooms,
        booking.booking_status || "pending",
    );

    // Get guest details based on booking type
    const guestEmail = getGuestEmail(booking);
    const guestAddress = getGuestAddress(booking);
    const guestId = getGuestId(booking);

    // Build add-ons from booked rooms (flat list for top-level display)
    const addOns = bookedRooms.flatMap((br: any) =>
        (br.booking_add_ons || []).map((addon: any) => ({
            id: addon.id,
            name: addon.add_on?.add_on_name || "Unknown",
            price: Number(addon.add_on?.price || 0),
            quantity: addon.quantity || 1,
            subtotal: Number(addon.subtotal || 0),
        })),
    );

    // Check if any room is extended
    const isExtended = bookedRooms.some((br: any) => br.is_extended === true);

    // Calculate overdue time if checked in
    let overdueDays = 0;
    let overdueSince: string | null = null;

    const checkedInRoom = bookedRooms.find(
        (br: any) => br.status === "checked_in",
    );

    // Use expected checkout time.
    // Prefer overdue_started_at if already marked overdue.
    const overdueStart =
        checkedInRoom?.overdue_started_at ??
        checkedInRoom?.expected_checkout_at;

    if (overdueStart) {
        const checkoutDate = new Date(overdueStart);

        const now = new Date();

        const diff = now.getTime() - checkoutDate.getTime();

        if (diff > 0) {
            overdueSince = checkoutDate.toISOString();

            overdueDays = Math.floor(diff / (1000 * 60 * 60 * 24));
        }
    }

    return {
        id: String(booking.id),
        reference: booking.booking_reference || `BR-${booking.id}`,
        booked_on: formatDateTime(booking.created_at || booking.check_in_date),
        status: derivedStatus.replace(/_/g, " ").toUpperCase(),
        guest_name: getGuestName(booking),
        guest_phone: getGuestPhone(booking),
        guest_email: guestEmail,
        guest_address: guestAddress,
        guest_id: guestId,
        guest_avatar_url: getGuestAvatar(booking),
        booking_type: booking.booking_type,
        stay_type:
            booking.stay_type === "short_stay" ? "Short Stay" : "Overnight",
        check_in_date: formatDate(booking.check_in_date),
        check_in_time: firstRoom?.room?.room_type?.standard_checkin_time
            ? `Expected: ${formatStandardTime(firstRoom.room.room_type.standard_checkin_time)}`
            : "-",
        check_out_date: formatDate(booking.check_out_date),
        check_out_time: firstRoom?.expected_checkout_at
            ? `Expected: ${formatTime(firstRoom.expected_checkout_at)}`
            : firstRoom?.room?.room_type?.overnight_checkout_time
              ? `Expected: ${formatStandardTime(firstRoom.room.room_type.overnight_checkout_time)}`
              : "-",
        total_rooms: bookedRooms.length || 1,
        adults: booking.user ? 2 : 1,
        children: 0,
        total_amount: totalAmount,
        rooms,
        payment_method: isSplit
            ? splitMethodLabel
            : firstPayment?.payment_method?.toUpperCase() || "CASH",
        payments: paidPayments,
        payment_status: (refundedPayment
            ? "REFUNDED"
            : firstPayment?.payment_status || "pending"
        ).toUpperCase(),
        amount_paid: refundedPayment
            ? refundedPayment.amount
            : paidPayments.reduce((s: number, p: any) => s + p.amount, 0) ||
              totalAmount,
        paid_on:
            refundedPayment?.payment_date || firstPayment?.payment_date
                ? formatDateTime(
                      refundedPayment?.payment_date ||
                          firstPayment?.payment_date,
                  )
                : undefined,
        // When refunded, show the PayMongo refund reference (stored on the
        // refunded payment row) instead of the original payment's reference.
        payment_reference:
            refundedPayment?.gcash_reference ||
            refundedPayment?.bank_reference ||
            firstPayment?.gcash_reference ||
            firstPayment?.bank_reference ||
            undefined,
        receipt_number:
            (refundedPayment ?? firstPayment)?.receipt_number || undefined,
        notes:
            booking.notes || "No special requests or notes for this booking.",
        timeline,
        staff_attribution: staffAttribution,
        payment_received_by: paymentReceivedBy,
        refunded_by: refundedBy,
        is_extended: isExtended,
        overdue_days: overdueDays,
        overdue_since: overdueSince,
        room_charges: roomCharges,
        add_on_total: addOnTotal,
        add_ons: addOns,
        total_refund_amount: totalRefundAmount,

        // ✅ NEW AGGREGATES
        total_early_checkin_fee: totalEarlyCheckinFee,
        total_late_checkout_fee: totalLateCheckoutFee,
        total_extension_fee: totalExtensionFee,
        extended_rooms_count: extendedRoomsCount,
        overdue_rooms_count: overdueRoomsCount,
        shift_name: shift?.name || shift?.shift_name || undefined,
        shift_start: shift?.start_time || undefined,
        shift_end: shift?.end_time || undefined,
    };
};

export default function BookingDetailsPageWrapper() {
    const { id } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const navigationType = useNavigationType();
    const queryClient = useQueryClient();
    const { processing, run: runBusy } = useProcessing();

    const fromTab = (location.state as any)?.fromTab || "active";
    const [userRole, setUserRole] = React.useState<string>("staff");
    const [currentTime, setCurrentTime] = React.useState(Date.now());

    const [checkoutModalVisible, setCheckoutModalVisible] =
        React.useState(false);
    const [checkoutRoomId, setCheckoutRoomId] = React.useState<
        number | undefined
    >(undefined);
    const [roomKeyReturned, setRoomKeyReturned] = React.useState(true);
    const [checkingOut, setCheckingOut] = React.useState(false);
    const [feePayment, setFeePayment] =
        React.useState<FeePaymentRequest | null>(null);
    const [addOnsModalVisible, setAddOnsModalVisible] = React.useState(false);
    const [addRoomModalVisible, setAddRoomModalVisible] = React.useState(false);
    const [addOnsRoomId, setAddOnsRoomId] = React.useState<number | undefined>(
        undefined,
    );

    React.useEffect(() => {
        const interval = window.setInterval(() => {
            setCurrentTime(Date.now());
        }, 1000);

        return () => window.clearInterval(interval);
    }, []);

    // Start NProgress when component mounts
    React.useEffect(() => {
        nProgress.start();
        return () => {
            nProgress.done();
        };
    }, []);

    // Get user role on mount (needed for admin override flow)
    React.useEffect(() => {
        const getUserRole = async () => {
            try {
                const response = await api.get("/user");
                setUserRole(response.data.role);
            } catch (error) {
                console.error("Failed to get user role:", error);
            }
        };
        getUserRole();
    }, []);

    const {
        data: booking,
        isLoading,
        isError,
    } = useQuery({
        queryKey: ["booking-details", id],
        queryFn: async () => {
            const { data } = await api.get(`/bookings/${id}`);
            return data;
        },
        enabled: !!id,
    });

    // Handle loading state - keep NProgress running
    React.useEffect(() => {
        if (!isLoading) {
            nProgress.done();
        }
    }, [isLoading]);

    /**
     * Resolves the target booked_room id for an action.
     * Supports compound keys like "checkin_room:123" (room-level menu)
     * and falls back to the booking's first/only room for booking-level actions.
     */
    const resolveBookedRoomId = (
        roomIdFromKey: string | undefined,
    ): number | undefined => {
        if (roomIdFromKey) return Number(roomIdFromKey);
        return booking?.booked_rooms?.[0]?.id;
    };

    const findRoom = (bookedRoomId?: number) =>
        booking?.booked_rooms?.find((br: any) => br.id === bookedRoomId);

    // Same rules as CheckInModal and the backend (short stays never pay an early fee)
    const getEarlyCheckinFee = (br: any): number => {
        if (!br || br.stay_type === "short_stay") return 0;

        const rt = br.room?.room_type;
        const fee = Number(rt?.early_checkin_fee ?? 0);
        if (fee <= 0) return 0;

        const now = dayjs();
        const scheduled = dayjs(br.check_in_date).startOf("day");

        // Checking in on a date before the booked date
        if (now.startOf("day").isBefore(scheduled, "day")) return fee;

        // Same date, but before the standard check-in time
        const [hh = 14, mm = 0] = String(rt?.standard_checkin_time ?? "14:00")
            .split(":")
            .map(Number);

        return now.isBefore(scheduled.hour(hh).minute(mm)) ? fee : 0;
    };

    // Buong oras lang na lampas sa expected checkout ang binibilang
    const getLateHours = (br: any): number => {
        if (!br?.expected_checkout_at) return 0;

        const minutesLate = dayjs().diff(
            dayjs(br.expected_checkout_at),
            "minute",
        );
        if (minutesLate < LATE_CHECKOUT_GRACE_MINUTES) return 0;

        return Math.max(1, Math.floor(minutesLate / 60));
    };

    // Per hour: rate × bilang ng oras
    const getLateCheckoutFee = (br: any): number => {
        const hours = getLateHours(br);
        if (hours <= 0) return 0;

        const rate = Number(br.room?.room_type?.late_checkout_fee ?? 0);
        return rate * hours;
    };

    // The extend button adds 1 hour, so the fee is the per-hour rate
    const getExtensionFee = (br: any): number =>
        Number(br?.room?.room_type?.extension_fee ?? 100);

    const closeFeePayment = () => {
        setFeePayment(null);
        setCheckoutRoomId(undefined);
        setRoomKeyReturned(true);
    };

    // Records the fee payment first, then runs the action.
    // If the action fails after the payment was saved, retrying will NOT
    // record the payment a second time.
    const openFeePayment = (opts: {
        feeType: FeeType;
        amount: number;
        bookedRoomId?: number;
        note?: string;
        okText: string;
        roomNumber?: string;
        addOnId?: number;
        addOnQty?: number;
        action: (reason?: string) => Promise<void>;
    }) => {
        let paid = false;
        const { action, bookedRoomId, roomNumber, ...rest } = opts;

        setFeePayment({
            ...rest,
            bookingId: Number(id),
            guestName: getGuestName(booking),
            roomNumber: roomNumber ?? findRoom(bookedRoomId)?.room?.room_number,
            showReason: userRole === "admin",
            onSubmit: async (p) => {
                if (!paid) {
                    try {
                        await recordFeePayment(Number(id), opts.amount, p);
                        paid = true;
                    } catch (err: any) {
                        message.error(
                            err?.response?.data?.message || "Payment failed",
                        );
                        return; // modal stays open
                    }
                }

                try {
                    await action(p.reason);
                    closeFeePayment(); // only closes on success
                } catch (err: any) {
                    message.error(
                        `${err?.response?.data?.message || "Action failed."} Payment was recorded. Confirm again to retry. You won't be charged twice.`,
                    );
                }
            },
        });
    };

    const openCheckoutModal = (bookedRoomId?: number) => {
        setCheckoutRoomId(bookedRoomId);
        setRoomKeyReturned(true);
        setCheckoutModalVisible(true);
    };

    const openAddOnsModal = (bookedRoomId?: number) => {
        setAddOnsRoomId(bookedRoomId);
        setAddOnsModalVisible(true);
    };

    // Always read the latest add-ons from the refetched booking,
    // so the modal updates live after every add/update/remove.
    const addOnsRoom = findRoom(addOnsRoomId);

    // Collects payment for an add-on, then runs the API call
    const handleAddOnCharge = (req: {
        amount: number;
        note: string;
        addOnId?: number;
        quantity?: number;
        run: () => Promise<void>;
    }) => {
        openFeePayment({
            feeType: "addon",
            amount: req.amount,
            bookedRoomId: addOnsRoomId,
            note: req.note,
            okText: "Confirm Payment & Add",
            addOnId: req.addOnId,
            addOnQty: req.quantity,
            action: req.run,
        });
    };

    // Collects payment for a newly added room, then creates it
    const handleAddRoomCharge = (req: {
        amount: number;
        note: string;
        roomNumber?: string;
        run: () => Promise<void>;
    }) => {
        openFeePayment({
            feeType: "room",
            amount: req.amount,
            note: req.note,
            roomNumber: req.roomNumber,
            okText: "Confirm Payment & Add Room",
            action: req.run,
        });
    };

    // Reusable function for actions with admin override
    const handleActionWithOverride = (
        action: (reason?: string) => Promise<void>,
        actionName: string,
        bookingId?: number,
        requiresReason: boolean = true,
    ) => {
        if (userRole === "staff") {
            runBusy(() => action());
            return;
        }

        let reason = "";

        const modalContent = (
            <div>
                <Text style={{ fontSize: "11px" }}>
                    You are about to perform an override action:{" "}
                    <strong>{actionName}</strong>
                </Text>
                {requiresReason && (
                    <div style={{ marginTop: 14 }}>
                        <Text style={{ fontSize: "11px" }}>
                            Reason for override (optional):
                        </Text>
                        <Input.TextArea
                            rows={3}
                            placeholder="Enter reason for this override action..."
                            onChange={(e) => (reason = e.target.value)}
                            style={{ marginTop: 6, fontSize: "11px" }}
                        />
                    </div>
                )}
            </div>
        );

        Modal.confirm({
            title: `Admin Override: ${actionName}`,
            content: modalContent,
            okText: "Proceed",
            cancelText: "Cancel",
            okButtonProps: { danger: true },
            centered: true,
            width: 480,
            onOk: async () => {
                if (reason) {
                    console.log(
                        `[ADMIN OVERRIDE] ${actionName} on booking #${bookingId}: ${reason}`,
                    );
                    try {
                        await api
                            .post(`/bookings/${bookingId}/log-override`, {
                                action: actionName,
                                reason: reason,
                                timestamp: new Date().toISOString(),
                                user_role: userRole,
                            })
                            .catch(() => {});
                    } catch (error) {
                        console.error("Failed to log override:", error);
                    }
                }

                await runBusy(() => action(reason));
                // success message is already shown inside performAction
            },
        });
    };

    /** Actually performs the API call for a given (base) action. */
    const performAction = async (
        baseAction: string,
        bookedRoomId: number | undefined,
        reason?: string,
        extra?: { amount?: number; manualRefundConfirmed?: boolean },
    ) => {
        switch (baseAction) {
            case "confirm":
                await api.put(`/booked-rooms/${bookedRoomId}`, {
                    status: "confirmed",
                    override_reason: reason,
                });
                message.success("Booking confirmed");
                break;

            case "checkin":
            case "checkin_room":
                await api.put(`/booked-rooms/${bookedRoomId}`, {
                    status: "checked_in",
                    override_reason: reason,
                });
                message.success("Check In successful");
                break;

            case "checkout":
            case "checkout_room": {
                if (!bookedRoomId) {
                    throw new Error("Booked room ID is required for checkout.");
                }

                await api.put(`/booked-rooms/${bookedRoomId}`, {
                    status: "checked_out",
                    key_returned: roomKeyReturned,
                    override_reason: reason,
                });

                message.success("Check Out successful");
                break;
            }

            case "cancel":
                await api.put(`/booked-rooms/${bookedRoomId}`, {
                    status: "cancelled",
                    override_reason: reason,
                });
                message.success("Booking cancelled");
                break;

            case "extend":
                await api.post(`/bookings/${id}/extend/${bookedRoomId}`, {
                    hours: 1,
                    override_reason: reason,
                    ...(extra?.amount !== undefined
                        ? { amount: extra.amount }
                        : {}),
                });
                message.success("Stay extended successfully");
                break;

            case "refund":
                await api.post("/booking-payments/refund", {
                    booking_id: id,
                    booked_room_id: bookedRoomId,
                    manual_refund_confirmed:
                        extra?.manualRefundConfirmed ?? false,
                });
                message.success("Room refunded successfully");
                break;

            case "trash":
            case "remove_room":
                await api.delete(`/bookings/${id}`, {
                    data: {
                        booked_room_id: bookedRoomId,
                        override_reason: reason,
                    },
                });
                message.success("Booking moved to trash");
                navigate(-1);
                return; // don't invalidate below, we're navigating away

            case "restore":
                await api.post(`/booked-rooms/${bookedRoomId}/restore`);
                message.success("Booking restored successfully");
                break;

            case "force_delete":
                await api.delete(`/booked-rooms/${bookedRoomId}/force-delete`);
                message.success("Booking permanently deleted");
                navigate(-1);
                return;

            case "edit":
            case "edit_room":
                message.info("Edit booking feature coming soon");
                return;

            default:
                return;
        }

        queryClient.invalidateQueries({ queryKey: ["booking-details", id] });
        queryClient.invalidateQueries({ queryKey: ["booked-rooms"] });
    };

    // Returns true (and shows a warning) if another guest is still checked in to this room
    const blockIfRoomOccupied = async (
        bookedRoomId: number | undefined,
    ): Promise<boolean> => {
        const target = booking?.booked_rooms?.find(
            (br: any) => br.id === bookedRoomId,
        );
        if (!target) return false;

        const hide = message.loading("Checking room availability...", 0);

        try {
            // All currently checked-in rooms (not limited to one page)
            const { data } = await api.get(
                "/booked-rooms?status=checked_in&per_page=100",
            );

            const occupant = (data?.data ?? []).find(
                (br: any) =>
                    br.room?.id === target.room?.id && br.id !== target.id,
            );

            hide();

            if (!occupant) return false;

            const occupantName = occupant.booking
                ? getGuestName(occupant.booking)
                : "Guest";

            Modal.warning({
                title: "Room is still occupied",
                centered: true,
                okText: "Got it",
                content: (
                    <div style={{ fontSize: 12 }}>
                        <p style={{ marginBottom: 10 }}>
                            Room{" "}
                            <strong>{target.room?.room_number ?? "-"}</strong>{" "}
                            still has a guest checked in. Please check out the
                            current guest first before checking in{" "}
                            <strong>{getGuestName(booking)}</strong>.
                        </p>
                        <div
                            style={{
                                background: "#fffbeb",
                                border: "1px solid #fde68a",
                                borderRadius: 8,
                                padding: "10px 12px",
                                color: "#92400e",
                            }}
                        >
                            <div>
                                <strong>Current guest:</strong> {occupantName}
                            </div>
                            <div>
                                <strong>Booking:</strong>{" "}
                                {occupant.booking?.booking_reference ?? "-"}
                            </div>
                            {occupant.expected_checkout_at && (
                                <div>
                                    <strong>Expected checkout:</strong>{" "}
                                    {formatDate(occupant.expected_checkout_at)}{" "}
                                    {formatTime(occupant.expected_checkout_at)}
                                </div>
                            )}
                        </div>
                    </div>
                ),
            });

            return true;
        } catch (error) {
            // If the check fails, continue. The backend also blocks a double check-in.
            hide();
            console.error("Occupancy check failed:", error);
            return false;
        }
    };

    const handleAction = async (action: string) => {
        if (!id || !booking) return;

        if (action === "add_room") {
            setAddRoomModalVisible(true);
            return;
        }

        // Supports compound keys like "checkin_room:123" (room-level menu)
        const parts = action.split(":");
        const baseAction: string = parts[0] ?? action;
        const roomIdStr: string | undefined = parts[1];
        const bookedRoomId = resolveBookedRoomId(roomIdStr);

        // Open checkout confirmation modal first.
        // Actual checkout will happen only after confirmation.
        if (baseAction === "checkout" || baseAction === "checkout_room") {
            openCheckoutModal(bookedRoomId);
            return;
        }

        // Manage add-ons (checked-in rooms only)
        if (baseAction === "addons") {
            openAddOnsModal(bookedRoomId);
            return;
        }

        // Block check-in while another guest is still in the room
        if (baseAction === "checkin" || baseAction === "checkin_room") {
            const occupied = await blockIfRoomOccupied(bookedRoomId);
            if (occupied) return;

            const earlyFee = getEarlyCheckinFee(findRoom(bookedRoomId));

            if (earlyFee > 0) {
                openFeePayment({
                    feeType: "early_checkin",
                    amount: earlyFee,
                    bookedRoomId,
                    okText: "Confirm Payment & Check In",
                    action: (reason) =>
                        performAction(baseAction, bookedRoomId, reason),
                });
                return;
            }
        }

        // Actions that always need explicit confirmation regardless of role
        const dangerousActions = [
            "cancel",
            "trash",
            "remove_room",
            "refund",
            "force_delete",
        ];

        const actionLabels: Record<string, string> = {
            confirm: "Confirm Booking",
            checkin: "Check In",
            checkin_room: "Check In",
            checkout: "Check Out",
            checkout_room: "Check Out",
            cancel: "Cancel Booking",
            extend: "Extend Stay",
            refund: "Refund Payment",
            trash: "Move to Trash",
            remove_room: "Move to Trash",
            restore: "Restore Booking",
            force_delete: "Delete Forever",
        };

        try {
            if (baseAction === "edit" || baseAction === "edit_room") {
                message.info("Edit booking feature coming soon");
                return;
            }

            if (baseAction === "refund") {
                const doRefund = (manualRefundConfirmed = false) => {
                    runBusy(() =>
                        performAction("refund", bookedRoomId, undefined, {
                            manualRefundConfirmed,
                        }),
                    ).catch((err: any) => {
                        if (
                            err?.response?.data
                                ?.requires_manual_refund_confirmation
                        ) {
                            Modal.confirm({
                                title: "Manual Refund Confirmation Required",
                                icon: (
                                    <WarningOutlined
                                        style={{ color: "#faad14" }}
                                    />
                                ),
                                width: 480,
                                centered: true,
                                content: (
                                    <div style={{ fontSize: 12 }}>
                                        <p style={{ marginBottom: 10 }}>
                                            QR Ph payments cannot be refunded
                                            automatically through the system.
                                            Please complete the following steps
                                            before proceeding:
                                        </p>
                                        <ol
                                            style={{
                                                paddingLeft: 18,
                                                marginBottom: 10,
                                            }}
                                        >
                                            <li>
                                                Process the refund manually to
                                                the guest (e.g., bank transfer
                                                or cash).
                                            </li>
                                            <li>
                                                Confirm below only after the
                                                refund has been completed.
                                            </li>
                                        </ol>
                                        <Text type="danger" strong>
                                            This action will mark the payment as
                                            refunded in the system. Please
                                            ensure the guest has already
                                            received the refund before
                                            proceeding.
                                        </Text>
                                    </div>
                                ),
                                okText: "Confirm Manual Refund",
                                okButtonProps: { danger: true },
                                cancelText: "Cancel",
                                onOk: () => doRefund(true),
                            });
                            return;
                        }

                        message.error(
                            err?.response?.data?.message || "Refund failed.",
                        );
                    });
                };

                Modal.confirm({
                    title: "Refund Room",
                    content:
                        "Are you sure you want to refund this room? This action cannot be undone.",
                    okText: "Refund",
                    okButtonProps: { danger: true },
                    cancelText: "Cancel",
                    centered: true,
                    onOk: () => doRefund(),
                });
                return;
            }

            if (baseAction === "trash" || baseAction === "remove_room") {
                if (userRole === "staff") {
                    Modal.warning({
                        title: "Access Restricted",
                        content:
                            "Only administrators can move bookings to trash.",
                        okText: "OK",
                        centered: true,
                    });
                    return;
                }
                // Use the new override flow
                const actionFn = async (reason?: string) => {
                    await performAction(baseAction, bookedRoomId, reason);
                };
                handleActionWithOverride(
                    actionFn,
                    actionLabels[baseAction] || "Move to Trash",
                    Number(id),
                    true,
                );
                return;
            }

            if (baseAction === "force_delete") {
                if (userRole === "staff") {
                    Modal.warning({
                        title: "Access Restricted",
                        content:
                            "Only administrators can permanently delete bookings.",
                        okText: "OK",
                        centered: true,
                    });
                    return;
                }
                Modal.confirm({
                    title: "Permanent Deletion",
                    content: (
                        <div>
                            <Text type="danger" style={{ fontSize: "11px" }}>
                                ⚠️ This action cannot be undone!
                            </Text>
                            <br />
                            <Text style={{ fontSize: "11px" }}>
                                Are you sure you want to permanently delete this
                                booking?
                            </Text>
                        </div>
                    ),
                    okText: "Delete Forever",
                    cancelText: "Cancel",
                    okButtonProps: { danger: true },
                    onOk: () =>
                        runBusy(() =>
                            performAction("force_delete", bookedRoomId),
                        ),
                });
                return;
            }

            if (baseAction === "restore") {
                if (userRole === "staff") {
                    Modal.warning({
                        title: "Access Restricted",
                        content: "Only administrators can restore bookings.",
                        okText: "OK",
                        centered: true,
                    });
                    return;
                }
                // Use the new override flow for restore too
                const actionFn = async (reason?: string) => {
                    await performAction("restore", bookedRoomId, reason);
                };
                handleActionWithOverride(
                    actionFn,
                    "Restore Booking",
                    Number(id),
                    false,
                );
                return;
            }

            if (baseAction === "extend") {
                const extFee = getExtensionFee(findRoom(bookedRoomId));

                if (extFee > 0) {
                    openFeePayment({
                        feeType: "extension",
                        amount: extFee,
                        bookedRoomId,
                        note: "1 hour",
                        okText: "Confirm Payment & Extend",
                        action: (reason) =>
                            performAction("extend", bookedRoomId, reason, {
                                amount: extFee,
                            }),
                    });
                    return;
                }

                // No extension fee configured → plain extend
                handleActionWithOverride(
                    async (reason) => {
                        await performAction("extend", bookedRoomId, reason, {
                            amount: 0,
                        });
                    },
                    "Extend Stay",
                    Number(id),
                    false,
                );
                return;
            }

            // Default: confirm / checkin / checkout / cancel go through
            // the standard admin-override flow.
            const label = actionLabels[baseAction] || baseAction;
            const requiresReason = dangerousActions.includes(baseAction);

            const actionFn = async (reason?: string) => {
                await performAction(baseAction, bookedRoomId, reason);
            };
            handleActionWithOverride(
                actionFn,
                label,
                Number(id),
                requiresReason,
            );
        } catch (err: any) {
            console.error(err);
            message.error(err?.response?.data?.message || "Action failed");
        }
    };

    const confirmCheckout = async () => {
        if (!id || !booking) {
            message.error("Booking not found.");
            return;
        }

        if (!checkoutRoomId) {
            message.error("No room selected for checkout.");
            return;
        }

        if (!roomKeyReturned) {
            message.warning("Please confirm that the room key was returned.");
            return;
        }

        const lateFee = getLateCheckoutFee(findRoom(checkoutRoomId));

        if (lateFee > 0) {
            const roomId = checkoutRoomId;
            setCheckoutModalVisible(false);

            openFeePayment({
                feeType: "late_checkout",
                amount: lateFee,
                bookedRoomId: roomId,
                okText: "Confirm Payment & Check Out",
                action: (reason) => performAction("checkout", roomId, reason),
            });
            return;
        }

        setCheckingOut(true);
        try {
            await performAction("checkout", checkoutRoomId, undefined);

            setCheckoutModalVisible(false);
            setCheckoutRoomId(undefined);
            setRoomKeyReturned(true);

            await queryClient.invalidateQueries({
                queryKey: ["booking-details", id],
            });

            await queryClient.invalidateQueries({
                queryKey: ["booked-rooms"],
            });
        } catch (error: any) {
            console.error("Checkout failed:", error);
            console.error("Server response:", error?.response?.data);

            message.error(
                error?.response?.data?.message ||
                    "Check Out failed. Please try again.",
            );
        } finally {
            setCheckingOut(false);
        }
    };

    if (isLoading) {
        return <PageLoader />;
    }

    if (isError || !booking) {
        nProgress.done();
        return (
            <div style={{ padding: 40, textAlign: "center" }}>
                <p>Booking not found.</p>
            </div>
        );
    }

    const bookingData = mapBookingToBookingData(booking);
    console.log("PAYMENTS:", JSON.stringify(booking.payments, null, 2));
    nProgress.done();

    return (
        <div
            key={location.key}
            className={`page-transition ${navigationType === "POP" ? "slide-ltr" : "slide-rtl"}`}
        >
            <style>
                {`
            @keyframes slideInRTL {
                from { transform: translateX(24px); opacity: 0; }
                to   { transform: translateX(0);    opacity: 1; }
            }
            @keyframes slideInLTR {
                from { transform: translateX(-24px); opacity: 0; }
                to   { transform: translateX(0);     opacity: 1; }
            }
            .page-transition {
                animation-duration: 0.28s;
                animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
                animation-fill-mode: both;
            }
            .page-transition.slide-rtl { animation-name: slideInRTL; }
            .page-transition.slide-ltr { animation-name: slideInLTR; }

            #nprogress .bar {
                background: #10b981 !important;
                height: 3px !important;
            }
            #nprogress .peg {
                box-shadow: 0 0 10px #10b981, 0 0 5px #10b981 !important;
            }
            #nprogress .spinner-icon {
                border-top-color: #10b981 !important;
                border-left-color: #10b981 !important;
            }
        `}
            </style>
            <>
                <BookingDetails
                    booking={bookingData}
                    onAction={handleAction}
                    backHref={(location.state as any)?.from || "/bookings"}
                    fromTab={fromTab}
                    userRole={userRole}
                />

                <AddOnsModal
                    open={addOnsModalVisible}
                    target={
                        addOnsRoom
                            ? {
                                  bookingId: Number(id),
                                  bookedRoomId: addOnsRoom.id,
                                  roomNumber: addOnsRoom.room?.room_number,
                                  guestName: bookingData.guest_name,
                              }
                            : null
                    }
                    currentAddOns={(addOnsRoom?.booking_add_ons as any) ?? []}
                    onClose={() => {
                        setAddOnsModalVisible(false);
                        setAddOnsRoomId(undefined);
                    }}
                    onChanged={async () => {
                        await Promise.all([
                            queryClient.invalidateQueries({
                                queryKey: ["booking-details", id],
                            }),
                            queryClient.invalidateQueries({
                                queryKey: ["booked-rooms"],
                            }),
                        ]);
                    }}
                    onCharge={handleAddOnCharge}
                />

                <AddRoomModal
                    open={addRoomModalVisible}
                    target={{
                        bookingId: Number(id),
                        guestName: bookingData.guest_name,
                        bookingReference: bookingData.reference,
                        existingRoomIds: (booking.booked_rooms ?? []).map(
                            (br: any) => br.room_id ?? br.room?.id,
                        ),
                    }}
                    onClose={() => setAddRoomModalVisible(false)}
                    onCharge={handleAddRoomCharge}
                    onAdded={async () => {
                        await Promise.all([
                            queryClient.invalidateQueries({
                                queryKey: ["booking-details", id],
                            }),
                            queryClient.invalidateQueries({
                                queryKey: ["booked-rooms"],
                            }),
                        ]);
                    }}
                />

                <FeePaymentModal
                    request={feePayment}
                    onClose={closeFeePayment}
                />

                <ProcessingOverlay open={processing} />

                <Modal
                    title="Check Out Guest"
                    open={checkoutModalVisible}
                    closable={!checkingOut}
                    maskClosable={!checkingOut}
                    keyboard={!checkingOut}
                    onCancel={() => {
                        if (checkingOut) return;
                        setCheckoutModalVisible(false);
                        setCheckoutRoomId(undefined);
                    }}
                    centered
                    width={450}
                    footer={[
                        <Button
                            key="cancel"
                            onClick={() => {
                                setCheckoutModalVisible(false);
                                setCheckoutRoomId(undefined);
                            }}
                        >
                            Cancel
                        </Button>,

                        <Button
                            key="checkout"
                            type="primary"
                            style={{
                                background: "#10b981",
                                borderColor: "#10b981",
                            }}
                            loading={checkingOut}
                            disabled={!roomKeyReturned}
                            onClick={confirmCheckout}
                        >
                            {getLateCheckoutFee(findRoom(checkoutRoomId)) > 0
                                ? "Continue to Payment"
                                : "Confirm Check Out"}
                        </Button>,
                    ]}
                >
                    <div style={{ padding: "8px 0" }}>
                        <div style={{ marginBottom: 14 }}>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                                Guest
                            </Text>

                            <div style={{ fontWeight: 600, fontSize: 14 }}>
                                {bookingData.guest_name}
                            </div>
                        </div>

                        <div style={{ marginBottom: 18 }}>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                                Room
                            </Text>

                            <div style={{ fontWeight: 600, fontSize: 14 }}>
                                {bookingData.rooms
                                    .filter((room) =>
                                        checkoutRoomId
                                            ? room.id === checkoutRoomId
                                            : true,
                                    )
                                    .map((room) => room.room_number)
                                    .join(", ")}
                            </div>
                        </div>

                        {getLateCheckoutFee(findRoom(checkoutRoomId)) > 0 && (
                            <Alert
                                type="warning"
                                showIcon
                                style={{ marginBottom: 18, borderRadius: 8 }}
                                message="Overdue Checkout"
                                description={
                                    <>
                                        Late by{" "}
                                        <strong>
                                            {getLateHours(
                                                findRoom(checkoutRoomId),
                                            )}{" "}
                                            hr(s)
                                        </strong>{" "}
                                        × ₱
                                        {Number(
                                            findRoom(checkoutRoomId)?.room
                                                ?.room_type
                                                ?.late_checkout_fee ?? 0,
                                        ).toLocaleString()}
                                        /hr = a late checkout fee of{" "}
                                        <strong>
                                            ₱
                                            {getLateCheckoutFee(
                                                findRoom(checkoutRoomId),
                                            ).toLocaleString(undefined, {
                                                minimumFractionDigits: 2,
                                            })}
                                        </strong>
                                        . You'll be asked to collect payment
                                        next.
                                    </>
                                }
                            />
                        )}

                        <div style={{ marginBottom: 18 }}>
                            <Text
                                strong
                                style={{ display: "block", marginBottom: 8 }}
                            >
                                Room Key Returned?
                            </Text>

                            <div style={{ display: "flex", gap: 20 }}>
                                <label>
                                    <input
                                        type="radio"
                                        checked={roomKeyReturned === true}
                                        onChange={() =>
                                            setRoomKeyReturned(true)
                                        }
                                    />{" "}
                                    Yes
                                </label>

                                <label>
                                    <input
                                        type="radio"
                                        checked={roomKeyReturned === false}
                                        onChange={() =>
                                            setRoomKeyReturned(false)
                                        }
                                    />{" "}
                                    No
                                </label>
                            </div>
                        </div>

                        <div>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                                Check-out time
                            </Text>

                            <div style={{ fontWeight: 600, fontSize: 14 }}>
                                {new Date().toLocaleTimeString("en-PH", {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                })}
                            </div>
                        </div>
                    </div>
                </Modal>
            </>
        </div>
    );
}
