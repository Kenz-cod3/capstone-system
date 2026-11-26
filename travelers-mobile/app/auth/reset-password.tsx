
import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  ScrollView,
  Modal,
  Animated,
  Easing,
} from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import api from "../../services/api";

const CREAM = "#F7F4EF";
const INK = "#1B2B27";
const GOLD = "#C89B5A";
const MUTED = "#84908B";

// Circular segmented bar loader
function CircularBarLoader({
  color = GOLD,
  size = 30,
}: {
  color?: string;
  size?: number;
}) {
  const rotation = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(rotation, {
        toValue: 1,
        duration: 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    animation.start();

    return () => animation.stop();
  }, [rotation]);

  const rotate = rotation.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
        transform: [{ rotate }],
      }}
    >
      {Array.from({ length: 12 }).map((_, index) => (
        <View
          key={index}
          style={{
            position: "absolute",
            width: 3,
            height: 7,
            borderRadius: 3,
            backgroundColor: color,
            opacity: 0.3 + index * 0.06,
            transform: [
              { rotate: `${index * 30}deg` },
              { translateY: -(size * 0.38) },
            ],
          }}
        />
      ))}
    </Animated.View>
  );
}

export default function ResetPasswordScreen() {
  const { email, token } = useLocalSearchParams<{
    email?: string;
    token?: string;
  }>();

  const scrollViewRef = useRef<ScrollView>(null);

  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showSuccess, setShowSuccess] = useState(false);

  // Scroll automatically when an input receives focus
  const scrollToInput = () => {
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({
        animated: true,
      });
    }, 300);
  };

  const handleResetPassword = async () => {
    setError("");

    if (!email || !token) {
      setError(
        "Your password reset session is missing. Please request a new reset code."
      );
      return;
    }

    if (!/^\d{6}$/.test(token)) {
      setError(
        "Your password reset session is invalid. Please request a new code."
      );
      return;
    }

    if (password.length < 8) {
      setError("Your password must contain at least 8 characters.");
      return;
    }

    if (password !== passwordConfirmation) {
      setError("Your passwords do not match. Please try again.");
      return;
    }

    try {
      setLoading(true);

      await api.post("/auth/reset-password", {
        email,
        token,
        password,
        password_confirmation: passwordConfirmation,
      });

      // Show success modal only after Laravel confirms the update
      setShowSuccess(true);
    } catch (err: any) {
      const message =
        err?.response?.data?.message ||
        "Unable to reset your password. Your reset code may have expired.";

      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleContinueToLogin = () => {
    setShowSuccess(false);

    router.replace("/auth/login");
  };

  const passwordsMatch =
    passwordConfirmation.length > 0 &&
    password === passwordConfirmation;

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 10 : 0}
      >
        <ScrollView
          ref={scrollViewRef}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          automaticallyAdjustKeyboardInsets={
            Platform.OS === "ios"
          }
        >
          {/* HEADER */}
          <TouchableOpacity
            onPress={() => router.replace("/auth/login")}
            style={styles.backButton}
            disabled={loading}
          >
            <Ionicons name="arrow-back" size={20} color={INK} />
            <Text style={styles.backText}>Back to login</Text>
          </TouchableOpacity>

          {/* HERO */}
          <View style={styles.hero}>
            <View style={styles.iconCircle}>
              <Ionicons
                name="lock-closed-outline"
                size={34}
                color={GOLD}
              />
            </View>

            <Text style={styles.eyebrow}>TRAVELERS INN</Text>

            <Text style={styles.title}>
              Create New{"\n"}Password
            </Text>

            <Text style={styles.subtitle}>
              Choose a strong password to keep your account secure.
              Make sure you remember your new password.
            </Text>
          </View>

          {/* FORM */}
          <View style={styles.form}>
            <Text style={styles.formTitle}>
              Set your new password
            </Text>

            <Text style={styles.formSubtitle}>
              Enter your new password below.
            </Text>

            {/* ERROR MESSAGE */}
            {error ? (
              <View style={styles.errorBox}>
                <Ionicons
                  name="alert-circle-outline"
                  size={17}
                  color="#B91C1C"
                />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {/* EMAIL */}
            <Text style={styles.label}>EMAIL ADDRESS</Text>

            <View style={styles.emailContainer}>
              <Ionicons
                name="mail-outline"
                size={18}
                color={GOLD}
              />

              <TextInput
                style={styles.emailInput}
                value={email || ""}
                editable={false}
                autoCapitalize="none"
              />

              <Ionicons
                name="checkmark-circle"
                size={19}
                color="#29976D"
              />
            </View>

            {/* NEW PASSWORD */}
            <Text style={styles.label}>NEW PASSWORD</Text>

            <View style={styles.passwordContainer}>
              <Ionicons
                name="lock-closed-outline"
                size={18}
                color={MUTED}
              />

              <TextInput
                style={styles.passwordInput}
                placeholder="Enter new password"
                placeholderTextColor="#A5ADA8"
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={(value) => {
                  setPassword(value);
                  setError("");
                }}
                onFocus={scrollToInput}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!loading}
                returnKeyType="next"
              />

              <TouchableOpacity
                onPress={() => setShowPassword(!showPassword)}
                disabled={loading}
              >
                <Ionicons
                  name={
                    showPassword
                      ? "eye-off-outline"
                      : "eye-outline"
                  }
                  size={20}
                  color={MUTED}
                />
              </TouchableOpacity>
            </View>

            <Text style={styles.helperText}>
              Use at least 8 characters.
            </Text>

            {/* CONFIRM PASSWORD */}
            <Text style={styles.label}>CONFIRM PASSWORD</Text>

            <View style={styles.passwordContainer}>
              <Ionicons
                name="shield-checkmark-outline"
                size={18}
                color={MUTED}
              />

              <TextInput
                style={styles.passwordInput}
                placeholder="Confirm new password"
                placeholderTextColor="#A5ADA8"
                secureTextEntry={!showConfirmation}
                value={passwordConfirmation}
                onChangeText={(value) => {
                  setPasswordConfirmation(value);
                  setError("");
                }}
                onFocus={scrollToInput}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!loading}
                returnKeyType="done"
              />

              <TouchableOpacity
                onPress={() =>
                  setShowConfirmation(!showConfirmation)
                }
                disabled={loading}
              >
                <Ionicons
                  name={
                    showConfirmation
                      ? "eye-off-outline"
                      : "eye-outline"
                  }
                  size={20}
                  color={MUTED}
                />
              </TouchableOpacity>
            </View>

            {/* PASSWORD MATCH INDICATOR */}
            {passwordConfirmation.length > 0 && (
              <View style={styles.matchContainer}>
                <Ionicons
                  name={
                    passwordsMatch
                      ? "checkmark-circle"
                      : "alert-circle"
                  }
                  size={15}
                  color={passwordsMatch ? "#29976D" : "#D97757"}
                />

                <Text
                  style={[
                    styles.matchText,
                    {
                      color: passwordsMatch
                        ? "#29976D"
                        : "#D97757",
                    },
                  ]}
                >
                  {passwordsMatch
                    ? "Passwords match"
                    : "Passwords do not match"}
                </Text>
              </View>
            )}

            {/* UPDATE PASSWORD BUTTON */}
            <TouchableOpacity
              style={[
                styles.submitButton,
                { opacity: loading ? 0.7 : 1 },
              ]}
              onPress={handleResetPassword}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <>
                  <CircularBarLoader color={CREAM} size={28} />
                  <Text style={styles.submitText}>
                    Updating Password...
                  </Text>
                </>
              ) : (
                <>
                  <Text style={styles.submitText}>
                    Update Password
                  </Text>

                  <Ionicons
                    name="arrow-forward"
                    size={18}
                    color={CREAM}
                  />
                </>
              )}
            </TouchableOpacity>
          </View>

          {/* FOOTER */}
          <View style={styles.footer}>
            <Ionicons
              name="shield-checkmark-outline"
              size={19}
              color={GOLD}
            />

            <Text style={styles.footerText}>
              Your account security is important to us.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* SUCCESS MODAL */}
      <Modal
        visible={showSuccess}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {}}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.successModal}>
            <View style={styles.successIconCircle}>
              <Ionicons
                name="checkmark-circle"
                size={58}
                color="#3D9B70"
              />
            </View>

            <Text style={styles.successTitle}>
              Password Updated!
            </Text>

            <Text style={styles.successMessage}>
              Your password has been successfully changed.
              You can now sign in using your new password.
            </Text>

            <TouchableOpacity
              style={styles.continueButton}
              activeOpacity={0.85}
              onPress={handleContinueToLogin}
            >
              <Text style={styles.continueButtonText}>
                Continue to Login
              </Text>

              <Ionicons
                name="arrow-forward"
                size={18}
                color={CREAM}
              />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: CREAM,
  },

  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 25,
    paddingTop: 55,
    paddingBottom: 50,
  },

  backButton: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    paddingVertical: 10,
  },

  backText: {
    color: INK,
    fontSize: 13,
    fontWeight: "600",
    marginLeft: 8,
  },

  hero: {
    alignItems: "center",
    marginTop: 42,
    marginBottom: 32,
  },

  iconCircle: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 22,
    borderWidth: 1,
    borderColor: "rgba(200,155,90,0.25)",
  },

  eyebrow: {
    color: GOLD,
    fontSize: 10,
    letterSpacing: 3,
    fontWeight: "700",
    marginBottom: 13,
  },

  title: {
    color: INK,
    fontSize: 30,
    fontWeight: "800",
    textAlign: "center",
    lineHeight: 37,
    letterSpacing: -0.6,
  },

  subtitle: {
    color: "rgba(27,43,39,0.6)",
    fontSize: 13,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 12,
    paddingHorizontal: 8,
  },

  form: {
    backgroundColor: "#FFFFFF",
    padding: 21,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(27,43,39,0.06)",
  },

  formTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: INK,
  },

  formSubtitle: {
    fontSize: 12,
    color: MUTED,
    marginTop: 5,
    marginBottom: 25,
  },

  label: {
    color: "rgba(27,43,39,0.65)",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.5,
    marginBottom: 9,
  },

  emailContainer: {
    height: 51,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    borderRadius: 11,
    backgroundColor: "#F8F8F5",
    borderWidth: 1,
    borderColor: "rgba(27,43,39,0.08)",
    marginBottom: 22,
    gap: 10,
  },

  emailInput: {
    flex: 1,
    fontSize: 13,
    color: INK,
  },

  passwordContainer: {
    height: 53,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: "rgba(27,43,39,0.13)",
    backgroundColor: "#FFFFFF",
    gap: 10,
  },

  passwordInput: {
    flex: 1,
    fontSize: 13,
    color: INK,
    height: "100%",
  },

  helperText: {
    color: MUTED,
    fontSize: 11,
    marginTop: 8,
    marginBottom: 22,
  },

  matchContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: -12,
    marginBottom: 18,
  },

  matchText: {
    fontSize: 11,
    fontWeight: "600",
  },

  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEF2F2",
    borderLeftWidth: 2,
    borderLeftColor: "#F87171",
    padding: 11,
    marginBottom: 18,
    borderRadius: 6,
  },

  errorText: {
    flex: 1,
    color: "#B91C1C",
    fontSize: 12,
    lineHeight: 18,
  },

  submitButton: {
    height: 53,
    backgroundColor: INK,
    borderRadius: 30,
    marginTop: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },

  submitText: {
    color: CREAM,
    fontSize: 14,
    fontWeight: "700",
  },

  footer: {
    marginTop: "auto",
    paddingTop: 35,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 9,
  },

  footerText: {
    color: "rgba(27,43,39,0.5)",
    fontSize: 11,
  },

  // Success modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.48)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 25,
  },

  successModal: {
    width: "100%",
    backgroundColor: CREAM,
    borderRadius: 25,
    paddingHorizontal: 25,
    paddingTop: 32,
    paddingBottom: 27,
    alignItems: "center",
    elevation: 10,
  },

  successIconCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: "rgba(61,155,112,0.12)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
  },

  successTitle: {
    color: INK,
    fontSize: 23,
    fontWeight: "800",
    textAlign: "center",
  },

  successMessage: {
    color: "rgba(27,43,39,0.65)",
    fontSize: 13,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 12,
    marginBottom: 25,
  },

  continueButton: {
    width: "100%",
    height: 53,
    backgroundColor: INK,
    borderRadius: 15,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
  },

  continueButtonText: {
    color: CREAM,
    fontSize: 14,
    fontWeight: "700",
  },
});
