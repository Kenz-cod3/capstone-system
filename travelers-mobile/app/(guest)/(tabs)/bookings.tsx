import {
  View,
  Text,
  FlatList,
  ActivityIndicator,
  Image,
  TouchableOpacity,
  RefreshControl,
  StatusBar,
  Modal,
  ScrollView,
  Alert,
  Animated,
  Easing,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useEffect, useRef, useState } from "react";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import api from "@/services/api";

import PageLoader from "@/components/PageLoader";

const STATUS_CONFIG = {
  pending: {
    bg: "rgba(217,119,6,0.85)",
    text: "#fff",
    dot: "#fff",
    label: "Pending",
  },
  confirmed: {
    bg: "rgba(37,99,235,0.85)",
    text: "#fff",
    dot: "#fff",
    label: "Confirmed",
  },
  checked_in: {
    bg: "rgba(37,99,235,0.85)",
    text: "#fff",
    dot: "#fff",
    label: "Checked In",
  },
  checked_out: {
    bg: "rgba(22,163,74,0.85)",
    text: "#fff",
    dot: "#fff",
    label: "Checked Out",
  },
  cancelled: {
    bg: "rgba(220,38,38,0.85)",
    text: "#fff",
    dot: "#fff",
    label: "Cancelled",
  },
  refunded: {
    bg: "rgba(126,34,206,0.85)",
    text: "#fff",
    dot: "#fff",
    label: "Refunded",
  },
};

const CONFIRM_WITHIN_MINUTES = 15;

const AWAITING_CONFIG = {
  bg: "rgba(217,119,6,0.85)",
  text: "#fff",
  dot: "#fff",
  label: "Awaiting Confirmation",
};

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

const normalizeStatus = (raw: any) =>
  String(raw || "pending")
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, "_");

const getBookingStatus = (b: any) =>
  normalizeStatus(b?.booked_rooms?.[0]?.status || b?.booking_status);

const getPaidPayment = (b: any) =>
  (Array.isArray(b?.payments) ? b.payments : []).find(
    (p: any) =>
      String(p?.payment_status || "")
        .toLowerCase()
        .trim() === "paid",
  );

const isAwaitingConfirmation = (b: any) =>
  getBookingStatus(b) === "pending" && !!getPaidPayment(b);

const getConfirmationInfo = (b: any, now: number) => {
  const paid = getPaidPayment(b);
  const paidRaw = paid?.payment_date || paid?.created_at;
  const paidTime = paidRaw ? new Date(paidRaw).getTime() : NaN;
  const paidAt = Number.isNaN(paidTime) ? null : paidTime;

  const waitedMs = paidAt ? Math.max(0, now - paidAt) : 0;

  const confirmedRaw = b?.histories?.find(
    (h: any) => h.new_status === "confirmed",
  )?.changed_at;
  const confirmedTime = confirmedRaw ? new Date(confirmedRaw).getTime() : NaN;

  return {
    awaiting: isAwaitingConfirmation(b),
    waitedMs,
    overExpected: waitedMs > CONFIRM_WITHIN_MINUTES * 60 * 1000,
    confirmDurationMs:
      paidAt && !Number.isNaN(confirmedTime) ? confirmedTime - paidAt : null,
  };
};

// Bar-style spinner (|||||) that rotates in steps, like the iOS spinner
function BarSpinner({
  size = 20,
  color = "#b45309",
  bars = 12,
}: {
  size?: number;
  color?: string;
  bars?: number;
}) {
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [spin]);

  // Step the rotation so the bars "tick" around instead of gliding
  const inputRange: number[] = [];
  const outputRange: string[] = [];
  for (let i = 0; i < bars; i++) {
    inputRange.push(i / bars, (i + 1) / bars - 0.0001);
    outputRange.push(`${(360 / bars) * i}deg`, `${(360 / bars) * i}deg`);
  }
  inputRange.push(1);
  outputRange.push("360deg");

  const rotate = spin.interpolate({ inputRange, outputRange });

  const barWidth = Math.max(2, Math.round(size / 9));
  const barHeight = Math.round(size * 0.28);

  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        transform: [{ rotate }],
      }}
    >
      {Array.from({ length: bars }).map((_, i) => (
        <View
          key={i}
          style={{
            position: "absolute",
            width: size,
            height: size,
            alignItems: "center",
            transform: [{ rotate: `${(360 / bars) * i}deg` }],
          }}
        >
          <View
            style={{
              width: barWidth,
              height: barHeight,
              borderRadius: barWidth / 2,
              backgroundColor: color,
              opacity: 0.15 + (0.85 * i) / (bars - 1),
            }}
          />
        </View>
      ))}
    </Animated.View>
  );
}

function ConfirmationBanner({ booking, now }: { booking: any; now: number }) {
  const status = getBookingStatus(booking);
  const { awaiting, waitedMs, overExpected, confirmDurationMs } =
    getConfirmationInfo(booking, now);

  if (awaiting) {
    return (
      <View className="flex-row items-center bg-amber-50 border border-amber-200 rounded-xl px-3 py-3 mb-4">
        <View style={{ justifyContent: "center", alignItems: "center" }}>
          <BarSpinner size={20} color="#b45309" />
        </View>
        <View className="flex-1 ml-3">
          <Text className="text-amber-800 text-xs font-bold">
            Payment received. Waiting for staff confirmation.
          </Text>
          <Text className="text-amber-700 text-xs mt-1">
            Our staff will confirm your booking within{" "}
            <Text className="font-bold">{CONFIRM_WITHIN_MINUTES} minutes</Text>.
            Paid {formatAgo(waitedMs)}.
          </Text>
          {overExpected && (
            <Text className="text-amber-800 text-xs font-bold mt-1">
              This is taking longer than usual. Please contact our support team.
            </Text>
          )}
        </View>
      </View>
    );
  }

  if (
    status === "confirmed" &&
    confirmDurationMs !== null &&
    confirmDurationMs >= 0
  ) {
    return (
      <View className="bg-green-50 border border-green-200 rounded-xl px-3 py-3 mb-4">
        <Text className="text-green-700 text-xs font-medium">
          Your booking was confirmed {formatDuration(confirmDurationMs)} after
          payment. See you soon!
        </Text>
      </View>
    );
  }

  if (status === "pending") {
    return (
      <View className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-3 mb-4">
        <Text className="text-gray-600 text-xs">
          We haven't received your payment yet.
        </Text>
      </View>
    );
  }

  return null;
}

export default function Bookings() {
  const router = useRouter();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [contentLoading, setContentLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [currentTime, setCurrentTime] = useState(Date.now());

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(Date.now());
    }, 30000);

    return () => clearInterval(interval);
  }, []);

  const [filter, setFilter] = useState<"active" | "history">("active");

  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);

  const [selectedBooking, setSelectedBooking] = useState<any>(null);
  const [showBookingDetails, setShowBookingDetails] = useState(false);

  const hasLoadedBookings = useRef(false);
  const previousFilter = useRef(filter);
  const previousPage = useRef(page);

  const insets = useSafeAreaInsets();

  const fetchBookings = async (
    currentPage = 1,
    isRefreshing = false,
    isBackground = false,
  ) => {
    try {
      // Full-page loader is only for the very first load (loading starts true).
      // Every later fetch only shows the loader inside the list area.
      if (!isRefreshing && !isBackground) {
        setContentLoading(true);
      }

      const endpoint =
        filter === "history"
          ? `/bookings/history?page=${currentPage}&per_page=10`
          : `/bookings/active?page=${currentPage}&per_page=10`;

      const res = await api.get(endpoint);

      const bookings = Array.isArray(res.data?.data)
        ? res.data.data
        : Array.isArray(res.data)
          ? res.data
          : [];

      const sortedBookings = [...bookings].sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );

      setData(sortedBookings);

      setSelectedBooking((prev: any) =>
        prev ? (sortedBookings.find((b) => b.id === prev.id) ?? prev) : prev,
      );

      if (res.data?.last_page) {
        setLastPage(res.data.last_page);
      }
    } catch (e: any) {
      console.log("❌ FETCH ERROR:", e?.response || e);
    } finally {
      setLoading(false);
      setContentLoading(false);
    }
  };

  const onRefresh = async () => {
    try {
      setRefreshing(true);
      await fetchBookings(page, true);
    } catch (e) {
      console.log(e);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const filterChanged = previousFilter.current !== filter;
    const pageChanged = previousPage.current !== page;

    if (!hasLoadedBookings.current) {
      hasLoadedBookings.current = true;

      previousFilter.current = filter;
      previousPage.current = page;

      fetchBookings(page);

      return;
    }

    if (filterChanged || pageChanged) {
      previousFilter.current = filter;
      previousPage.current = page;

      // Header + tabs stay on screen. Only the list area shows the loader
      // when the user switches between Active ↔ History.
      setData([]);
      setContentLoading(true);

      fetchBookings(page);
    }
  }, [filter, page]);

  const hasAwaiting = data.some(isAwaitingConfirmation);

  useEffect(() => {
    if (!hasAwaiting) return;

    const t = setInterval(() => fetchBookings(page, false, true), 10000);

    return () => clearInterval(t);
  }, [hasAwaiting, page, filter]);

  const filteredData = data.filter((item) => {
    const status = getBookingStatus(item);

    if (filter === "active") {
      return !["checked_out", "refunded", "cancelled"].includes(status);
    }

    return ["checked_out", "refunded", "cancelled"].includes(status);
  });

  const formatPrice = (price: number) =>
    new Intl.NumberFormat("en-PH", {
      style: "currency",
      currency: "PHP",
      minimumFractionDigits: 0,
    }).format(Number(price || 0));

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "—";

    return new Date(dateStr).toLocaleDateString("en-PH", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const handleViewDetails = (booking: any) => {
    setSelectedBooking(booking);
    setShowBookingDetails(true);
  };

  const closeBookingDetails = () => {
    setShowBookingDetails(false);
    setSelectedBooking(null);
  };

  const needsPayment = (booking: any) => {
    if (!booking) return false;
    if (getBookingStatus(booking) !== "pending") return false;
    return !getPaidPayment(booking);
  };

  const handleCancelBooking = (booking: any) => {
    Alert.alert(
      "Cancel Booking",
      "Are you sure you want to cancel this booking? This action cannot be undone.",
      [
        { text: "Keep Booking", style: "cancel" },
        {
          text: "Yes, Cancel",
          style: "destructive",
          onPress: async () => {
            try {
              setContentLoading(true);

              await api.put(`/bookings/${booking.id}`, {
                status: "cancelled",
                override_reason: "Cancelled by guest",
              });

              closeBookingDetails();
              await fetchBookings(page);
            } catch (error: any) {
              console.log(
                "❌ CANCEL BOOKING ERROR:",
                error?.response?.data || error,
              );

              Alert.alert(
                "Cancel Failed",
                error?.response?.data?.message ||
                  "Could not cancel booking. Please try again.",
              );
            } finally {
              setContentLoading(false);
            }
          },
        },
      ],
    );
  };

  const handleContinuePayment = (booking: any) => {
    const room = booking.booked_rooms?.[0]?.room || booking.rooms?.[0];
    const bookedRoom = booking.booked_rooms?.[0];

    const stayType = bookedRoom?.stay_type || booking.stay_type || "overnight";

    closeBookingDetails();

    router.push({
      pathname: "/bookings/payment",
      params: {
        booking_id: String(booking.id),
        room_id: String(room?.id || bookedRoom?.room_id || ""),
        booking_type: stayType,
        check_in_date: bookedRoom?.check_in_date || booking.check_in_date,
        check_out_date: bookedRoom?.check_out_date || booking.check_out_date,
        amount: String(booking.total_price || 0),
        existing: "true",
      },
    });
  };

  // =========================================================
  // PAGE LOADER — exact same pattern as Home.tsx
  // Shows on: first load OR every filter change (Active ↔ History)
  // =========================================================

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: "#faf8f3" }}>
        <StatusBar
          barStyle="dark-content"
          backgroundColor="transparent"
          translucent
        />

        <PageLoader
          label="Loading bookings..."
          size={120}
          backgroundColor="#faf8f3"
        />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-[#faf8f3]">
      <StatusBar barStyle="light-content" translucent />

      {/* HEADER */}
      <LinearGradient
        colors={["#0d2e1f", "#1a4a35"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          paddingTop: insets.top + 16,
          paddingBottom: 28,
          paddingHorizontal: 24,
        }}
      >
        <View
          className="absolute rounded-full border border-white/5"
          style={{ width: 240, height: 240, top: -60, right: -60 }}
        />

        <View
          className="absolute rounded-full border border-white/5"
          style={{ width: 140, height: 140, top: -10, right: -10 }}
        />

        <View className="flex-row justify-between items-start mb-6">
          <View>
            <Text className="text-[#c9a96e] text-[10px] tracking-[4px] uppercase mb-1">
              Lyn Enia's Inn
            </Text>

            <Text
              className="text-white text-4xl"
              style={{ fontFamily: "Georgia" }}
            >
              My Bookings
            </Text>
          </View>

          <TouchableOpacity
            onPress={() => fetchBookings(page)}
            activeOpacity={0.7}
            className="w-9 h-9 rounded-full bg-white/10 border border-white/10 justify-center items-center mt-1"
          >
            <Ionicons name="refresh-outline" size={16} color="#fff" />
          </TouchableOpacity>
        </View>

        <View className="flex-row bg-white/10 rounded-2xl p-1 border border-white/10">
          {(["active", "history"] as const).map((tab) => (
            <TouchableOpacity
              key={tab}
              onPress={() => {
                setPage(1);
                setFilter(tab);
              }}
              activeOpacity={0.8}
              className="flex-1 rounded-xl py-2.5 items-center"
              style={{
                backgroundColor: filter === tab ? "#fff" : "transparent",
              }}
            >
              <Text
                className="text-sm tracking-wide"
                style={{
                  color: filter === tab ? "#1a4a35" : "rgba(255,255,255,0.5)",
                  fontFamily: "Georgia",
                }}
              >
                {tab === "active" ? "Active" : "History"}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </LinearGradient>

      {contentLoading && filteredData.length > 0 && (
        <View className="absolute top-[220px] left-0 right-0 z-50 items-center">
          <View className="bg-white px-4 py-2 rounded-full shadow">
            <ActivityIndicator size="small" color="#1a4a35" />
          </View>
        </View>
      )}

      <FlatList
        data={filteredData}
        keyExtractor={(item) => item.id.toString()}
        showsVerticalScrollIndicator={false}
        extraData={currentTime}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={["#1a4a35"]}
            tintColor="#1a4a35"
          />
        }
        contentContainerStyle={
          contentLoading && filteredData.length === 0
            ? {
                // loading state: fill the list area and center the loader
                flexGrow: 1,
                justifyContent: "center",
                alignItems: "center",
                paddingBottom: insets.bottom + 60,
              }
            : {
                padding: 20,
                paddingBottom: 120 + insets.bottom,
                gap: 16,
              }
        }
        ListEmptyComponent={
          contentLoading ? (
            <View
              style={{
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <PageLoader
                label="Loading bookings..."
                size={120}
                backgroundColor="#faf8f3"
              />
            </View>
          ) : (
          <View className="items-center justify-center py-24 px-8">
            <View className="w-20 h-20 rounded-full bg-[#1a4a35]/06 border border-[#1a4a35]/10 justify-center items-center mb-5">
              <Ionicons
                name={filter === "active" ? "calendar-outline" : "time-outline"}
                size={32}
                color="#1a4a35"
                style={{ opacity: 0.4 }}
              />
            </View>

            <Text
              className="text-[#1a4a35] text-lg mb-2"
              style={{ fontFamily: "Georgia" }}
            >
              {filter === "active"
                ? "No active bookings"
                : "No booking history"}
            </Text>

            <Text className="text-[#1a4a35]/40 text-sm text-center leading-5">
              {filter === "active"
                ? "Your active bookings will appear here"
                : "Your past bookings will appear here"}
            </Text>
          </View>
          )
        }
        renderItem={({ item }) => {
          const room = item.booked_rooms?.[0]?.room || item.rooms?.[0];
          const normalImage = room?.image_url || null;

          const bookedRoomsForCard = Array.isArray(item.booked_rooms)
            ? item.booked_rooms
            : [];

          const roomNumbers = bookedRoomsForCard
            .map((br: any) => br?.room?.room_number ?? br?.room_number)
            .filter(Boolean);

          const roomDisplay =
            roomNumbers.length > 0
              ? roomNumbers.slice(0, 2).join(", ") +
                (roomNumbers.length > 2
                  ? ` +${roomNumbers.length - 2} more`
                  : "")
              : (room?.room_number ?? "N/A");

          const roomCount = bookedRoomsForCard.length || 1;

          const bookingStatus = getBookingStatus(item);
          const statusKey = bookingStatus;

          const awaiting = isAwaitingConfirmation(item);

          const s = awaiting
            ? AWAITING_CONFIG
            : (STATUS_CONFIG[statusKey as keyof typeof STATUS_CONFIG] ?? {
                bg: "rgba(0,0,0,0.45)",
                text: "#fff",
                dot: "#fff",
                label: bookingStatus,
              });

          const nights = (() => {
            if (!item.check_in_date || !item.check_out_date) return null;
            const diff =
              (new Date(item.check_out_date).getTime() -
                new Date(item.check_in_date).getTime()) /
              (1000 * 60 * 60 * 24);
            return Math.round(diff);
          })();

          const isPending = bookingStatus === "pending";
          const shouldPay = needsPayment(item);

          return (
            <View
              className="bg-white rounded-3xl overflow-hidden"
              style={{
                shadowColor: "#000",
                shadowOpacity: 0.05,
                shadowRadius: 10,
                elevation: 3,
              }}
            >
              <View className="relative">
                <Image
                  source={{
                    uri:
                      normalImage ||
                      "https://picsum.photos/seed/booking/400/250",
                  }}
                  style={{ width: "100%", height: 180 }}
                  fadeDuration={0}
                />

                <LinearGradient
                  colors={["transparent", "rgba(13,46,31,0.85)"]}
                  className="absolute bottom-0 left-0 right-0 h-24"
                />

                <View
                  className="absolute top-4 left-4 flex-row items-center gap-1.5 px-3 py-1 rounded-full"
                  style={{ backgroundColor: s.bg }}
                >
                  <View
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: s.dot }}
                  />
                  <Text
                    className="text-[10px] tracking-widest uppercase font-medium"
                    style={{ color: s.text }}
                  >
                    {s.label}
                  </Text>
                </View>

                <View className="absolute bottom-4 left-4 right-4 flex-row justify-between items-end">
                  <View>
                    <Text className="text-white/60 text-[10px] tracking-widest uppercase mb-0.5">
                      {roomCount > 1 ? "Rooms" : "Room"}
                    </Text>

                    <Text
                      className="text-white text-3xl"
                      style={{ fontFamily: "Georgia" }}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {roomDisplay}
                    </Text>

                    {roomCount > 1 && (
                      <Text className="text-white/70 text-[10px] mt-1">
                        {roomCount} rooms booked
                      </Text>
                    )}
                  </View>

                  <Text
                    className="text-[#c9a96e] text-xl"
                    style={{ fontFamily: "Georgia" }}
                  >
                    {formatPrice(item.total_price)}
                  </Text>
                </View>
              </View>

              <View className="px-5 py-4">
                <View className="flex-row items-center gap-3 mb-4">
                  <View className="flex-1">
                    <Text className="text-[#1a4a35]/40 text-[10px] tracking-widest uppercase mb-1">
                      Check-in
                    </Text>
                    <Text className="text-[#1a4a35] text-sm font-medium">
                      {formatDate(item.check_in_date)}
                    </Text>
                  </View>

                  {nights !== null && (
                    <View className="items-center px-3">
                      <View className="w-px h-3 bg-[#1a4a35]/15" />
                      <View className="bg-[#1a4a35]/06 rounded-full px-2.5 py-1 my-1">
                        <Text className="text-[#1a4a35] text-[10px] tracking-wide">
                          {nights}n
                        </Text>
                      </View>
                      <View className="w-px h-3 bg-[#1a4a35]/15" />
                    </View>
                  )}

                  <View className="flex-1 items-end">
                    <Text className="text-[#1a4a35]/40 text-[10px] tracking-widest uppercase mb-1">
                      Check-out
                    </Text>
                    <Text className="text-[#1a4a35] text-sm font-medium">
                      {formatDate(item.check_out_date)}
                    </Text>
                  </View>
                </View>

                <ConfirmationBanner booking={item} now={currentTime} />

                <View className="h-px bg-[#1a4a35]/06 mb-4" />

                <View className="flex-row gap-2">
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => handleViewDetails(item)}
                    className="rounded-xl overflow-hidden flex-1"
                  >
                    <LinearGradient
                      colors={["#1a4a35", "#0d2e1f"]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      className="flex-row items-center justify-center py-3 gap-2"
                    >
                      <Text
                        className="text-white text-xs tracking-widest uppercase"
                        style={{ fontFamily: "Georgia" }}
                      >
                        View Details
                      </Text>
                      <Ionicons
                        name="arrow-forward"
                        size={13}
                        color="#c9a96e"
                      />
                    </LinearGradient>
                  </TouchableOpacity>

                  {shouldPay && (
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => handleContinuePayment(item)}
                      className="bg-[#c9a96e] px-4 rounded-xl justify-center items-center flex-row gap-1.5"
                    >
                      <Ionicons name="card-outline" size={16} color="#fff" />
                      <Text className="text-white text-[11px] font-bold tracking-wide uppercase">
                        Pay
                      </Text>
                    </TouchableOpacity>
                  )}

                  {isPending && (
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => handleCancelBooking(item)}
                      className="bg-red-600 px-4 rounded-xl justify-center items-center"
                    >
                      <Ionicons name="close" size={18} color="#fff" />
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </View>
          );
        }}
      />

      <Modal
        visible={showBookingDetails}
        transparent
        animationType="slide"
        onRequestClose={closeBookingDetails}
      >
        <View className="flex-1 bg-black/50 justify-end">
          <View
            className="bg-[#FFFDF7] rounded-t-[30px] px-5 pt-5"
            style={{
              maxHeight: "88%",
              paddingBottom: Math.max(20, insets.bottom + 10),
            }}
          >
            <View className="flex-row items-center justify-between mb-6">
              <View className="flex-1">
                <Text
                  className="text-[#1a4a35] text-2xl"
                  style={{ fontFamily: "Georgia" }}
                >
                  Booking Details
                </Text>

                <Text className="text-[#1a4a35]/40 text-xs mt-1">
                  {selectedBooking?.booking_reference || "Booking Information"}
                </Text>
              </View>

              <TouchableOpacity
                onPress={closeBookingDetails}
                activeOpacity={0.7}
                className="w-10 h-10 rounded-full bg-[#1a4a35]/10 items-center justify-center"
              >
                <Ionicons name="close" size={22} color="#1a4a35" />
              </TouchableOpacity>
            </View>

            {(() => {
              const bookingStatus = getBookingStatus(selectedBooking);
              const awaiting = isAwaitingConfirmation(selectedBooking);

              const statusLabel = awaiting
                ? "Awaiting Confirmation"
                : bookingStatus === "checked_in"
                  ? "Checked In"
                  : bookingStatus === "checked_out"
                    ? "Checked Out"
                    : bookingStatus === "cancelled"
                      ? "Cancelled"
                      : bookingStatus === "refunded"
                        ? "Refunded"
                        : bookingStatus === "confirmed"
                          ? "Confirmed"
                          : "Pending";

              const payments = Array.isArray(selectedBooking?.payments)
                ? selectedBooking.payments
                : [];

              const payment =
                payments.find(
                  (p: any) =>
                    String(p?.payment_status || "").toLowerCase() === "paid",
                ) || payments[0];

              const paymentMethod = payment?.payment_method || null;
              const paymentStatus = payment?.payment_status || null;

              const paymentMethodLabel = paymentMethod
                ? String(paymentMethod).replace(/_/g, " ").toUpperCase()
                : "—";

              const paymentStatusLabel = paymentStatus
                ? String(paymentStatus).toUpperCase()
                : "—";

              const bookedRooms = Array.isArray(selectedBooking?.booked_rooms)
                ? selectedBooking.booked_rooms
                : Array.isArray(selectedBooking?.bookedRooms)
                  ? selectedBooking.bookedRooms
                  : [];

              const statusColor =
                bookingStatus === "confirmed"
                  ? "#2563EB"
                  : bookingStatus === "checked_in"
                    ? "#2563EB"
                    : bookingStatus === "checked_out"
                      ? "#16A34A"
                      : bookingStatus === "cancelled"
                        ? "#DC2626"
                        : bookingStatus === "refunded"
                          ? "#9333EA"
                          : "#D97706";

              const canCancel = bookingStatus === "pending";
              const canPay = needsPayment(selectedBooking);

              return (
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={{ paddingBottom: 20 }}
                >
                  <View className="flex-row items-center justify-between py-4 border-b border-[#1a4a35]/10">
                    <Text className="text-[#1a4a35]/50 text-sm">Status</Text>

                    <View
                      className="px-4 py-2 rounded-full"
                      style={{ backgroundColor: statusColor }}
                    >
                      <Text className="text-white text-xs font-bold uppercase">
                        {statusLabel}
                      </Text>
                    </View>
                  </View>

                  <View className="pt-4">
                    <ConfirmationBanner
                      booking={selectedBooking}
                      now={currentTime}
                    />
                  </View>

                  <View className="py-5 border-b border-[#1a4a35]/10">
                    <Text className="text-[#1a4a35]/45 text-xs mb-1">
                      Booking Reference
                    </Text>
                    <Text
                      className="text-[#1a4a35] text-base font-bold"
                      selectable
                    >
                      {selectedBooking?.booking_reference || "—"}
                    </Text>
                  </View>

                  <View className="py-5 border-b border-[#1a4a35]/10">
                    {bookedRooms.length > 0 ? (
                      bookedRooms.map((bookedRoom: any, index: number) => {
                        const room = bookedRoom?.room;

                        const roomNumber =
                          room?.room_number ||
                          bookedRoom?.room_number ||
                          bookedRoom?.room_id ||
                          "—";

                        const roomType =
                          room?.room_type?.type_name ||
                          room?.roomType?.type_name ||
                          bookedRoom?.room_type?.type_name ||
                          (typeof bookedRoom?.room_type === "string"
                            ? bookedRoom.room_type
                            : null) ||
                          "Room";

                        const checkIn = bookedRoom?.check_in_date;
                        const checkOut = bookedRoom?.check_out_date;

                        const stayType = bookedRoom?.stay_type || "overnight";

                        const nights = (() => {
                          if (!checkIn || !checkOut) return 1;

                          const start = new Date(checkIn).getTime();
                          const end = new Date(checkOut).getTime();

                          const diff = Math.round(
                            (end - start) / (1000 * 60 * 60 * 24),
                          );

                          return Math.max(1, diff);
                        })();

                        const durationLabel =
                          stayType === "short_stay"
                            ? "Short stay"
                            : `${nights} night${nights !== 1 ? "s" : ""}`;

                        const roomPrice =
                          bookedRoom?.subtotal ??
                          bookedRoom?.price_at_time_of_booking ??
                          0;

                        return (
                          <View
                            key={bookedRoom.id ?? `${roomNumber}-${index}`}
                            className="mb-5"
                          >
                            <View className="flex-row justify-between items-start">
                              <View className="flex-1">
                                <Text className="text-[#1a4a35] text-base font-bold">
                                  Room {roomNumber}
                                </Text>

                                <Text className="text-[#1a4a35]/60 text-sm mt-1">
                                  {roomType}
                                </Text>

                                <Text className="text-[#1a4a35]/50 text-xs mt-1 capitalize">
                                  {String(stayType).replace(/_/g, " ")}
                                </Text>
                              </View>

                              <Text className="text-[#1a4a35] text-lg font-bold">
                                {formatPrice(roomPrice)}
                              </Text>
                            </View>

                            <View className="bg-[#1a4a35]/[0.04] rounded-xl p-3 mt-4">
                              <Text className="text-[#1a4a35]/45 text-[10px] uppercase mb-3">
                                Stay Information
                              </Text>

                              <View className="flex-row justify-between">
                                <View className="flex-1">
                                  <Text className="text-[#1a4a35]/45 text-[10px] uppercase">
                                    Check-in
                                  </Text>

                                  <Text className="text-[#1a4a35] font-bold mt-1">
                                    {formatDate(checkIn)}
                                  </Text>
                                </View>

                                <View className="flex-1 items-end">
                                  <Text className="text-[#1a4a35]/45 text-[10px] uppercase">
                                    Check-out
                                  </Text>

                                  <Text className="text-[#1a4a35] font-bold mt-1">
                                    {formatDate(checkOut)}
                                  </Text>
                                </View>
                              </View>

                              <View className="flex-row justify-between mt-4">
                                <View>
                                  <Text className="text-[#1a4a35]/45 text-[10px] uppercase">
                                    Stay Type
                                  </Text>

                                  <Text className="text-[#1a4a35] font-bold mt-1 capitalize">
                                    {String(stayType).replace(/_/g, " ")}
                                  </Text>
                                </View>

                                <View className="items-end">
                                  <Text className="text-[#1a4a35]/45 text-[10px] uppercase">
                                    Duration
                                  </Text>

                                  <Text className="text-[#1a4a35] font-bold mt-1">
                                    {durationLabel}
                                  </Text>
                                </View>
                              </View>
                            </View>

                            {index !== bookedRooms.length - 1 && (
                              <View className="h-px bg-[#1a4a35]/10 mt-5" />
                            )}
                          </View>
                        );
                      })
                    ) : (
                      <Text className="text-[#1a4a35]/50 text-sm">
                        No room information available.
                      </Text>
                    )}
                  </View>

                  <View className="py-5 border-b border-[#1a4a35]/10">
                    <Text className="text-[#1a4a35]/45 text-xs mb-4">
                      Payment
                    </Text>

                    <View className="flex-row justify-between mb-4">
                      <Text className="text-[#1a4a35]/50">Method</Text>
                      <Text className="text-[#1a4a35] font-bold">
                        {paymentMethodLabel}
                      </Text>
                    </View>

                    <View className="flex-row justify-between mb-4">
                      <Text className="text-[#1a4a35]/50">Status</Text>
                      <Text
                        className="font-bold"
                        style={{
                          color:
                            paymentStatus?.toLowerCase() === "paid"
                              ? "#16A34A"
                              : paymentStatus?.toLowerCase() === "refunded"
                                ? "#9333EA"
                                : "#D97706",
                        }}
                      >
                        {paymentStatusLabel}
                      </Text>
                    </View>

                    <View className="flex-row justify-between">
                      <Text className="text-[#1a4a35]/50">Date & Time</Text>
                      <Text className="text-[#1a4a35] font-semibold">
                        {payment?.payment_date
                          ? `${new Date(
                              payment.payment_date,
                            ).toLocaleDateString("en-US", {
                              month: "2-digit",
                              day: "2-digit",
                              year: "numeric",
                            })} at ${new Date(
                              payment.payment_date,
                            ).toLocaleTimeString("en-US", {
                              hour: "numeric",
                              minute: "2-digit",
                              hour12: true,
                            })}`
                          : payment?.created_at
                            ? `${new Date(
                                payment.created_at,
                              ).toLocaleDateString("en-US", {
                                month: "2-digit",
                                day: "2-digit",
                                year: "numeric",
                              })} at ${new Date(
                                payment.created_at,
                              ).toLocaleTimeString("en-US", {
                                hour: "numeric",
                                minute: "2-digit",
                                hour12: true,
                              })}`
                            : "—"}
                      </Text>
                    </View>

                    {(payment?.reference_number ||
                      payment?.gcash_reference ||
                      payment?.bank_reference) && (
                      <View className="flex-row justify-between mt-4">
                        <Text className="text-[#1a4a35]/50">Reference No.</Text>
                        <Text
                          className="text-[#1a4a35] font-semibold flex-1 text-right ml-5"
                          numberOfLines={1}
                        >
                          {payment?.reference_number ||
                            payment?.gcash_reference ||
                            payment?.bank_reference}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View className="py-5">
                    <View className="flex-row justify-between items-center">
                      <View>
                        <Text className="text-[#1a4a35]/45 text-xs uppercase tracking-wider">
                          Total Amount
                        </Text>
                        <Text className="text-[#1a4a35]/40 text-xs mt-1">
                          Booking Total
                        </Text>
                      </View>

                      <Text
                        className="text-[#1a4a35] text-2xl font-bold"
                        style={{ fontFamily: "Georgia" }}
                      >
                        {formatPrice(selectedBooking?.total_price || 0)}
                      </Text>
                    </View>
                  </View>

                  <View className="gap-3 mt-1">
                    {canPay && (
                      <TouchableOpacity
                        onPress={() => handleContinuePayment(selectedBooking)}
                        activeOpacity={0.85}
                        className="rounded-xl overflow-hidden"
                      >
                        <LinearGradient
                          colors={["#c9a96e", "#a8854a"]}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 0 }}
                          className="flex-row items-center justify-center py-4 gap-2"
                        >
                          <Ionicons
                            name="card-outline"
                            size={18}
                            color="#fff"
                          />
                          <Text className="text-white font-bold">
                            Continue Payment
                          </Text>
                        </LinearGradient>
                      </TouchableOpacity>
                    )}

                    <View className="flex-row gap-3">
                      {canCancel && (
                        <TouchableOpacity
                          onPress={() => handleCancelBooking(selectedBooking)}
                          activeOpacity={0.85}
                          className="flex-1 border border-red-500 rounded-xl py-4 items-center"
                        >
                          <Text className="text-red-600 font-bold">
                            Cancel Booking
                          </Text>
                        </TouchableOpacity>
                      )}

                      <TouchableOpacity
                        onPress={closeBookingDetails}
                        activeOpacity={0.85}
                        className={
                          canCancel
                            ? "flex-1 bg-[#1a4a35] rounded-xl py-4 items-center"
                            : "w-full bg-[#1a4a35] rounded-xl py-4 items-center"
                        }
                      >
                        <Text className="text-white font-bold">Close</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </ScrollView>
              );
            })()}
          </View>
        </View>
      </Modal>
    </View>
  );
}
