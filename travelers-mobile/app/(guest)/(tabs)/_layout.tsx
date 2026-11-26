import { Tabs, useRouter, usePathname } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuthStore } from "@/store/authStore";
import { useCallback, useEffect, useRef } from "react";
import { View, ActivityIndicator, AppState } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as Notifications from "expo-notifications";
import { connectRealtime } from "@/services/realtime";
import api from "@/services/api";

export default function TabsLayout() {
  const { user, isLoaded, setInactive } = useAuthStore();
  const router = useRouter();
  const pathname = usePathname();
  const disconnectRef = useRef<(() => void) | null>(null);
  const hasNavigated = useRef(false);
  const checkingRef = useRef(false);

  useEffect(() => {
    if (!isLoaded || !user) return;

    disconnectRef.current?.();
    disconnectRef.current = null;

    console.log("📡 Connecting via WebSocket...");

    disconnectRef.current = connectRealtime(
      user.id,
      async () => {
        await setInactive(true);
      },
      async () => {
        await setInactive(false);
      }
    );

    return () => {
      disconnectRef.current?.();
      disconnectRef.current = null;
    };
  }, [isLoaded, user]);

  useEffect(() => {
    if (!isLoaded) return;

    if (!user && !hasNavigated.current) {
      hasNavigated.current = true;
      router.replace("/auth/login");
    }

    if (user) {
      hasNavigated.current = false;
    }
  }, [user, isLoaded, router]);

  // ---------------------------------------------------------
  // FORCE PAY SCREEN IF GUEST HAS UNPAID DAMAGE FEE
  // ---------------------------------------------------------
  const checkUnsettled = useCallback(async () => {
    if (!isLoaded || !user || user.role !== "guest") return;
    if (checkingRef.current) return;
    if (pathname.startsWith("/incidents/pay")) return;

    checkingRef.current = true;

    try {
      const res = await api.get("/incidents/my-unsettled");
      const list = Array.isArray(res.data) ? res.data : [];

      // only force when there is a fee the guest can actually pay
      const mustPay = list.some((i: any) => Number(i.damage_cost || 0) > 0);

      if (mustPay) {
        // replace (not push) so the guest can't stack/back out of it
        router.replace("/incidents/pay");
      }
    } catch (e) {
      console.log("unsettled check error:", e);
    } finally {
      checkingRef.current = false;
    }
  }, [isLoaded, user, pathname, router]);

  // check on mount / route change, every 10s, and when app returns to foreground
  useEffect(() => {
    checkUnsettled();

    const interval = setInterval(checkUnsettled, 10000);

    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") checkUnsettled();
    });

    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [checkUnsettled]);

  // instant switch when the backend pushes "incident_fee"
  // (sent when the front desk sets / updates the damage fee)
  useEffect(() => {
    if (!isLoaded || !user || user.role !== "guest") return;

    const handle = (n: Notifications.Notification) => {
      const type = (n.request.content.data as any)?.type;
      if (type === "incident_fee") checkUnsettled();
    };

    const received = Notifications.addNotificationReceivedListener(handle);
    const tapped = Notifications.addNotificationResponseReceivedListener((r) =>
      handle(r.notification)
    );

    return () => {
      received.remove();
      tapped.remove();
    };
  }, [isLoaded, user, checkUnsettled]);

  if (!isLoaded || !user) {
    return (
      <View className="flex-1 justify-center items-center bg-[#0d2e1f]">
        <LinearGradient
          colors={["#0d2e1f", "#1a4a35", "#0d2e1f"]}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        />
        <ActivityIndicator size="large" color="#c9a96e" />
      </View>
    );
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: { backgroundColor: "#fff", height: 70 },
        tabBarActiveTintColor: "#c9a96e",
        tabBarInactiveTintColor: "#9ca3af",
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "home" : "home-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          title: "Bookings",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "calendar" : "calendar-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "person" : "person-outline"}
              size={22}
              color={color}
            />
          ),
        }}
      />
    </Tabs>
  );
}