import { useEffect, useState } from "react";

import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  Image,
  ActivityIndicator,
  ScrollView,
  Dimensions,
  Modal,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { BlurView } from "expo-blur";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import api from "@/services/api";

const { height } = Dimensions.get("window");

const BASE_URL = api.defaults.baseURL?.replace("/api", "") || "";

interface EditProfileModalProps {
  visible: boolean;
  onClose: () => void;
  onUpdate: (user?: any) => void;
  user: any;
}

/* =====================================================
   INPUT COMPONENT
===================================================== */

const Input = ({
  label,
  value,
  onChange,
  secure = false,
  icon,
  editable = true,
}: any) => (
  <View style={{ marginBottom: 17 }}>
    <Text
      style={{
        color: "#718078",
        fontSize: 12,
        fontWeight: "600",
        marginBottom: 8,
        marginLeft: 3,
      }}
    >
      {label}
    </Text>

    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: editable ? "#FFFDF8" : "#F0F0E9",
        borderRadius: 15,
        borderWidth: 1,
        borderColor: "#E7E8DE",
        paddingHorizontal: 14,
        minHeight: 54,
        opacity: editable ? 1 : 0.75,
      }}
    >
      {icon && (
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 16,
            backgroundColor: "#E5F3EC",
            justifyContent: "center",
            alignItems: "center",
            marginRight: 11,
          }}
        >
          <Ionicons name={icon} size={17} color="#399B7C" />
        </View>
      )}

      <TextInput
        value={value}
        onChangeText={onChange}
        secureTextEntry={secure}
        placeholderTextColor="#A5ADA6"
        editable={editable}
        style={{
          flex: 1,
          color: "#263B31",
          fontSize: 14,
          paddingVertical: 14,
          fontFamily: "System",
        }}
      />
    </View>
  </View>
);

/* =====================================================
   EDIT PROFILE MODAL (HALF SCREEN)
===================================================== */

export default function EditProfileModal({
  visible,
  onClose,
  onUpdate,
  user,
}: EditProfileModalProps) {
  const insets = useSafeAreaInsets();
  const [saving, setSaving] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPasswordFields, setShowPasswordFields] = useState(false);

  const [image, setImage] = useState<any>(null);
  const [imageUri, setImageUri] = useState<string | null>(null);

  const [keyboardVisible, setKeyboardVisible] = useState(false);

  /* =====================================================
     LOAD USER DATA
  ===================================================== */

  useEffect(() => {
    if (user && visible) {
      setFirstName(user.first_name || "");
      setLastName(user.last_name || "");
      setPhone(user.contact_number || "");
      setEmail(user.email || "");
      setAddress(user.address || "");

      setImageUri(
        user.profile_image ? `${BASE_URL}/storage/${user.profile_image}` : null,
      );
    }
  }, [user, visible]);

  /* =====================================================
     KEYBOARD LISTENER
  ===================================================== */

  useEffect(() => {
    const showSubscription = Keyboard.addListener("keyboardDidShow", () =>
      setKeyboardVisible(true),
    );

    const hideSubscription = Keyboard.addListener("keyboardDidHide", () =>
      setKeyboardVisible(false),
    );

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  /* =====================================================
     PICK PROFILE IMAGE
  ===================================================== */

  const pickImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert(
        "Permission Required",
        "Please allow access to your photo library",
      );

      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.5,
      allowsEditing: true,
      aspect: [1, 1],
      selectionLimit: 1,
    });

    if (!result.canceled && result.assets?.length > 0) {
      setImage(result.assets[0]);
      setImageUri(result.assets[0].uri);
    }
  };

  /* =====================================================
     SAVE PROFILE
  ===================================================== */

  const handleSave = async () => {
    if (!firstName.trim()) {
      Alert.alert("Error", "First name is required");
      return;
    }

    if (!lastName.trim()) {
      Alert.alert("Error", "Last name is required");
      return;
    }

    if (newPassword && newPassword !== confirmPassword) {
      Alert.alert("Error", "Passwords do not match");
      return;
    }

    if (newPassword && newPassword.length < 8) {
      Alert.alert("Error", "Password must be at least 8 characters");
      return;
    }

    setSaving(true);

    try {
      const formData = new FormData();

      formData.append("_method", "PUT");

      formData.append("first_name", firstName);
      formData.append("last_name", lastName);
      formData.append("contact_number", phone);
      formData.append("address", address);

      if (newPassword) {
        formData.append("password", newPassword);
        formData.append("password_confirmation", confirmPassword);
      }

      if (image) {
        formData.append("profile_image", {
          uri: image.uri,
          name: "profile.jpg",
          type: "image/jpeg",
        } as any);
      }

      const res = await api.post(`/users/${user.id}`, formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      console.log("UPDATED:", res.data);

      Keyboard.dismiss();
      onUpdate(res.data.data);
    } catch (error: any) {
      console.log("SAVE ERROR:", error.response?.data || error);

      Alert.alert(
        "Error",
        error.response?.data?.message || "Something went wrong",
      );
    } finally {
      setSaving(false);
    }
  };

  /* =====================================================
     RENDER — HALF SCREEN BOTTOM SHEET
  ===================================================== */

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
      statusBarTranslucent={true}
    >
      <StatusBar
        barStyle="light-content"
        translucent
        backgroundColor="transparent"
      />

      {/* ── BACKDROP ── */}
      <View className="flex-1 bg-black/50 justify-end">
        {/* ── BLUR EFFECT ── */}
        <BlurView
          intensity={20}
          tint="dark"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
          }}
        />

        {/* ── BOTTOM SHEET — HALF SCREEN ── */}
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={0}
        >
          <View
            className="bg-[#faf8f3] rounded-t-[30px] overflow-hidden"
            style={{
              maxHeight: height * 0.85,
              paddingBottom: keyboardVisible ? 0 : insets.bottom + 10,
            }}
          >
            {/* ── DRAG HANDLE ── */}
            <View
              style={{
                width: 44,
                height: 5,
                borderRadius: 3,
                backgroundColor: "rgba(26,74,53,0.2)",
                alignSelf: "center",
                marginTop: 12,
                marginBottom: 8,
              }}
            />

            {/* ── ENHANCED HEADER ── */}
            <View
              style={{
                paddingHorizontal: 24,
                paddingBottom: 17,
                borderBottomWidth: 1,
                borderBottomColor: "#E9E5DA",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <View className="flex-row items-center flex-1">
                <View
                  style={{
                    width: 43,
                    height: 43,
                    borderRadius: 15,
                    backgroundColor: "#E5F3EC",
                    justifyContent: "center",
                    alignItems: "center",
                    marginRight: 12,
                  }}
                >
                  <Ionicons name="person-outline" size={21} color="#399B7C" />
                </View>

                <View className="flex-1">
                  <Text
                    style={{
                      color: "#1A4A35",
                      fontSize: 20,
                      fontWeight: "700",
                      fontFamily: "Georgia",
                    }}
                  >
                    Edit Profile
                  </Text>

                  <Text
                    style={{
                      color: "#89938D",
                      fontSize: 11,
                      marginTop: 3,
                    }}
                  >
                    Manage your personal information
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={onClose}
                activeOpacity={0.7}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor: "#F0F2EC",
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                <Ionicons name="close" size={19} color="#1A4A35" />
              </TouchableOpacity>
            </View>

            {/* ── SCROLLABLE FORM ── */}
            <ScrollView
              className="px-6"
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="always"
              keyboardDismissMode="none"
              contentContainerStyle={{
                paddingTop: 20,
                paddingBottom: keyboardVisible ? 300 : 20,
              }}
            >
              {/* ── AVATAR ── */}
              <View className="items-center mb-6">
                <TouchableOpacity
                  onPress={pickImage}
                  activeOpacity={0.85}
                  className="relative"
                >
                  <View className="w-24 h-24 rounded-full bg-[#1a4a35]/10 justify-center items-center border-2 border-[#c9a96e] overflow-hidden">
                    {imageUri ? (
                      <Image
                        source={{ uri: imageUri }}
                        className="w-full h-full"
                      />
                    ) : (
                      <Text
                        className="text-3xl font-bold text-[#1a4a35]"
                        style={{ fontFamily: "Georgia" }}
                      >
                        {firstName?.charAt(0)?.toUpperCase() || "U"}
                      </Text>
                    )}
                  </View>

                  <View className="absolute bottom-0 right-0 bg-[#1a4a35] w-8 h-8 rounded-full justify-center items-center border-2 border-[#faf8f3]">
                    <Ionicons name="camera" size={14} color="#c9a96e" />
                  </View>
                </TouchableOpacity>
                <Text
                  style={{
                    color: "#399B7C",
                    fontSize: 12,
                    fontWeight: "600",
                    marginTop: 10,
                  }}
                >
                  Change Profile Photo
                </Text>
              </View>

              {/* ── FORM FIELDS ── */}
              <Input
                label="First Name"
                value={firstName}
                onChange={setFirstName}
                icon="person-outline"
              />

              <Input
                label="Last Name"
                value={lastName}
                onChange={setLastName}
                icon="person-outline"
              />

              <Input
                label="Email Address"
                value={email}
                onChange={setEmail}
                icon="mail-outline"
                editable={false}
              />

              <Input
                label="Phone Number"
                value={phone}
                onChange={setPhone}
                icon="call-outline"
              />

              <Input
                label="Address"
                value={address}
                onChange={setAddress}
                icon="location-outline"
              />

              {/* ── CHANGE PASSWORD TOGGLE ── */}
              <TouchableOpacity
                onPress={() => setShowPasswordFields(!showPasswordFields)}
                activeOpacity={0.8}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  backgroundColor: "#FFFDF8",
                  borderWidth: 1,
                  borderColor: "#E7E8DE",
                  borderRadius: 15,
                  padding: 14,
                  marginTop: 5,
                  marginBottom: 12,
                }}
              >
                <View className="flex-row items-center flex-1">
                  <View
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 19,
                      backgroundColor: "#E5F3EC",
                      justifyContent: "center",
                      alignItems: "center",
                      marginRight: 12,
                    }}
                  >
                    <Ionicons
                      name="lock-closed-outline"
                      size={18}
                      color="#399B7C"
                    />
                  </View>

                  <View className="flex-1">
                    <Text className="text-[#1A4A35] text-sm font-bold">
                      Change Password
                    </Text>

                    <Text className="text-[#89938D] text-xs mt-1">
                      Update your account password
                    </Text>
                  </View>
                </View>

                <Ionicons
                  name={showPasswordFields ? "chevron-up" : "chevron-down"}
                  size={19}
                  color="#399B7C"
                />
              </TouchableOpacity>

              {showPasswordFields && (
                <View className="ml-4 pl-3 border-l-2 border-[#c9a96e] mt-1 mb-4">
                  <Input
                    label="New Password"
                    value={newPassword}
                    onChange={setNewPassword}
                    secure={true}
                    icon="key-outline"
                  />

                  <Input
                    label="Confirm Password"
                    value={confirmPassword}
                    onChange={setConfirmPassword}
                    secure={true}
                    icon="checkmark-circle-outline"
                  />
                </View>
              )}

              {/* ── ENHANCED ACTION BUTTONS ── */}
              <View className="flex-row gap-3 mt-5 mb-2">
                <TouchableOpacity
                  onPress={onClose}
                  disabled={saving}
                  activeOpacity={0.8}
                  style={{
                    flex: 1,
                    paddingVertical: 16,
                    borderRadius: 15,
                    backgroundColor: "#FFFDF8",
                    borderWidth: 1,
                    borderColor: "#DDE3D9",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{
                      color: "#1A4A35",
                      fontSize: 14,
                      fontWeight: "600",
                    }}
                  >
                    Cancel
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleSave}
                  disabled={saving}
                  activeOpacity={0.85}
                  style={{
                    flex: 1.4,
                    paddingVertical: 16,
                    borderRadius: 15,
                    backgroundColor: saving ? "#718B7C" : "#1A4A35",
                    alignItems: "center",
                    justifyContent: "center",
                    flexDirection: "row",
                    shadowColor: "#1A4A35",
                    shadowOffset: { width: 0, height: 4 },
                    shadowOpacity: 0.15,
                    shadowRadius: 6,
                    elevation: 3,
                  }}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color="#FAF8F3" />
                  ) : (
                    <>
                      <Ionicons
                        name="checkmark-circle-outline"
                        size={18}
                        color="#D8EDE1"
                        style={{ marginRight: 7 }}
                      />

                      <Text
                        style={{
                          color: "#FFFFFF",
                          fontSize: 14,
                          fontWeight: "700",
                        }}
                      >
                        Save Changes
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
