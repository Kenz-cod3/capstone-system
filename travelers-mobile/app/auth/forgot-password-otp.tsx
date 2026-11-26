
import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  StyleSheet,
  Modal,
  Animated,
  Easing,
  Pressable,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import api from "../../services/api";

const CREAM = "#F7F4EF";
const INK = "#1B2B27";
const GOLD = "#C89B5A";
const OTP_LENGTH = 6;

// Circular segmented bar loader
function CircularBarLoader({ color = GOLD, size = 30 }) {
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

export default function ForgotPasswordOTP() {
  const router = useRouter();
  const { email } = useLocalSearchParams<{ email: string }>();

  const [otp, setOtp] = useState<string[]>(
    Array(OTP_LENGTH).fill("")
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showSuccess, setShowSuccess] = useState(false);

  const inputRefs = useRef<(TextInput | null)[]>([]);

  useEffect(() => {
    const timer = setTimeout(() => {
      inputRefs.current[0]?.focus();
    }, 400);

    return () => clearTimeout(timer);
  }, []);

  const handleChange = (value: string, index: number) => {
    const cleaned = value.replace(/[^0-9]/g, "");

    if (cleaned.length > 1) {
      const next = [...otp];
      const digits = cleaned.slice(0, OTP_LENGTH).split("");

      digits.forEach((digit, i) => {
        if (i < OTP_LENGTH) {
          next[i] = digit;
        }
      });

      setOtp(next);
      setError("");

      const nextEmpty = next.findIndex((digit) => digit === "");

      if (nextEmpty === -1) {
        inputRefs.current[OTP_LENGTH - 1]?.blur();
      } else {
        inputRefs.current[nextEmpty]?.focus();
      }

      return;
    }

    const next = [...otp];
    next[index] = cleaned;

    setOtp(next);
    setError("");

    if (cleaned && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (event: any, index: number) => {
    if (
      event.nativeEvent.key === "Backspace" &&
      !otp[index] &&
      index > 0
    ) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const otpCode = otp.join("");

  const handleVerify = async () => {
    if (!email) {
      setError("Email address is missing. Please try again.");
      return;
    }

    if (otpCode.length !== OTP_LENGTH) {
      setError("Please enter the complete 6-digit code.");
      return;
    }

    try {
      setLoading(true);
      setError("");

      await api.post("/auth/verify-password-reset-otp", {
        email,
        otp: otpCode,
      });

      // Show success modal only after Laravel confirms verification.
      setShowSuccess(true);
    } catch (err: any) {
      const message =
        err?.response?.data?.message ||
        "Invalid or expired verification code. Please try again.";

      setError(message);
      setOtp(Array(OTP_LENGTH).fill(""));

      setTimeout(() => {
        inputRefs.current[0]?.focus();
      }, 150);
    } finally {
      setLoading(false);
    }
  };

  const handleContinue = () => {
    setShowSuccess(false);

    router.replace({
      pathname: "/auth/reset-password",
      params: {
        email,
        token: otpCode,
      },
    });
  };

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 10 : 0}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Back Button */}
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
            disabled={loading}
          >
            <Ionicons name="arrow-back" size={20} color={INK} />
            <Text style={styles.backText}>Back</Text>
          </TouchableOpacity>

          {/* Header */}
          <View style={styles.hero}>
            <View style={styles.iconCircle}>
              <Ionicons
                name="shield-checkmark-outline"
                size={35}
                color={GOLD}
              />
            </View>

            <Text style={styles.eyebrow}>TRAVELERS INN</Text>

            <Text style={styles.title}>Verify your email.</Text>

            <Text style={styles.subtitle}>
              Enter the 6-digit password reset code sent to your email.
            </Text>

            <View style={styles.emailPill}>
              <Ionicons
                name="mail-outline"
                size={16}
                color={GOLD}
              />
              <Text style={styles.emailText}>{email}</Text>
            </View>
          </View>

          {/* OTP Form */}
          <View style={styles.form}>
            {!!error && (
              <View style={styles.errorBox}>
                <Ionicons
                  name="alert-circle-outline"
                  size={17}
                  color="#B91C1C"
                />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            <Text style={styles.label}>VERIFICATION CODE</Text>

            <View style={styles.otpContainer}>
              {otp.map((digit, index) => (
                <View
                  key={index}
                  style={[
                    styles.otpBox,
                    {
                      borderColor: digit
                        ? GOLD
                        : "rgba(27,43,39,0.15)",
                    },
                  ]}
                >
                  <TextInput
                    ref={(ref) => {
                      inputRefs.current[index] = ref;
                    }}
                    value={digit}
                    onChangeText={(value) =>
                      handleChange(value, index)
                    }
                    onKeyPress={(event) =>
                      handleKeyPress(event, index)
                    }
                    keyboardType="number-pad"
                    maxLength={index === 0 ? 6 : 1}
                    selectTextOnFocus
                    editable={!loading && !showSuccess}
                    style={styles.otpDigit}
                  />
                </View>
              ))}
            </View>

            {/* Verify Button */}
            <TouchableOpacity
              onPress={handleVerify}
              disabled={loading || otpCode.length !== OTP_LENGTH}
              activeOpacity={0.85}
              style={[
                styles.button,
                {
                  opacity:
                    loading || otpCode.length !== OTP_LENGTH
                      ? 0.6
                      : 1,
                },
              ]}
            >
              {loading ? (
                <>
                  <CircularBarLoader color={CREAM} size={28} />
                  <Text style={styles.buttonText}>Verifying...</Text>
                </>
              ) : (
                <>
                  <Text style={styles.buttonText}>Verify Code</Text>
                  <Ionicons
                    name="arrow-forward"
                    size={18}
                    color={CREAM}
                  />
                </>
              )}
            </TouchableOpacity>
          </View>

          {/* Footer */}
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
              Code Verified!
            </Text>

            <Text style={styles.successMessage}>
              Your email verification was successful. You can now
              create a new password for your account.
            </Text>

            <TouchableOpacity
              style={styles.continueButton}
              activeOpacity={0.85}
              onPress={handleContinue}
            >
              <Text style={styles.continueButtonText}>
                Continue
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

  content: {
    flexGrow: 1,
    paddingHorizontal: 25,
    paddingTop: 60,
    paddingBottom: 35,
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
    marginTop: 55,
    marginBottom: 40,
  },

  iconCircle: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 25,
    borderWidth: 1,
    borderColor: "rgba(200,155,90,0.25)",
  },

  eyebrow: {
    color: GOLD,
    fontSize: 10,
    letterSpacing: 3,
    fontWeight: "700",
    marginBottom: 14,
  },

  title: {
    color: INK,
    fontSize: 27,
    fontWeight: "700",
    textAlign: "center",
  },

  subtitle: {
    color: "rgba(27,43,39,0.6)",
    fontSize: 14,
    lineHeight: 22,
    textAlign: "center",
    marginTop: 13,
  },

  emailPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(200,155,90,0.12)",
    borderWidth: 1,
    borderColor: "rgba(200,155,90,0.3)",
    borderRadius: 30,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 20,
    maxWidth: "100%",
  },

  emailText: {
    color: INK,
    fontSize: 13,
    fontWeight: "600",
  },

  form: {
    backgroundColor: "#FFFFFF",
    padding: 22,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(27,43,39,0.06)",
  },

  label: {
    color: "rgba(27,43,39,0.6)",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 2,
    marginBottom: 16,
  },

  otpContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 7,
  },

  otpBox: {
    flex: 1,
    height: 54,
    borderWidth: 1.5,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },

  otpDigit: {
    width: "100%",
    height: "100%",
    textAlign: "center",
    fontSize: 21,
    fontWeight: "700",
    color: INK,
    padding: 0,
  },

  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF2F2",
    borderLeftWidth: 2,
    borderLeftColor: "#F87171",
    padding: 11,
    marginBottom: 18,
    borderRadius: 6,
    gap: 8,
  },

  errorText: {
    flex: 1,
    color: "#B91C1C",
    fontSize: 12,
  },

  button: {
    height: 52,
    backgroundColor: INK,
    borderRadius: 30,
    marginTop: 28,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },

  buttonText: {
    color: CREAM,
    fontSize: 14,
    fontWeight: "700",
  },

  footer: {
    marginTop: "auto",
    paddingTop: 45,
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
