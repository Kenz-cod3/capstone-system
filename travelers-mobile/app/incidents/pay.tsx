import { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ScrollView,
  RefreshControl,
  Linking,
  BackHandler,
  Modal,
  FlatList,
  Dimensions,
  StatusBar,
  Animated,
  Easing,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Path } from "react-native-svg";
import api from "@/services/api";

const HOME_ROUTE = "/(guest)/(tabs)/home";

// TODO: palitan ng actual number ng front desk
const FRONT_DESK_PHONE = "09351180928";

const callFrontDesk = () => {
  Linking.openURL(`tel:${FRONT_DESK_PHONE}`).catch(() =>
    Alert.alert("Unable to call", `Please dial ${FRONT_DESK_PHONE}.`),
  );
};

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get("window");

type Incident = {
  id: number;
  note: string;
  damage_cost: string | number | null;
  reported_at: string;
  room?: { id: number; room_number: string };
  booking?: { id: number; booking_reference: string };
  photo_urls?: string[];
};

type ActiveQr = {
  incident: Incident;
  qrUrl: string;
  testUrl?: string | null;
  amount: number;
  secondsLeft: number;
};

type Viewer = {
  urls: string[];
  index: number;
};

const peso = (n: number) =>
  new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    minimumFractionDigits: 2,
  }).format(n);

const fmtTime = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

// ---------------------------------------------------------
// ANIMATED SUCCESS CHECK
// ---------------------------------------------------------
const AnimatedPath = Animated.createAnimatedComponent(Path);

function SuccessCheck() {
  const circleScale = useRef(new Animated.Value(0)).current;
  const ringScale = useRef(new Animated.Value(0.6)).current;
  const ringOpacity = useRef(new Animated.Value(0.6)).current;
  const checkProgress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // 1) pop the circle in
    Animated.spring(circleScale, {
      toValue: 1,
      friction: 6,
      tension: 80,
      useNativeDriver: true,
    }).start();

    // 2) ripple ring pulse
    Animated.loop(
      Animated.sequence([
        Animated.timing(ringScale, {
          toValue: 1.4,
          duration: 900,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(ringScale, {
          toValue: 0.6,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    ).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(ringOpacity, {
          toValue: 0,
          duration: 900,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(ringOpacity, {
          toValue: 0.6,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    ).start();

    // 3) draw the check stroke
    Animated.timing(checkProgress, {
      toValue: 1,
      duration: 550,
      delay: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, []);

  const dashOffset = checkProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [48, 0],
  });

  return (
    <View
      style={{
        width: 140,
        height: 140,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {/* pulsing ring */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: "absolute",
          width: 120,
          height: 120,
          borderRadius: 60,
          borderWidth: 2,
          borderColor: "#16A34A",
          transform: [{ scale: ringScale }],
          opacity: ringOpacity,
        }}
      />

      {/* green circle */}
      <Animated.View
        style={{
          width: 110,
          height: 110,
          borderRadius: 55,
          backgroundColor: "#16A34A",
          alignItems: "center",
          justifyContent: "center",
          transform: [{ scale: circleScale }],
          shadowColor: "#16A34A",
          shadowOpacity: 0.45,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: 8 },
          elevation: 10,
        }}
      >
        <Svg width={64} height={64} viewBox="0 0 52 52">
          <AnimatedPath
            d="M14 27 L23 36 L39 18"
            stroke="#ffffff"
            strokeWidth={5}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            strokeDasharray={48}
            strokeDashoffset={dashOffset as any}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

export default function PayIncident() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [generatingId, setGeneratingId] = useState<number | null>(null);
  const [active, setActive] = useState<ActiveQr | null>(null);

  // full-screen photo viewer
  const [viewer, setViewer] = useState<Viewer | null>(null);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // true once we've seen a payable fee on this screen
  const hadUnpaidRef = useRef(false);

  // guards against double-processing a successful payment
  const payingRef = useRef(false);
  // stops list-polling & the "all settled" effect after a successful payment
  const settledRef = useRef(false);

  const total = incidents.reduce((s, i) => s + Number(i.damage_cost || 0), 0);

  // guest still owes something -> lock the screen (no back / no leaving)
  const locked = !active && total > 0;

  // ---------------------------------------------------------
  // FETCH UNSETTLED DAMAGES
  // ---------------------------------------------------------
  const fetchIncidents = useCallback(async () => {
    try {
      const res = await api.get("/incidents/my-unsettled");
      const list: Incident[] = Array.isArray(res.data) ? res.data : [];

      if (list.some((i) => Number(i.damage_cost || 0) > 0)) {
        hadUnpaidRef.current = true;
      }

      setIncidents(list);
    } catch (e) {
      console.log("my-unsettled error:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      // fresh session each time the screen is focused
      settledRef.current = false;
      payingRef.current = false;

      fetchIncidents();
    }, [fetchIncidents]),
  );

  // ---------------------------------------------------------
  // TIMERS
  // ---------------------------------------------------------
  const stopTimers = () => {
    if (pollRef.current) clearInterval(pollRef.current);
    if (timerRef.current) clearInterval(timerRef.current);
    pollRef.current = null;
    timerRef.current = null;
  };

  // cleanup on unmount
  useEffect(() => stopTimers, []);

  // ---------------------------------------------------------
  // LIST VIEW: keep refreshing so the screen reacts automatically
  // ---------------------------------------------------------
  useEffect(() => {
    if (active || settledRef.current) return;

    const t = setInterval(fetchIncidents, 5000);
    return () => clearInterval(t);
  }, [active, fetchIncidents]);

  // everything settled -> auto leave (cash payment at front desk)
  useEffect(() => {
    if (loading || active) return;
    if (payingRef.current || settledRef.current) return; // don't double-alert

    if (incidents.length === 0 && hadUnpaidRef.current) {
      hadUnpaidRef.current = false;
      setViewer(null);

      Alert.alert("All settled", "You can book again.", [
        { text: "OK", onPress: () => router.replace(HOME_ROUTE) },
      ]);
    }
  }, [incidents, loading, active]);

  // ---------------------------------------------------------
  // ANDROID BACK BUTTON
  // ---------------------------------------------------------
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (viewer) {
          setViewer(null);
          return true;
        }
        if (active) {
          cancelQr();
          return true;
        }
        return locked;
      });

      return () => sub.remove();
    }, [active, locked, viewer]),
  );

  // ---------------------------------------------------------
  // PAID
  // ---------------------------------------------------------
  const onPaid = async () => {
    if (payingRef.current) return;
    payingRef.current = true;
    settledRef.current = true;

    stopTimers();
    hadUnpaidRef.current = false;
    setActive(null);

    // No Alert here anymore — the QR view swaps into the animated
    // success screen automatically once `incidents` becomes empty.
    fetchIncidents();
  };

  const startWatching = (incidentId: number) => {
    stopTimers();

    timerRef.current = setInterval(() => {
      setActive((prev) => {
        if (!prev) return prev;

        if (prev.secondsLeft <= 1) {
          stopTimers();
          Alert.alert("QR expired", "Please generate a new QR code.");
          return null;
        }

        return { ...prev, secondsLeft: prev.secondsLeft - 1 };
      });
    }, 1000);

    pollRef.current = setInterval(async () => {
      try {
        const res = await api.get(`/incidents/${incidentId}/payment-status`);
        if (res.data?.paid) {
          await onPaid();
        }
      } catch (e) {
        console.log("poll error:", e);
      }
    }, 4000);
  };

  // ---------------------------------------------------------
  // GENERATE QR
  // ---------------------------------------------------------
  const generateQr = async (incident: Incident) => {
    try {
      payingRef.current = false;
      settledRef.current = false;
      setGeneratingId(incident.id);

      const res = await api.post(`/incidents/${incident.id}/pay-qr`);
      const seconds = Number(res.data.expiry_seconds ?? 1800);

      setActive({
        incident,
        qrUrl: res.data.qr_image_url,
        testUrl: res.data.test_url ?? null,
        amount: Number(res.data.amount),
        secondsLeft: seconds,
      });

      startWatching(incident.id);
    } catch (e: any) {
      Alert.alert(
        "Error",
        e?.response?.data?.message || "Failed to generate QR. Try again.",
      );
    } finally {
      setGeneratingId(null);
    }
  };

  const cancelQr = () => {
    stopTimers();
    payingRef.current = false;
    setActive(null);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchIncidents();
    setRefreshing(false);
  };

  // ---------------------------------------------------------
  // UI
  // ---------------------------------------------------------
  return (
    <View className="flex-1 bg-[#faf8f3]">
      {/* HEADER */}
      <View
        style={{
          paddingTop: insets.top + 12,
          overflow: "hidden",
          borderBottomLeftRadius: 25,
          borderBottomRightRadius: 25,
        }}
        className="bg-[#0d2e1f] px-5 pb-6"
      >
        <View
          pointerEvents="none"
          className="absolute rounded-full border border-[#c9a96e]/25"
          style={{ width: 320, height: 320, top: -80, right: -80 }}
        />
        <View
          pointerEvents="none"
          className="absolute rounded-full border border-[#c9a96e]/25"
          style={{ width: 200, height: 200, top: -20, right: -20 }}
        />

        {!locked ? (
          <TouchableOpacity
            onPress={() => (active ? cancelQr() : router.replace(HOME_ROUTE))}
            className="w-9 h-9 rounded-full bg-white/10 items-center justify-center mb-4"
          >
            <Ionicons name="arrow-back" size={18} color="#fff" />
          </TouchableOpacity>
        ) : (
          <View className="h-9 mb-4" />
        )}

        <Text className="text-[#c9a96e] text-[10px] tracking-[4px] uppercase mb-1">
          Lyn Enia's Inn
        </Text>

        <Text className="text-white text-3xl" style={{ fontFamily: "Georgia" }}>
          Pay Damage Fee
        </Text>

        {!active && total > 0 && (
          <Text className="text-white/70 text-xs mt-2">
            Total unpaid: {peso(total)}
          </Text>
        )}

        {locked && (
          <Text className="text-[#c9a96e] text-[11px] mt-2 leading-4">
            Please settle your damage fee before making a new booking.
          </Text>
        )}
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#1a4a35" />
        </View>
      ) : active ? (
        /* ===================== QR VIEW ===================== */
        <ScrollView
          contentContainerStyle={{
            padding: 20,
            paddingBottom: insets.bottom + 30,
            alignItems: "center",
          }}
        >
          <Text className="text-[#1a4a35]/50 text-xs mb-1">Amount to pay</Text>

          <Text
            className="text-[#1a4a35] text-4xl mb-1"
            style={{ fontFamily: "Georgia" }}
          >
            {peso(active.amount)}
          </Text>

          <Text className="text-[#1a4a35]/50 text-xs mb-5">
            Room {active.incident.room?.room_number} ·{" "}
            {active.incident.booking?.booking_reference}
          </Text>

          <View className="bg-white p-4 rounded-3xl border border-[#1a4a35]/10">
            <Image
              source={{ uri: active.qrUrl }}
              style={{ width: 260, height: 260 }}
              resizeMode="contain"
            />
          </View>

          <View className="flex-row items-center mt-5">
            <ActivityIndicator size="small" color="#b45309" />
            <Text className="text-amber-800 text-xs font-bold ml-2">
              Waiting for payment · expires in {fmtTime(active.secondsLeft)}
            </Text>
          </View>

          <Text className="text-[#1a4a35]/50 text-xs text-center mt-3 px-6 leading-5">
            Open GCash, Maya, or your bank app, choose “Scan QR”, and scan this
            code. This screen updates automatically once paid.
          </Text>

          {__DEV__ && !!active.testUrl && (
            <TouchableOpacity
              onPress={() => Linking.openURL(active.testUrl!)}
              className="mt-4 bg-amber-100 border border-amber-300 rounded-xl px-5 py-3"
            >
              <Text className="text-amber-800 text-xs font-bold">
                Open test payment (dev only)
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={cancelQr}
            className="mt-6 border border-[#1a4a35]/20 rounded-xl px-6 py-3"
          >
            <Text className="text-[#1a4a35] font-bold text-sm">Back</Text>
          </TouchableOpacity>
        </ScrollView>
      ) : (
        /* ===================== LIST VIEW ===================== */
        <ScrollView
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          contentContainerStyle={{
            padding: 20,
            paddingBottom: insets.bottom + 30,
            gap: 14,
          }}
        >
          {incidents.length === 0 ? (
            /* ---------- ANIMATED SUCCESS SCREEN ---------- */
            <View className="items-center justify-center py-16 px-4">
              <SuccessCheck />

              <Text
                className="text-[#1a4a35] mt-6 text-2xl"
                style={{ fontFamily: "Georgia" }}
              >
                Payment Successful
              </Text>

              <Text className="text-[#1a4a35]/60 text-sm mt-2 text-center leading-5">
                Your damage fee has been fully settled.
              </Text>

              <View className="flex-row items-center mt-5 bg-green-50 border border-green-200 rounded-full px-4 py-2">
                <Ionicons name="shield-checkmark" size={16} color="#16A34A" />
                <Text className="text-[#16A34A] text-xs font-bold ml-2 tracking-wide">
                  ALL SET — YOU CAN BOOK AGAIN
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => router.replace(HOME_ROUTE)}
                activeOpacity={0.85}
                className="mt-8 bg-[#1a4a35] rounded-2xl px-8 py-4 flex-row items-center"
                style={{
                  shadowColor: "#1a4a35",
                  shadowOpacity: 0.3,
                  shadowRadius: 12,
                  shadowOffset: { width: 0, height: 6 },
                  elevation: 6,
                }}
              >
                <Ionicons name="home-outline" size={18} color="#c9a96e" />
                <Text className="text-white font-bold text-sm ml-2">
                  Back to Home
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            incidents.map((inc) => {
              const cost = Number(inc.damage_cost || 0);
              const noCost = cost <= 0;
              const busy = generatingId === inc.id;

              return (
                <View
                  key={inc.id}
                  className="bg-white rounded-2xl p-4 border border-[#1a4a35]/10"
                >
                  <View className="flex-row justify-between items-start">
                    <View className="flex-1 pr-3">
                      <Text className="text-[#1a4a35] font-bold text-base">
                        Room {inc.room?.room_number}
                      </Text>
                      <Text className="text-[#1a4a35]/50 text-xs mt-0.5">
                        {inc.booking?.booking_reference}
                      </Text>
                    </View>

                    <Text
                      className="text-red-600 text-lg"
                      style={{ fontFamily: "Georgia" }}
                    >
                      {noCost ? "—" : peso(cost)}
                    </Text>
                  </View>

                  <Text className="text-[#1a4a35]/70 text-xs mt-3 leading-5">
                    {inc.note}
                  </Text>

                  {!!inc.photo_urls?.length && (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      className="mt-3"
                    >
                      {inc.photo_urls.map((u, i) => (
                        <TouchableOpacity
                          key={i}
                          activeOpacity={0.8}
                          onPress={() =>
                            setViewer({ urls: inc.photo_urls!, index: i })
                          }
                        >
                          <Image
                            source={{ uri: u }}
                            style={{
                              width: 64,
                              height: 64,
                              borderRadius: 10,
                              marginRight: 8,
                            }}
                          />
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  )}

                  {noCost ? (
                    <View className="bg-amber-50 border border-amber-200 rounded-xl p-3 mt-4">
                      <Text className="text-amber-800 text-xs">
                        The front desk hasn't set the fee yet. Please contact
                        them to settle this.
                      </Text>

                      <TouchableOpacity
                        onPress={callFrontDesk}
                        activeOpacity={0.85}
                        className="flex-row items-center justify-center bg-[#1a4a35] rounded-xl py-3 mt-3"
                      >
                        <Ionicons
                          name="call-outline"
                          size={16}
                          color="#c9a96e"
                        />
                        <Text className="text-white font-bold text-sm ml-2">
                          Call Front Desk
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <TouchableOpacity
                      disabled={busy}
                      onPress={() => generateQr(inc)}
                      activeOpacity={0.85}
                      className="bg-[#1a4a35] rounded-xl py-3.5 items-center flex-row justify-center mt-4"
                      style={{ opacity: busy ? 0.6 : 1 }}
                    >
                      {busy ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : (
                        <>
                          <Ionicons
                            name="qr-code-outline"
                            size={16}
                            color="#c9a96e"
                          />
                          <Text className="text-white font-bold text-sm ml-2">
                            Pay with QR Ph
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                  )}
                </View>
              );
            })
          )}

          {/* CONTACT CARD */}
          {incidents.length > 0 && (
            <View className="bg-white rounded-2xl p-4 border border-[#1a4a35]/10 items-center">
              <Text className="text-[#1a4a35]/60 text-xs text-center leading-5">
                Questions about your damage fee? Please contact the front desk
                or pay in cash.
              </Text>

              <TouchableOpacity
                onPress={callFrontDesk}
                activeOpacity={0.85}
                className="flex-row items-center justify-center border border-[#1a4a35]/20 rounded-xl px-6 py-3 mt-3"
              >
                <Ionicons name="call-outline" size={16} color="#1a4a35" />
                <Text className="text-[#1a4a35] font-bold text-sm ml-2">
                  Call {FRONT_DESK_PHONE}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      )}

      {/* ===================== PHOTO VIEWER ===================== */}
      <Modal
        visible={!!viewer}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setViewer(null)}
      >
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.95)" }}>
          <StatusBar barStyle="light-content" />

          {viewer && (
            <FlatList
              data={viewer.urls}
              keyExtractor={(_, i) => String(i)}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              initialScrollIndex={viewer.index}
              getItemLayout={(_, i) => ({
                length: SCREEN_W,
                offset: SCREEN_W * i,
                index: i,
              })}
              onMomentumScrollEnd={(e) => {
                const i = Math.round(e.nativeEvent.contentOffset.x / SCREEN_W);
                setViewer((v) => (v && v.index !== i ? { ...v, index: i } : v));
              }}
              renderItem={({ item }) => (
                <View
                  style={{
                    width: SCREEN_W,
                    height: SCREEN_H,
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  <Image
                    source={{ uri: item }}
                    style={{ width: SCREEN_W, height: SCREEN_H * 0.8 }}
                    resizeMode="contain"
                  />
                </View>
              )}
            />
          )}

          <TouchableOpacity
            onPress={() => setViewer(null)}
            activeOpacity={0.8}
            style={{
              position: "absolute",
              top: insets.top + 12,
              right: 20,
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: "rgba(255,255,255,0.15)",
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Ionicons name="close" size={22} color="#fff" />
          </TouchableOpacity>

          {viewer && viewer.urls.length > 1 && (
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                bottom: insets.bottom + 24,
                left: 0,
                right: 0,
                alignItems: "center",
              }}
            >
              <View
                style={{
                  backgroundColor: "rgba(255,255,255,0.15)",
                  paddingHorizontal: 14,
                  paddingVertical: 6,
                  borderRadius: 999,
                }}
              >
                <Text style={{ color: "#fff", fontSize: 12, letterSpacing: 2 }}>
                  {viewer.index + 1} / {viewer.urls.length}
                </Text>
              </View>
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
}
