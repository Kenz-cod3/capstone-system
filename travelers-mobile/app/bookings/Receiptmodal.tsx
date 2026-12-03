import {
  View,
  Text,
  TouchableOpacity,
  StatusBar,
  ScrollView,
  Modal,
  Dimensions,
  ActivityIndicator,
  Alert,
} from "react-native";
import { BlurView } from "expo-blur";
import { useEffect, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system/legacy";

import api from "@/services/api";

export interface ReceiptModalProps {
  visible: boolean;
  onClose: () => void;
  bookingId: number | string | null;
}

type ReceiptData = {
  receipt_number?: string;
  amount: number | string;
  payment_date: string;
  payment_method: "cash" | "gcash" | "bank_transfer" | "bank" | "qrph" | string;
  gcash_reference?: string | null;
  bank_reference?: string | null;
  receiver?: { first_name: string; last_name: string } | null;
  booking?: {
    booking_reference?: string;
    damage_fee?: number | string | null;

    booked_rooms?: {
      subtotal: number | string;
      stay_type?: string;

      check_in_date?: string;
      check_out_date?: string;

      room?: {
        room_number?: string;

        room_type?: {
          type_name?: string;
        };
      };

      booking_add_ons?: {
        quantity?: number;
        subtotal?: number | string;

        add_on?: {
          add_on_name?: string;
        };
      }[];
    }[];
  };
};

export default function ReceiptModal({
  visible,
  onClose,
  bookingId,
}: ReceiptModalProps) {
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (visible && bookingId) {
      loadReceipt();
    }
    if (!visible) {
      // reset so the next open always fetches fresh
      setReceipt(null);
      setError(false);
    }
  }, [visible, bookingId]);

  const loadReceipt = async () => {
    if (!bookingId) return;
    setLoading(true);
    setError(false);
    try {
      const res = await api.get(`/bookings/${bookingId}/receipt`);

      console.log("========== RECEIPT ==========");
      console.log(JSON.stringify(res.data, null, 2));
      console.log("RECEIPT payment_method:", res.data?.payment_method);

      setReceipt(res.data);
    } catch (err) {
      console.log(err);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number | string) => {
    return `₱${Number(amount).toLocaleString("en-PH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleString("en-PH", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  const formatStayDate = (date?: string) => {
    if (!date) return "-";

    return new Date(date).toLocaleDateString("en-PH", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const paymentMethodLabel = (method?: string | null) => {
    switch (method) {
      case "gcash":
        return "GCash";
      case "bank_transfer":
      case "bank":
        return "Bank Transfer";
      case "qrph":
        return "QR Ph";
      case "cash":
        return "Cash";
      default:
        return "—";
    }
  };

  /* Which reference to display on the receipt (if any) */
  const getReferenceLabel = (method?: string | null) => {
    switch (method) {
      case "gcash":
        return "GCash Ref.";
      case "bank_transfer":
      case "bank":
        return "Bank Ref.";
      case "qrph":
        return "Reference No.";
      default:
        return null;
    }
  };

  const getReferenceValue = (data: ReceiptData) => {
    if (data.payment_method === "gcash") {
      return data.gcash_reference || null;
    }

    if (
      data.payment_method === "bank" ||
      data.payment_method === "bank_transfer" ||
      data.payment_method === "qrph"
    ) {
      return data.bank_reference || null;
    }

    return null;
  };

  const refLabel = receipt ? getReferenceLabel(receipt.payment_method) : null;
  const refValue = receipt ? getReferenceValue(receipt) : null;

  /* ---------------------------------------------------------- */
  /* PDF                                                         */
  /* ---------------------------------------------------------- */
  const esc = (v: any) =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

  const pdfRow = (label: string, value: string) =>
    `<tr><td class="l">${esc(label)}</td><td class="v">${esc(value)}</td></tr>`;

  const buildReceiptHtml = (r: ReceiptData) => {
    const rooms = r.booking?.booked_rooms ?? [];
    const damageFee = Number(r.booking?.damage_fee || 0);

    const roomsHtml = rooms
      .map((room) => {
        const addons = (room.booking_add_ons ?? [])
          .map((a) =>
            pdfRow(
              `${a.add_on?.add_on_name || "Add-on"} x${a.quantity ?? 1}`,
              formatCurrency(a.subtotal ?? 0),
            ),
          )
          .join("");

        return `
          <div class="room">
            <table>
              ${pdfRow("Room Number", room.room?.room_number || "-")}
              ${pdfRow("Room Type", room.room?.room_type?.type_name || "-")}
              ${pdfRow(
                "Stay Type",
                room.stay_type === "short_stay" ? "Short Time" : "Overnight",
              )}
              ${pdfRow("Check-in", formatStayDate(room.check_in_date))}
              ${pdfRow("Check-out", formatStayDate(room.check_out_date))}
              ${pdfRow("Room Charge", formatCurrency(room.subtotal))}
              ${addons}
            </table>
          </div>`;
      })
      .join("");

    return `
      <html>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <style>
            body { font-family: Georgia, serif; color: #141414; padding: 32px; }
            .eyebrow { color: #c9a96e; font-size: 11px; letter-spacing: 4px;
                       text-transform: uppercase; text-align: center; }
            h1 { color: #0d2e1f; font-size: 26px; text-align: center; margin: 6px 0 24px; }
            table { width: 100%; border-collapse: collapse; }
            td { padding: 5px 0; font-size: 13px; }
            td.l { color: #8a8a8a; }
            td.v { text-align: right; }
            .section { border-top: 1px dashed #b8c4bd; padding-top: 14px; margin-top: 14px; }
            .section-title { color: #8a8a8a; font-size: 11px; letter-spacing: 3px;
                             text-transform: uppercase; margin-bottom: 8px; }
            .room { padding-bottom: 10px; margin-bottom: 10px; border-bottom: 1px solid #e5e7e5; }
            .room:last-child { border-bottom: none; margin-bottom: 0; padding-bottom: 0; }
            .total { display: flex; justify-content: space-between; align-items: center; }
            .total .label { font-size: 14px; letter-spacing: 3px; text-transform: uppercase; }
            .total .amount { font-size: 26px; color: #1a4a35; }
            .thanks { text-align: center; color: #8a8a8a; font-size: 12px; margin-top: 32px; }
          </style>
        </head>
        <body>
          <div class="eyebrow">Official Receipt</div>
          <h1>Lynn Ennia Travelers Inn</h1>

          <table>
            ${pdfRow("Receipt No.", r.receipt_number || "-")}
            ${pdfRow("Booking Ref.", r.booking?.booking_reference || "-")}
            ${pdfRow("Date", formatDate(r.payment_date))}
            ${pdfRow("Payment Method", paymentMethodLabel(r.payment_method))}
            ${
              getReferenceLabel(r.payment_method) && getReferenceValue(r)
                ? pdfRow(
                    getReferenceLabel(r.payment_method)!,
                    getReferenceValue(r)!,
                  )
                : ""
            }
            ${
              r.receiver
                ? pdfRow(
                    "Received By",
                    `${r.receiver.first_name} ${r.receiver.last_name}`,
                  )
                : ""
            }
          </table>

          ${
            rooms.length > 0
              ? `<div class="section">
                   <div class="section-title">Room Charges</div>
                   ${roomsHtml}
                 </div>`
              : ""
          }

          ${
            damageFee > 0
              ? `<div class="section">
                   <div class="section-title">Other Charges</div>
                   <table>${pdfRow("Unpaid Damage Fee", formatCurrency(damageFee))}</table>
                 </div>`
              : ""
          }

          <div class="section total">
            <span class="label">Total Amount</span>
            <span class="amount">${esc(formatCurrency(r.amount))}</span>
          </div>

          <div class="thanks">Thank you for staying with us.</div>
        </body>
      </html>`;
  };

  const downloadPdf = async () => {
    if (!receipt || downloading) return;

    try {
      setDownloading(true);

      const { uri } = await Print.printToFileAsync({
        html: buildReceiptHtml(receipt),
      });

      // give the file a readable name (falls back to the original uri)
      let finalUri = uri;
      try {
        const name = `Receipt-${receipt.receipt_number || bookingId}.pdf`.replace(
          /[^\w.-]/g,
          "_",
        );
        const dest = `${FileSystem.cacheDirectory}${name}`;
        await FileSystem.deleteAsync(dest, { idempotent: true });
        await FileSystem.moveAsync({ from: uri, to: dest });
        finalUri = dest;
      } catch (e) {
        console.log("rename pdf error:", e);
      }

      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert("Unavailable", "Saving files is not supported on this device.");
        return;
      }

      await Sharing.shareAsync(finalUri, {
        mimeType: "application/pdf",
        dialogTitle: "Save receipt",
        UTI: "com.adobe.pdf",
      });
    } catch (e) {
      console.log("download pdf error:", e);
      Alert.alert("Error", "Failed to create the PDF. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <StatusBar
        barStyle="light-content"
        translucent
        backgroundColor="transparent"
      />

      <BlurView
        intensity={20}
        tint="dark"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          width: "100%",
          height: "100%",
        }}
      />

      <View className="flex-1 justify-end">
        <View
          className="bg-[#faf8f3] rounded-t-3xl overflow-hidden"
          style={{ maxHeight: Dimensions.get("window").height * 0.9 }}
        >
          {/* drag handle */}
          <View
            style={{
              width: 44,
              height: 5,
              borderRadius: 3,
              backgroundColor: "#e2e2e2",
              alignSelf: "center",
              marginTop: 12,
              marginBottom: 4,
            }}
          />

          {/* Header — plain, no gradient */}
          <View className="pt-4 pb-5 px-6 items-center">
            {/* Download PDF */}
            {!loading && !error && !!receipt && (
              <TouchableOpacity
                onPress={downloadPdf}
                disabled={downloading}
                activeOpacity={0.8}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={{
                  position: "absolute",
                  top: 6,
                  right: 16,
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: "rgba(26,74,53,0.08)",
                  alignItems: "center",
                  justifyContent: "center",
                  zIndex: 10,
                }}
              >
                {downloading ? (
                  <ActivityIndicator size="small" color="#1a4a35" />
                ) : (
                  <Ionicons name="download-outline" size={20} color="#1a4a35" />
                )}
              </TouchableOpacity>
            )}
            <Text className="text-[#c9a96e] text-[10px] tracking-[4px] uppercase mb-1 text-center">
              Official Receipt
            </Text>
            <Text
              className="text-[#0d2e1f] text-2xl text-center"
              style={{ fontFamily: "Georgia" }}
            >
              Lynn Ennia Travelers Inn
            </Text>
          </View>

          {loading ? (
            <View className="py-16 items-center justify-center">
              <ActivityIndicator size="large" color="#1a4a35" />
              <Text className="text-[#8a8a8a] mt-4">Loading receipt...</Text>
            </View>
          ) : error || !receipt ? (
            <View className="py-16 items-center justify-center px-6">
              <Ionicons name="alert-circle-outline" size={40} color="#c0392b" />
              <Text className="text-[#141414] text-base font-semibold mt-4">
                Receipt unavailable
              </Text>
              <Text className="text-[#8a8a8a] text-sm mt-1 text-center">
                We couldn't load this receipt. Please try again.
              </Text>
            </View>
          ) : (
            <ScrollView
              contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 20 }}
              showsVerticalScrollIndicator={false}
            >
              {/* Transaction details */}
              <View className="border-b border-dashed border-[#1a4a35]/20 pb-4 mb-4">
                <ReceiptRow
                  label="Receipt No."
                  value={receipt.receipt_number || "-"}
                  strong
                />
                <ReceiptRow
                  label="Booking Ref."
                  value={receipt.booking?.booking_reference || "-"}
                  strong
                />
                <ReceiptRow
                  label="Date"
                  value={formatDate(receipt.payment_date)}
                />
                <ReceiptRow
                  label="Payment Method"
                  value={paymentMethodLabel(receipt.payment_method)}
                />

                {refLabel && refValue && (
                  <ReceiptRow label={refLabel} value={refValue} />
                )}

                {receipt.receiver && (
                  <ReceiptRow
                    label="Received By"
                    value={`${receipt.receiver.first_name} ${receipt.receiver.last_name}`}
                  />
                )}
              </View>

              {/* Room charges */}
              {receipt.booking?.booked_rooms &&
                receipt.booking.booked_rooms.length > 0 && (
                  <View className="border-b border-dashed border-[#1a4a35]/20 pb-4 mb-4">
                    <Text className="text-[#8a8a8a] text-[11px] tracking-widest uppercase mb-2">
                      Room Charges
                    </Text>

                    {receipt.booking.booked_rooms.map((room, index) => (
                      <View
                        key={index}
                        className={
                          index < receipt.booking!.booked_rooms!.length - 1
                            ? "mb-4 pb-3 border-b border-[#1a4a35]/10"
                            : ""
                        }
                      >
                        <ReceiptRow
                          label="Room Number"
                          value={room.room?.room_number || "-"}
                        />

                        <ReceiptRow
                          label="Room Type"
                          value={room.room?.room_type?.type_name || "-"}
                        />

                        <ReceiptRow
                          label="Stay Type"
                          value={
                            room.stay_type === "short_stay"
                              ? "Short Time"
                              : "Overnight"
                          }
                        />

                        <ReceiptRow
                          label="Check-in"
                          value={formatStayDate(room.check_in_date)}
                        />

                        <ReceiptRow
                          label="Check-out"
                          value={formatStayDate(room.check_out_date)}
                        />

                        <ReceiptRow
                          label="Room Charge"
                          value={formatCurrency(room.subtotal)}
                        />

                        {/* Add-ons (inside the same room block) */}
                        {room.booking_add_ons &&
                          room.booking_add_ons.length > 0 && (
                            <View className="mt-2 pt-2 border-t border-[#1a4a35]/10">
                              <Text className="text-[#8a8a8a] text-[10px] tracking-widest uppercase mb-1">
                                Add-ons
                              </Text>
                              {room.booking_add_ons.map((addon, i) => (
                                <ReceiptRow
                                  key={i}
                                  label={`${addon.add_on?.add_on_name || "Add-on"} x${addon.quantity ?? 1}`}
                                  value={formatCurrency(addon.subtotal ?? 0)}
                                />
                              ))}
                            </View>
                          )}
                      </View>
                    ))}
                  </View>
                )}

              {/* Damage fee (charged together with this booking) */}
              {Number(receipt.booking?.damage_fee || 0) > 0 && (
                <View className="border-b border-dashed border-[#1a4a35]/20 pb-4 mb-4">
                  <Text className="text-[#8a8a8a] text-[11px] tracking-widest uppercase mb-2">
                    Other Charges
                  </Text>

                  <ReceiptRow
                    label="Unpaid Damage Fee"
                    value={formatCurrency(receipt.booking?.damage_fee ?? 0)}
                  />
                </View>
              )}

              {/* Total */}
              <View className="flex-row justify-between items-center mb-2">
                <Text
                  className="text-[#141414] text-sm tracking-widest uppercase"
                  style={{ fontFamily: "Georgia" }}
                >
                  Total Amount
                </Text>
                <Text
                  className="text-[#1a4a35] text-2xl"
                  style={{ fontFamily: "Georgia" }}
                >
                  {formatCurrency(receipt.amount)}
                </Text>
              </View>

              <Text className="text-[#8a8a8a] text-xs text-center mt-6 mb-4">
                Thank you for staying with us.
              </Text>
            </ScrollView>
          )}

          {/* Close button — still uses the gradient since it's the primary action */}
          <View className="px-6 pb-8 pt-4 bg-[#faf8f3] border-t border-[#1a4a35]/08">
            <TouchableOpacity
              onPress={onClose}
              activeOpacity={0.85}
              className="rounded-2xl overflow-hidden"
            >
              <LinearGradient
                colors={["#1a4a35", "#0d2e1f"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                className="flex-row items-center justify-center py-4"
              >
                <Text
                  className="text-white text-sm tracking-widest uppercase"
                  style={{ fontFamily: "Georgia" }}
                >
                  Done
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function ReceiptRow({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <View className="flex-row justify-between items-center mb-1.5">
      <Text className="text-[#8a8a8a] text-[13px]">{label}</Text>
      <Text
        className={`text-[13px] text-[#141414] ${strong ? "font-semibold" : ""}`}
      >
        {value}
      </Text>
    </View>
  );
}
