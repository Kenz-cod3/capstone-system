import { useState, useCallback, useRef, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Alert,
  StatusBar,
  ScrollView,
  RefreshControl,
  Animated,
  Easing,
  Modal,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import api from "@/services/api";
import { useAuthStore } from "@/store/authStore";
import EditProfileModal from "../../profile/edit";

import PageLoader from "@/components/PageLoader";

const BASE_URL = api.defaults.baseURL?.replace("/api", "") || "";

export default function Profile() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showSuccessNotification, setShowSuccessNotification] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);

  // --- ENHANCED LOGOUT ANIMATIONS ---
  const spinValue = useRef(new Animated.Value(0)).current;
  const reverseSpinValue = useRef(new Animated.Value(0)).current;
  const pulseValue = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    if (!logoutLoading) {
      spinValue.stopAnimation();
      reverseSpinValue.stopAnimation();
      pulseValue.stopAnimation();
      spinValue.setValue(0);
      reverseSpinValue.setValue(0);
      pulseValue.setValue(0.8);
      return;
    }

    // Continuous rotation
    const spinAnimation = Animated.loop(
      Animated.timing(spinValue, {
        toValue: 1,
        duration: 1200,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );

    // Reverse rotation for the inner ring
    const reverseSpinAnimation = Animated.loop(
      Animated.timing(reverseSpinValue, {
        toValue: 1,
        duration: 1600,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );

    // Pulsing glow effect
    const pulseAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseValue, {
          toValue: 1.1,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseValue, {
          toValue: 0.8,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );

    spinAnimation.start();
    reverseSpinAnimation.start();
    pulseAnimation.start();

    return () => {
      spinAnimation.stop();
      reverseSpinAnimation.stop();
      pulseAnimation.stop();
    };
  }, [logoutLoading]);

  const spin = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  const reverseSpin = reverseSpinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ["360deg", "0deg"],
  });

  const notificationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!showSuccessNotification) return;

    notificationTimer.current = setTimeout(() => {
      setShowSuccessNotification(false);
    }, 3000);

    return () => {
      if (notificationTimer.current) {
        clearTimeout(notificationTimer.current);
      }
    };
  }, [showSuccessNotification]);

  // Success animation
  const successCircleScale = useRef(new Animated.Value(0)).current;
  const successGlowScale = useRef(new Animated.Value(0.7)).current;
  const successGlowOpacity = useRef(new Animated.Value(0)).current;
  const checkScale = useRef(new Animated.Value(0.35)).current;
  const checkOpacity = useRef(new Animated.Value(0)).current;
  const [refreshKey, setRefreshKey] = useState(0);
  const router = useRouter();
  const { logout, updateUser } = useAuthStore();
  const insets = useSafeAreaInsets();
  const isFirstLoad = useRef(true);

  useFocusEffect(
    useCallback(() => {
      if (isFirstLoad.current) {
        fetchUser(false);
        isFirstLoad.current = false;
      }
    }, []),
  );

  useEffect(() => {
    if (!showSuccessNotification) return;

    successCircleScale.setValue(0);
    successGlowScale.setValue(0.7);
    successGlowOpacity.setValue(0.55);
    checkScale.setValue(0.35);
    checkOpacity.setValue(0);

    Animated.parallel([
      Animated.spring(successCircleScale, {
        toValue: 1,
        friction: 5,
        tension: 90,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.timing(successGlowScale, {
          toValue: 1.35,
          duration: 650,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(successGlowOpacity, {
          toValue: 0,
          duration: 350,
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.delay(180),
        Animated.parallel([
          Animated.spring(checkScale, {
            toValue: 1,
            friction: 4,
            tension: 120,
            useNativeDriver: true,
          }),
          Animated.timing(checkOpacity, {
            toValue: 1,
            duration: 220,
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]).start();
  }, [showSuccessNotification]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchUser(true);
    setRefreshing(false);
  }, []);

  const fetchUser = async (showLoading: boolean = false) => {
    try {
      if (showLoading) {
        setLoading(true);
      }
      const res = await api.get("/user");
      setUser(res.data);
    } catch (err) {
      console.log("PROFILE ERROR:", err);
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  };

  const formatPHNumber = (num?: string) => {
    if (!num) return "N/A";
    const clean = num.replace(/\D/g, "");
    if (clean.length !== 11 || !clean.startsWith("09")) {
      return num;
    }
    const formatted = clean.replace(/^0/, "+63");
    return formatted.replace(/(\+63)(\d{3})(\d{3})(\d{4})/, "$1 $2 $3 $4");
  };

  const handleLogout = () => {
    setShowLogoutModal(true);
  };

  const confirmLogout = async () => {
    try {
      setShowLogoutModal(false);
      setLogoutLoading(true);

      await Promise.all([
        logout(),
        new Promise((resolve) => setTimeout(resolve, 4000)),
      ]);
    } catch (e) {
      console.log("Logout error:", e);
      Alert.alert("Sign Out Failed", "Something went wrong. Please try again.");
    } finally {
      setLogoutLoading(false);
    }
  };

  const formatMemberSince = (date?: string) => {
    if (!date) return "N/A";
    const parsedDate = new Date(date);
    if (isNaN(parsedDate.getTime())) return "N/A";
    return parsedDate.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  const handleProfileUpdate = async (updatedUser?: any) => {
    try {
      const res = await api.get("/user");
      setUser(res.data);
      await updateUser(res.data);
    } catch (error) {
      console.log("Failed to refresh profile:", error);
      if (updatedUser) {
        setUser(updatedUser);
        await updateUser(updatedUser);
      }
    }
    setShowEditModal(false);
    setTimeout(() => {
      setShowSuccessNotification(true);
    }, 350);
  };

  if (loading && !user) {
    return (
      <View style={{ flex: 1, backgroundColor: "#faf8f3" }}>
        <StatusBar
          barStyle="dark-content"
          backgroundColor="transparent"
          translucent
        />
        <PageLoader
          label="Loading profile..."
          size={120}
          backgroundColor="#faf8f3"
        />
      </View>
    );
  }

  if (!user) {
    return (
      <View className="flex-1 justify-center items-center bg-[#faf8f3]">
        <Text className="text-[#1a4a35]/50" style={{ fontFamily: "Georgia" }}>
          No user data
        </Text>
      </View>
    );
  }

  const fullName =
    user.name || `${user.first_name || ""} ${user.last_name || ""}`.trim();
  const firstLetter = fullName?.charAt(0) || user.first_name?.charAt(0) || "?";
  const role = user?.role
    ? user.role.charAt(0).toUpperCase() + user.role.slice(1)
    : "Guest";

  return (
    <>
      <View className="flex-1 bg-[#faf8f3]">
        <StatusBar barStyle="light-content" translucent />

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 48 + insets.bottom }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#c9a96e"
              colors={["#c9a96e"]}
            />
          }
        >
          {/* ── HERO HEADER ── */}
          <LinearGradient
            colors={["#0d2e1f", "#1a4a35"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              paddingTop: insets.top + 16,
              paddingBottom: 72,
              paddingHorizontal: 24,
            }}
          >
            <View
              className="absolute rounded-full border border-white/5"
              style={{ width: 260, height: 260, top: -60, right: -60 }}
            />
            <View
              className="absolute rounded-full border border-white/5"
              style={{ width: 160, height: 160, top: -10, right: -10 }}
            />

            <View className="flex-row justify-between items-center mb-8">
              <View className="w-8 h-8 rounded-full bg-[#c9a96e]/20 border border-[#c9a96e]/40 justify-center items-center">
                <Text
                  className="text-[#c9a96e] text-xs font-bold"
                  style={{ fontFamily: "Georgia" }}
                >
                  {user?.first_name?.trim()?.charAt(0)?.toUpperCase() || "G"}
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => setShowEditModal(true)}
                activeOpacity={0.7}
                className="w-9 h-9 rounded-full bg-white/10 border border-white/10 justify-center items-center"
              >
                <Ionicons name="create-outline" size={16} color="#fff" />
              </TouchableOpacity>
            </View>

            <Text className="text-[#c9a96e] text-[10px] tracking-[4px] uppercase mb-2">
              Guest Profile
            </Text>
            <Text
              className="text-white text-3xl mb-1"
              style={{ fontFamily: "Georgia" }}
            >
              {fullName || "No Name"}
            </Text>
            <Text
              className="text-white/40 text-sm"
              style={{ fontFamily: "Georgia", fontStyle: "italic" }}
            >
              {role}
            </Text>
          </LinearGradient>

          {/* ── AVATAR ── */}
          <View className="items-center" style={{ marginTop: -52 }}>
            {user.profile_image ? (
              <Image
                source={{ uri: `${BASE_URL}/storage/${user.profile_image}` }}
                className="w-28 h-28 rounded-full border-4 border-[#faf8f3]"
              />
            ) : (
              <View className="w-28 h-28 rounded-full bg-[#1a4a35] border-4 border-[#faf8f3] justify-center items-center">
                <Text
                  className="text-white text-5xl"
                  style={{ fontFamily: "Georgia" }}
                >
                  {firstLetter}
                </Text>
              </View>
            )}
            <View
              className="absolute rounded-full border border-[#c9a96e]/40"
              style={{ width: 120, height: 120 }}
            />
          </View>

          {/* ── CONTACT INFORMATION ── */}
          <View className="px-6 mt-8">
            <View
              style={{
                backgroundColor: "#FFFDF8",
                borderRadius: 22,
                borderWidth: 1,
                borderColor: "#E9E5DA",
                overflow: "hidden",
                shadowColor: "#1A4A35",
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.09,
                shadowRadius: 6,
                elevation: 3,
              }}
            >
              <View className="flex-row items-center px-5 pt-5 pb-3">
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: "#E5F3EC",
                    alignItems: "center",
                    justifyContent: "center",
                    marginRight: 12,
                  }}
                >
                  <Ionicons name="person-outline" size={21} color="#399B7C" />
                </View>
                <Text className="text-[#1A4A35] text-base font-bold">
                  Contact Information
                </Text>
              </View>

              <InfoRow
                icon="mail"
                label="Email Address"
                value={user.email || "N/A"}
                isLast={false}
              />
              <InfoRow
                icon="call-outline"
                label="Phone Number"
                value={formatPHNumber(user.contact_number)}
                isLast={false}
              />
              <InfoRow
                icon="location-outline"
                label="Address"
                value={user.address || "N/A"}
                isLast={false}
              />
              <InfoRow
                icon="calendar-outline"
                label="Member Since"
                value={formatMemberSince(user.created_at)}
                isLast={true}
              />
            </View>
          </View>

          {/* ── ACCOUNT SETTINGS ── */}
          <View className="px-6 mt-5">
            <View
              style={{
                backgroundColor: "#FFFDF8",
                borderRadius: 22,
                borderWidth: 1,
                borderColor: "#E9E5DA",
                overflow: "hidden",
                shadowColor: "#1A4A35",
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.09,
                shadowRadius: 6,
                elevation: 3,
              }}
            >
              <View className="flex-row items-center px-5 pt-5 pb-3">
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: "#E5F3EC",
                    alignItems: "center",
                    justifyContent: "center",
                    marginRight: 12,
                  }}
                >
                  <Ionicons name="settings-outline" size={21} color="#399B7C" />
                </View>
                <Text className="text-[#1A4A35] text-base font-bold">
                  Account Settings
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => setShowEditModal(true)}
                activeOpacity={0.75}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingHorizontal: 18,
                  paddingVertical: 15,
                  marginHorizontal: 5,
                }}
              >
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: "#F0F2EC",
                    alignItems: "center",
                    justifyContent: "center",
                    marginRight: 14,
                  }}
                >
                  <Ionicons name="person-outline" size={19} color="#64746B" />
                </View>
                <View className="flex-1">
                  <Text className="text-[#263B31] text-sm font-bold">
                    Edit Profile
                  </Text>
                  <Text className="text-[#89938D] text-xs mt-1">
                    Update your personal information
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={19} color="#89938D" />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setShowEditModal(true)}
                activeOpacity={0.75}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingHorizontal: 18,
                  paddingVertical: 15,
                  marginHorizontal: 5,
                  borderTopWidth: 1,
                  borderTopColor: "#EAE7DE",
                }}
              >
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: "#F0F2EC",
                    alignItems: "center",
                    justifyContent: "center",
                    marginRight: 14,
                  }}
                >
                  <Ionicons
                    name="lock-closed-outline"
                    size={19}
                    color="#64746B"
                  />
                </View>
                <View className="flex-1">
                  <Text className="text-[#263B31] text-sm font-bold">
                    Change Password
                  </Text>
                  <Text className="text-[#8A938C] text-xs mt-1">
                    Update your password
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={19} color="#89938D" />
              </TouchableOpacity>
            </View>
          </View>

          {/* ── PROFILE REMINDER + SIGN OUT ── */}
          <View className="px-6 mt-6">
            <View
              style={{
                backgroundColor: "transparent",
                borderRadius: 14,
                borderWidth: 1,
                borderColor: "#DEDCD3",
                padding: 12,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  paddingHorizontal: 2,
                  paddingTop: 4,
                  paddingBottom: 12,
                }}
              >
                <View
                  style={{ width: 32, alignItems: "center", marginRight: 10 }}
                >
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={23}
                    color="#557D67"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      color: "#1A4A35",
                      fontSize: 13,
                      fontWeight: "700",
                      marginBottom: 3,
                    }}
                  >
                    Keep Your Information Updated
                  </Text>
                  <Text
                    style={{ color: "#69766D", fontSize: 11, lineHeight: 16 }}
                  >
                    Make sure your profile details are accurate and up to date.
                    This helps our front desk assist you quickly and smoothly
                    during check-in.
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={handleLogout}
                activeOpacity={0.85}
                style={{
                  backgroundColor: "#FFF0F0",
                  borderRadius: 13,
                  minHeight: 50,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 9,
                }}
              >
                <Ionicons name="log-out-outline" size={17} color="#B91C1C" />
                <Text
                  style={{
                    color: "#B91C1C",
                    fontSize: 13,
                    fontWeight: "600",
                    letterSpacing: 1,
                  }}
                >
                  SIGN OUT
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* ── FOOTER ── */}
          <View className="items-center mt-10">
            <View className="flex-row items-center gap-2 mb-2">
              <View className="w-1 h-1 rounded-full bg-[#c9a96e]" />
              <Text
                className="text-[#1a4a35]/30 text-xs tracking-widest uppercase"
                style={{ fontFamily: "Georgia", fontStyle: "italic" }}
              >
                Lyn Enia's Travelers' Inn
              </Text>
              <View className="w-1 h-1 rounded-full bg-[#c9a96e]" />
            </View>
            <Text className="text-[#1a4a35]/20 text-[10px] tracking-wide">
              Version 1.0.0
            </Text>
          </View>
        </ScrollView>
      </View>

      <EditProfileModal
        visible={showEditModal}
        onClose={() => setShowEditModal(false)}
        onUpdate={handleProfileUpdate}
        user={user}
      />

      {/* ── MINIMAL SIGN OUT MODAL ── */}
      <Modal
        visible={showLogoutModal}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {
          if (!logoutLoading) setShowLogoutModal(false);
        }}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(13, 30, 23, 0.45)",
            justifyContent: "center",
            alignItems: "center",
            paddingHorizontal: 28,
          }}
        >
          <View
            style={{
              width: "100%",
              maxWidth: 340,
              backgroundColor: "#FAF8F3",
              borderRadius: 18,
              padding: 22,
              borderWidth: 1,
              borderColor: "#E9E5DA",
            }}
          >
            <Text
              style={{
                color: "#1A4A35",
                fontSize: 19,
                fontWeight: "700",
                marginBottom: 8,
              }}
            >
              Sign Out?
            </Text>
            <Text
              style={{
                color: "#778078",
                fontSize: 13,
                lineHeight: 20,
                marginBottom: 22,
              }}
            >
              Are you sure you want to sign out of your account?
            </Text>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "flex-end",
                alignItems: "center",
                gap: 10,
              }}
            >
              <TouchableOpacity
                onPress={() => setShowLogoutModal(false)}
                disabled={logoutLoading}
                activeOpacity={0.7}
                style={{
                  paddingHorizontal: 18,
                  height: 42,
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{ color: "#64746B", fontSize: 13, fontWeight: "600" }}
                >
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={confirmLogout}
                disabled={logoutLoading}
                activeOpacity={0.8}
                style={{
                  backgroundColor: "#FFF0F0",
                  borderRadius: 10,
                  paddingHorizontal: 18,
                  height: 42,
                  minWidth: 105,
                  alignItems: "center",
                  justifyContent: "center",
                  flexDirection: "row",
                  gap: 7,
                }}
              >
                <Text
                  style={{ color: "#B91C1C", fontSize: 12, fontWeight: "700" }}
                >
                  Sign Out
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── ENHANCED LOGOUT LOADER ── */}
      <Modal
        visible={logoutLoading}
        transparent
        animationType="fade"
        statusBarTranslucent
      >
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            backgroundColor: "rgba(13, 30, 23, 0.6)", // Darker overlay for focus
          }}
        >
          <View
            style={{
              width: 140,
              height: 140,
              backgroundColor: "#FAF8F3",
              borderRadius: 24,
              justifyContent: "center",
              alignItems: "center",
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 10 },
              shadowOpacity: 0.2,
              shadowRadius: 20,
              elevation: 10,
            }}
          >
            {/* Dual Ring Spinner Container */}
            <View
              style={{
                width: 64,
                height: 64,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {/* Outer Ring (Gold) */}
              <Animated.View
                style={{
                  position: "absolute",
                  width: 60,
                  height: 60,
                  borderRadius: 30,
                  borderWidth: 3,
                  borderColor: "transparent",
                  borderTopColor: "#c9a96e", // Gold accent
                  borderRightColor: "#c9a96e",
                  transform: [{ rotate: spin }],
                }}
              />

              {/* Inner Ring (Forest Green) */}
              <Animated.View
                style={{
                  position: "absolute",
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  borderWidth: 3,
                  borderColor: "transparent",
                  borderBottomColor: "#1A4A35", // Forest Green
                  borderLeftColor: "#1A4A35",
                  transform: [{ rotate: reverseSpin }],
                }}
              />

              {/* Pulsing Center Dot */}
              <Animated.View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: "#1A4A35",
                  opacity: pulseValue,
                  transform: [{ scale: pulseValue }],
                }}
              />
            </View>

            {/* Text */}
            <Text
              style={{
                color: "#1A4A35",
                fontFamily: "Georgia",
                fontSize: 14,
                fontWeight: "600",
                marginTop: 20,
                letterSpacing: 0.5,
              }}
            >
              Signing Out...
            </Text>

            {/* Subtle Gold Underline */}
            <View
              style={{
                width: 30,
                height: 2,
                backgroundColor: "#c9a96e",
                borderRadius: 1,
                marginTop: 8,
                opacity: 0.8,
              }}
            />
          </View>
        </View>
      </Modal>

      <Modal
        visible={showSuccessNotification}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setShowSuccessNotification(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(13, 30, 23, 0.58)",
            justifyContent: "center",
            alignItems: "center",
            paddingHorizontal: 26,
          }}
        >
          <View
            style={{
              width: "100%",
              maxWidth: 360,
              backgroundColor: "#FAF8F3",
              borderRadius: 26,
              padding: 25,
              alignItems: "center",
            }}
          >
            <View
              style={{
                width: 104,
                height: 104,
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 22,
              }}
            >
              <Animated.View
                style={{
                  position: "absolute",
                  width: 92,
                  height: 92,
                  borderRadius: 46,
                  backgroundColor: "rgba(119,190,150,0.28)",
                  opacity: successGlowOpacity,
                  transform: [{ scale: successGlowScale }],
                }}
              />
              <Animated.View
                style={{
                  width: 82,
                  height: 82,
                  borderRadius: 41,
                  backgroundColor: "#DDF1E4",
                  borderWidth: 1,
                  borderColor: "#B9DEC7",
                  justifyContent: "center",
                  alignItems: "center",
                  transform: [{ scale: successCircleScale }],
                }}
              >
                <Animated.View
                  style={{
                    opacity: checkOpacity,
                    transform: [{ scale: checkScale }],
                  }}
                >
                  <Ionicons name="checkmark" size={45} color="#1A6B45" />
                </Animated.View>
              </Animated.View>
            </View>

            <Text
              style={{
                color: "#1A4A35",
                fontFamily: "Georgia",
                fontSize: 23,
                fontWeight: "700",
                marginBottom: 9,
              }}
            >
              Profile Updated!
            </Text>
            <Text
              style={{
                color: "rgba(26,74,53,0.68)",
                fontSize: 14,
                lineHeight: 21,
                textAlign: "center",
                marginBottom: 25,
              }}
            >
              Your profile information has been successfully updated.
            </Text>
          </View>
        </View>
      </Modal>
    </>
  );
}

const InfoRow = ({
  icon,
  label,
  value,
  isLast,
}: {
  icon: string;
  label: string;
  value: string;
  isLast: boolean;
}) => (
  <View
    style={{
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 18,
      paddingVertical: 13,
      marginHorizontal: 5,
      borderBottomWidth: isLast ? 0 : 1,
      borderBottomColor: "#EAE7DE",
    }}
  >
    <View
      style={{
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: "#F0F2EC",
        justifyContent: "center",
        alignItems: "center",
        marginRight: 12,
      }}
    >
      <Ionicons name={icon as any} size={18} color="#64746B" />
    </View>
    <View style={{ flex: 1 }}>
      <Text style={{ color: "#929991", fontSize: 11, marginBottom: 4 }}>
        {label}
      </Text>
      <Text style={{ color: "#263B31", fontSize: 13, fontWeight: "600" }}>
        {value}
      </Text>
    </View>
  </View>
);
