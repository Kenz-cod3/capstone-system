import { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Alert,
  Image,
  ScrollView,
  StatusBar,
  RefreshControl,
  TextInput,
  Modal,
  ActivityIndicator,
  Keyboard,
  Animated,
  Easing,
} from "react-native";

import { useAuthStore } from "@/store/authStore";
import { useRouter } from "expo-router";
import api from "@/services/api";

import { Ionicons, MaterialIcons, Feather } from "@expo/vector-icons";

import EditProfileModal from "../../profile/edit";

/* =========================================================
   CHANGE PASSWORD MODAL (Inline)
========================================================= */

function ChangePasswordModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  const reset = () => {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
  };

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => {
      setKeyboardVisible(true);
    });

    const hide = Keyboard.addListener("keyboardDidHide", () => {
      setKeyboardVisible(false);
    });

    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const handleClose = () => {
    reset();
    setKeyboardVisible(false);
    onClose();
  };

  const handleSave = async () => {
    if (!currentPassword) {
      Alert.alert("Error", "Please enter your current password");
      return;
    }

    if (newPassword.length < 8) {
      Alert.alert("Error", "New password must be at least 8 characters");
      return;
    }

    if (newPassword !== confirmPassword) {
      Alert.alert("Error", "Passwords do not match");
      return;
    }

    setSaving(true);

    try {
      await api.post("/change-password", {
        current_password: currentPassword,
        new_password: newPassword,
      });

      Alert.alert("Success", "Password updated successfully!");
      handleClose();
    } catch (error: any) {
      console.log("CHANGE PASSWORD ERROR:", error?.response?.data || error);
      Alert.alert(
        "Error",
        error?.response?.data?.message || "Something went wrong",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={handleClose}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: "rgba(0,0,0,0.45)",
          justifyContent: keyboardVisible ? "flex-start" : "center",
          paddingHorizontal: 24,
          paddingTop: keyboardVisible ? 135 : 0,
        }}
      >
        <View
          style={{
            backgroundColor: "#FFFDF7",
            borderRadius: 22,
            padding: 22,
            maxHeight: keyboardVisible ? 500 : 520,
          }}
        >
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
            contentContainerStyle={{ paddingBottom: 10 }}
          >
            {/* HEADER */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 18,
              }}
            >
              <View
                style={{ flexDirection: "row", alignItems: "center", flex: 1 }}
              >
                <View
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: "#EAF8F2",
                    alignItems: "center",
                    justifyContent: "center",
                    marginRight: 12,
                  }}
                >
                  <Ionicons
                    name="lock-closed-outline"
                    size={20}
                    color="#14966E"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: 17,
                      fontWeight: "800",
                      color: "#0F172A",
                    }}
                  >
                    Change Password
                  </Text>
                  <Text
                    style={{ fontSize: 10, color: "#7B8794", marginTop: 2 }}
                  >
                    Update your account password
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={handleClose}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: "#EEEAE0",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ fontSize: 18, color: "#59655F" }}>×</Text>
              </TouchableOpacity>
            </View>

            {/* CURRENT PASSWORD */}
            <View style={{ marginBottom: 14 }}>
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: "700",
                  color: "#26352F",
                  marginBottom: 6,
                }}
              >
                Current Password
              </Text>
              <TextInput
                value={currentPassword}
                onChangeText={setCurrentPassword}
                secureTextEntry
                placeholder="Enter current password"
                placeholderTextColor="#A0A7A2"
                style={{
                  backgroundColor: "#F5F1E6",
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: "#E8E4D8",
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  fontSize: 13,
                  color: "#17251F",
                }}
              />
            </View>

            {/* NEW PASSWORD */}
            <View style={{ marginBottom: 14 }}>
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: "700",
                  color: "#26352F",
                  marginBottom: 6,
                }}
              >
                New Password
              </Text>
              <TextInput
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry
                placeholder="At least 8 characters"
                placeholderTextColor="#A0A7A2"
                style={{
                  backgroundColor: "#F5F1E6",
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: "#E8E4D8",
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  fontSize: 13,
                  color: "#17251F",
                }}
              />
            </View>

            {/* CONFIRM PASSWORD */}
            <View style={{ marginBottom: 22 }}>
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: "700",
                  color: "#26352F",
                  marginBottom: 6,
                }}
              >
                Confirm New Password
              </Text>
              <TextInput
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry
                placeholder="Re-enter new password"
                placeholderTextColor="#A0A7A2"
                style={{
                  backgroundColor: "#F5F1E6",
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: "#E8E4D8",
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  fontSize: 13,
                  color: "#17251F",
                }}
              />
            </View>

            {/* BUTTONS */}
            <View style={{ flexDirection: "row", gap: 10 }}>
              <TouchableOpacity
                onPress={handleClose}
                disabled={saving}
                style={{
                  flex: 1,
                  backgroundColor: "#EEEAE0",
                  paddingVertical: 13,
                  borderRadius: 12,
                  alignItems: "center",
                }}
              >
                <Text
                  style={{ color: "#59655F", fontSize: 12, fontWeight: "700" }}
                >
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSave}
                disabled={saving}
                style={{
                  flex: 1,
                  backgroundColor: "#0B3D2E",
                  paddingVertical: 13,
                  borderRadius: 12,
                  alignItems: "center",
                }}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text
                    style={{
                      color: "#FFFFFF",
                      fontSize: 12,
                      fontWeight: "800",
                    }}
                  >
                    Save
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/* =========================================================
   HOUSEKEEPER PROFILE
========================================================= */

export default function Profile() {
  const { user, logout, updateUser } = useAuthStore();
  const router = useRouter();

  const [showEditModal, setShowEditModal] = useState(false);
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // PROFILE SUCCESS NOTIFICATION
  const [showSuccessNotification, setShowSuccessNotification] = useState(false);

  // LOGOUT STATES
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);

  // --- ENHANCED LOGOUT ANIMATIONS ---
  const spinValue = useRef(new Animated.Value(0)).current;
  const reverseSpinValue = useRef(new Animated.Value(0)).current;
  const pulseValue = useRef(new Animated.Value(0.8)).current;

  const successCircleScale = useRef(new Animated.Value(0)).current;
  const successGlowScale = useRef(new Animated.Value(0.7)).current;
  const successGlowOpacity = useRef(new Animated.Value(0)).current;
  const checkScale = useRef(new Animated.Value(0.35)).current;
  const checkOpacity = useRef(new Animated.Value(0)).current;

  /* =======================================================
     LOGOUT ANIMATION EFFECT
  ======================================================= */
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

    const spinAnimation = Animated.loop(
      Animated.timing(spinValue, {
        toValue: 1,
        duration: 1200,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );

    const reverseSpinAnimation = Animated.loop(
      Animated.timing(reverseSpinValue, {
        toValue: 1,
        duration: 1600,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );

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

  /* =======================================================
     LOGOUT HANDLERS
  ======================================================= */
  const handleLogout = () => {
    setShowLogoutModal(true);
  };

  const confirmLogout = async () => {
    try {
      setShowLogoutModal(false);
      setLogoutLoading(true);

      // Finish the signing-out animation first
      await new Promise((resolve) => setTimeout(resolve, 4000));

      // Clear authentication after animation
      await logout();

      // _layout.tsx will redirect to /auth/login
    } catch (e) {
      console.log("Logout error:", e);
      Alert.alert("Sign Out Failed", "Something went wrong. Please try again.");
    } finally {
      setLogoutLoading(false);
    }
  };

  /* =======================================================
     PROFILE UPDATE
  ======================================================= */
  const handleProfileUpdate = async (updatedUser?: any) => {
    try {
      if (updatedUser) {
        await updateUser(updatedUser);
      } else {
        const res = await api.get("/user");
        await updateUser(res.data);
      }

      setShowEditModal(false);

      setTimeout(() => {
        setShowSuccessNotification(true);
      }, 350);
    } catch (error: any) {
      console.log(
        "PROFILE UPDATE REFRESH ERROR:",
        error?.response?.data || error?.message,
      );
      setShowEditModal(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await api.get("/user");
      await updateUser(res.data);
    } catch (error: any) {
      console.log(
        "PROFILE REFRESH ERROR:",
        error?.response?.data || error?.message,
      );
    } finally {
      setRefreshing(false);
    }
  };

  /* =======================================================
     SUCCESS NOTIFICATION ANIMATION
  ======================================================= */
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

  useEffect(() => {
    if (!showSuccessNotification) return;
    const timer = setTimeout(() => {
      setShowSuccessNotification(false);
    }, 2500);
    return () => clearTimeout(timer);
  }, [showSuccessNotification]);

  /* =======================================================
     USER DATA
  ======================================================= */
  const displayName =
    `${user?.first_name || ""} ${user?.last_name || ""}`.trim() ||
    user?.name ||
    "User";

  const userEmail = user?.email || "No Email";
  const userRole = user?.role || "N/A";
  const userPhone = user?.contact_number || "No Phone Number";
  const userAddress = user?.address || "No Address";

  const userAvatar = user?.profile_image
    ? user.profile_image.startsWith("http")
      ? user.profile_image
      : `${api.defaults.baseURL?.replace("/api", "")}/storage/${user.profile_image}`
    : user?.avatar || null;

  /* =======================================================
     ROLE INFO
  ======================================================= */
  const getRoleInfo = (role: string) => {
    switch (role.toLowerCase()) {
      case "guest":
        return { color: "#14966E", bgColor: "#EAF8F2", icon: "person-outline" };
      case "housekeeper":
        return {
          color: "#14966E",
          bgColor: "#EAF8F2",
          icon: "briefcase-outline",
        };
      default:
        return { color: "#6B756F", bgColor: "#F0EEE7", icon: "person-outline" };
    }
  };

  const roleInfo = getRoleInfo(userRole);

  /* =======================================================
     DATE
  ======================================================= */
  const memberSince = user?.created_at
    ? new Date(user.created_at).toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "N/A";

  /* =======================================================
     MENU ITEM
  ======================================================= */
  const MenuItem = ({
    icon,
    title,
    subtitle,
    last = false,
    iconColor = "#53615B",
    iconBg = "#F1F3EF",
    onPress,
  }: {
    icon: React.ReactNode;
    title: string;
    subtitle?: string;
    last?: boolean;
    iconColor?: string;
    iconBg?: string;
    onPress?: () => void;
  }) => {
    return (
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={onPress}
        style={{
          flexDirection: "row",
          alignItems: "center",
          minHeight: subtitle ? 58 : 52,
          borderBottomWidth: last ? 0 : 1,
          borderBottomColor: "#ECE9E0",
        }}
      >
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: 17,
            backgroundColor: iconBg,
            alignItems: "center",
            justifyContent: "center",
            marginRight: 12,
          }}
        >
          {icon}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 12, fontWeight: "700", color: "#17251F" }}>
            {title}
          </Text>
          {subtitle && (
            <Text style={{ fontSize: 9, color: "#89928D", marginTop: 3 }}>
              {subtitle}
            </Text>
          )}
        </View>
        <Feather name="chevron-right" size={17} color="#89928D" />
      </TouchableOpacity>
    );
  };

  /* =======================================================
     RETURN
  ======================================================= */
  return (
    <View style={{ flex: 1, backgroundColor: "#F5F1E6" }}>
      <StatusBar
        barStyle="light-content"
        backgroundColor="#0B3D2E"
        translucent={false}
      />
      <ScrollView
        style={{ flex: 1, backgroundColor: "#F5F1E6" }}
        contentContainerStyle={{ paddingBottom: 30 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#14966E"
            colors={["#14966E"]}
          />
        }
      >
        {/* HEADER */}
        <View
          style={{
            backgroundColor: "#0B3D2E",
            paddingTop: 55,
            paddingHorizontal: 20,
            paddingBottom: 60,
            borderBottomLeftRadius: 25,
            borderBottomRightRadius: 25,
            position: "relative",
            overflow: "hidden",
          }}
        >
          <View style={{ alignItems: "center", marginTop: 7 }}>
            <View style={{ position: "relative" }}>
              <View
                style={{
                  width: 92,
                  height: 92,
                  borderRadius: 46,
                  borderWidth: 3,
                  borderColor: "#F8F5EA",
                  backgroundColor: "rgba(255,255,255,0.10)",
                  alignItems: "center",
                  justifyContent: "center",
                  shadowColor: "#000",
                  shadowOpacity: 0.15,
                  shadowRadius: 8,
                  shadowOffset: { width: 0, height: 4 },
                  elevation: 4,
                }}
              >
                {userAvatar ? (
                  <Image
                    source={{ uri: userAvatar }}
                    style={{ width: "100%", height: "100%", borderRadius: 46 }}
                  />
                ) : (
                  <Text
                    style={{
                      fontSize: 32,
                      fontWeight: "800",
                      color: "#FFFFFF",
                    }}
                  >
                    {displayName.charAt(0).toUpperCase()}
                  </Text>
                )}
              </View>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setShowEditModal(true)}
                style={{
                  position: "absolute",
                  right: -1,
                  bottom: -1,
                  width: 30,
                  height: 30,
                  borderRadius: 20,
                  backgroundColor: "#FFFDF7",
                  alignItems: "center",
                  justifyContent: "center",
                  borderWidth: 2,
                  borderColor: "#0B3D2E",
                  elevation: 4,
                  shadowColor: "#000",
                  shadowOpacity: 0.18,
                  shadowRadius: 4,
                  shadowOffset: { width: 0, height: 2 },
                }}
              >
                <Feather
                  name="edit-2"
                  size={13}
                  color="#0B6B4F"
                  strokeWidth={2.5}
                />
              </TouchableOpacity>
            </View>

            <Text
              style={{
                marginTop: 12,
                color: "#FFFFFF",
                fontSize: 20,
                fontWeight: "800",
                letterSpacing: -0.4,
                textAlign: "center",
                alignSelf: "center",
                width: "100%",
                flexWrap: "wrap",
              }}
            >
              {displayName}
            </Text>

            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: "#FFFDF7",
                paddingHorizontal: 13,
                paddingVertical: 6,
                borderRadius: 18,
                marginTop: 7,
              }}
            >
              <Ionicons name={roleInfo.icon as any} size={14} color="#0B6B4F" />
              <Text
                style={{
                  marginLeft: 5,
                  fontSize: 9,
                  fontWeight: "800",
                  color: "#0B6B4F",
                  letterSpacing: 0.4,
                }}
              >
                {userRole.toUpperCase()}
              </Text>
            </View>
          </View>
        </View>

        {/* CONTENT */}
        <View style={{ paddingHorizontal: 16, marginTop: -42 }}>
          {/* CONTACT INFO */}
          <View
            style={{
              backgroundColor: "#FFFDF7",
              borderRadius: 18,
              paddingHorizontal: 15,
              paddingTop: 13,
              paddingBottom: 8,
              marginBottom: 10,
              borderWidth: 1,
              borderColor: "#E8E4D8",
              shadowColor: "#0B3D2E",
              shadowOpacity: 0.07,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 3 },
              elevation: 2,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                marginBottom: 4,
              }}
            >
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: "#EAF8F2",
                  alignItems: "center",
                  justifyContent: "center",
                  marginRight: 10,
                }}
              >
                <Ionicons name="person-outline" size={17} color="#14966E" />
              </View>
              <Text
                style={{ fontSize: 14, fontWeight: "800", color: "#17251F" }}
              >
                Contact Information
              </Text>
            </View>

            {/* Email */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                minHeight: 55,
                borderBottomWidth: 1,
                borderBottomColor: "#ECE9E0",
              }}
            >
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: "#F1F3EF",
                  alignItems: "center",
                  justifyContent: "center",
                  marginRight: 10,
                }}
              >
                <MaterialIcons name="email" size={16} color="#53615B" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 9, color: "#89928D" }}>
                  Email Address
                </Text>
                <Text
                  style={{
                    fontSize: 11,
                    color: "#26352F",
                    fontWeight: "600",
                    marginTop: 3,
                    flexShrink: 1,
                    lineHeight: 16,
                  }}
                >
                  {userEmail}
                </Text>
              </View>
            </View>

            {/* Phone */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                minHeight: 55,
                borderBottomWidth: 1,
                borderBottomColor: "#ECE9E0",
              }}
            >
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: "#F1F3EF",
                  alignItems: "center",
                  justifyContent: "center",
                  marginRight: 10,
                }}
              >
                <Ionicons name="call-outline" size={16} color="#53615B" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 9, color: "#89928D" }}>
                  Phone Number
                </Text>
                <Text
                  style={{
                    fontSize: 11,
                    color: "#26352F",
                    fontWeight: "600",
                    marginTop: 3,
                  }}
                >
                  {userPhone}
                </Text>
              </View>
            </View>

            {/* Address */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                minHeight: 55,
                borderBottomWidth: 1,
                borderBottomColor: "#ECE9E0",
              }}
            >
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: "#F1F3EF",
                  alignItems: "center",
                  justifyContent: "center",
                  marginRight: 10,
                }}
              >
                <Ionicons name="location-outline" size={16} color="#53615B" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 9, color: "#89928D" }}>Address</Text>
                <Text
                  style={{
                    fontSize: 11,
                    color: "#26352F",
                    fontWeight: "600",
                    marginTop: 3,
                    flexShrink: 1,
                    lineHeight: 16,
                  }}
                >
                  {userAddress}
                </Text>
              </View>
            </View>

            {/* Member Since */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                minHeight: 55,
              }}
            >
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: "#F1F3EF",
                  alignItems: "center",
                  justifyContent: "center",
                  marginRight: 10,
                }}
              >
                <Ionicons name="calendar-outline" size={16} color="#53615B" />
              </View>
              <View>
                <Text style={{ fontSize: 9, color: "#89928D" }}>
                  Member Since
                </Text>
                <Text
                  style={{
                    fontSize: 11,
                    color: "#26352F",
                    fontWeight: "600",
                    marginTop: 3,
                  }}
                >
                  {memberSince}
                </Text>
              </View>
            </View>
          </View>

          {/* ACCOUNT SETTINGS */}
          <View
            style={{
              backgroundColor: "#FFFDF7",
              borderRadius: 18,
              paddingHorizontal: 15,
              paddingTop: 13,
              paddingBottom: 5,
              marginBottom: 10,
              borderWidth: 1,
              borderColor: "#E8E4D8",
              shadowColor: "#0B3D2E",
              shadowOpacity: 0.06,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 3 },
              elevation: 2,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                marginBottom: 2,
              }}
            >
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: "#EAF8F2",
                  alignItems: "center",
                  justifyContent: "center",
                  marginRight: 10,
                }}
              >
                <Ionicons name="settings-outline" size={17} color="#14966E" />
              </View>
              <Text
                style={{ fontSize: 14, fontWeight: "800", color: "#17251F" }}
              >
                Account Settings
              </Text>
            </View>

            <MenuItem
              title="Edit Profile"
              subtitle="Update your personal information"
              onPress={() => setShowEditModal(true)}
              icon={
                <Ionicons name="person-outline" size={16} color="#14966E" />
              }
              iconColor="#14966E"
              iconBg="#EAF8F2"
            />

            <MenuItem
              title="Change Password"
              subtitle="Update your password"
              onPress={() => setShowChangePasswordModal(true)}
              icon={
                <Ionicons
                  name="lock-closed-outline"
                  size={16}
                  color="#53615B"
                />
              }
            />
          </View>

          {/* LOGOUT BUTTON */}
          <TouchableOpacity
            onPress={handleLogout}
            activeOpacity={0.85}
            style={{
              height: 46,
              borderRadius: 14,
              backgroundColor: "#FFF0EE",
              borderWidth: 1,
              borderColor: "#E89B91",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              marginTop: 1,
              marginBottom: 8,
            }}
          >
            <MaterialIcons name="logout" size={18} color="#DC2626" />
            <Text
              style={{
                color: "#DC2626",
                fontSize: 12,
                fontWeight: "800",
                marginLeft: 7,
              }}
            >
              Logout
            </Text>
          </TouchableOpacity>

          {/* VERSION */}
          <Text
            style={{
              textAlign: "center",
              color: "#A0A7A2",
              fontSize: 9,
              marginTop: 2,
            }}
          >
            Version 1.0.0
          </Text>
        </View>
      </ScrollView>

      {/* EDIT PROFILE MODAL */}
      <EditProfileModal
        visible={showEditModal}
        onClose={() => setShowEditModal(false)}
        onUpdate={handleProfileUpdate}
        user={user}
      />

      {/* CHANGE PASSWORD MODAL */}
      <ChangePasswordModal
        visible={showChangePasswordModal}
        onClose={() => setShowChangePasswordModal(false)}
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
            backgroundColor: "rgba(13, 30, 23, 0.6)",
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
                  borderTopColor: "#c9a96e",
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
                  borderBottomColor: "#1A4A35",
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

      {/* SUCCESS NOTIFICATION MODAL */}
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
                textAlign: "center",
              }}
            >
              Profile Updated!
            </Text>
            <Text
              style={{
                color: "rgba(26,74,53,0.68)",
                fontSize: 15,
                lineHeight: 24,
                textAlign: "center",
                fontWeight: "500",
              }}
            >
              Your profile information has been successfully updated.
            </Text>
          </View>
        </View>
      </Modal>
    </View>
  );
}
