
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import api from "../../services/api";

// Circular segmented bar loading animation
function CircularBarLoader() {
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
      style={[
        styles.loaderCircle,
        {
          transform: [{ rotate }],
        },
      ]}
    >
      {Array.from({ length: 12 }).map((_, index) => (
        <View
          key={index}
          style={[
            styles.loaderBar,
            {
              transform: [
                { rotate: `${index * 30}deg` },
                { translateY: -13 },
              ],
              opacity: 0.3 + index * 0.06,
            },
          ]}
        />
      ))}
    </Animated.View>
  );
}

export default function ForgotPassword() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async () => {
    const cleanEmail = email.trim().toLowerCase();

    setError("");

    if (!cleanEmail) {
      setError("Please enter your email address.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    try {
      setLoading(true);

      await api.post("/auth/forgot-password-mobile", {
        email: cleanEmail,
      });

      router.push({
        pathname: "/auth/forgot-password-otp",
        params: {
          email: cleanEmail,
        },
      });
    } catch (err: any) {
      const message =
        err?.response?.data?.message ||
        "Unable to send reset code. Please try again.";

      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 10 : 0}
    >
      <StatusBar
        barStyle="dark-content"
        backgroundColor="#F8F5EF"
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Back Button */}
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          disabled={loading}
        >
          <Ionicons
            name="arrow-back"
            size={22}
            color="#26352F"
          />
        </TouchableOpacity>

        {/* Icon */}
        <View style={styles.iconContainer}>
          <Ionicons
            name="lock-closed-outline"
            size={42}
            color="#C49A58"
          />
        </View>

        {/* Heading */}
        <Text style={styles.title}>Forgot Password?</Text>

        <Text style={styles.subtitle}>
          Don't worry! Enter your registered email address and
          we'll send you a code to reset your password.
        </Text>

        {/* Email Input */}
        <View style={styles.inputSection}>
          <Text style={styles.label}>EMAIL ADDRESS</Text>

          <View style={styles.inputContainer}>
            <Ionicons
              name="mail-outline"
              size={20}
              color="#9A958B"
            />

            <TextInput
              style={styles.input}
              placeholder="Enter your email address"
              placeholderTextColor="#AAA49A"
              value={email}
              onChangeText={(value) => {
                setEmail(value);
                setError("");
              }}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!loading}
              returnKeyType="send"
              onSubmitEditing={handleSubmit}
            />
          </View>
        </View>

        {/* Error Message */}
        {error ? (
          <View style={styles.errorContainer}>
            <Ionicons
              name="alert-circle-outline"
              size={18}
              color="#C44B43"
            />

            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {/* Submit Button */}
        <TouchableOpacity
          style={[
            styles.submitButton,
            loading && styles.disabledButton,
          ]}
          onPress={handleSubmit}
          disabled={loading}
          activeOpacity={0.85}
        >
          {loading ? (
            <>
              <CircularBarLoader />

              <Text style={styles.buttonText}>
                Sending reset code...
              </Text>
            </>
          ) : (
            <>
              <Text style={styles.buttonText}>
                Send Reset Code
              </Text>

              <Ionicons
                name="arrow-forward"
                size={20}
                color="#FFFFFF"
              />
            </>
          )}
        </TouchableOpacity>

        {/* Footer */}
        <View style={styles.footer}>
          <Ionicons
            name="shield-checkmark-outline"
            size={16}
            color="#9A958B"
          />

          <Text style={styles.footerText}>
            Your account security is important to us.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8F5EF",
  },

  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 28,
    paddingTop: 55,
    paddingBottom: 40,
  },

  backButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 45,
    borderWidth: 1,
    borderColor: "#EAE5DA",
  },

  iconContainer: {
    width: 88,
    height: 88,
    borderRadius: 28,
    backgroundColor: "#F0E8D9",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 28,
  },

  title: {
    fontSize: 28,
    fontWeight: "800",
    color: "#26352F",
    textAlign: "center",
    marginBottom: 12,
  },

  subtitle: {
    fontSize: 14,
    lineHeight: 23,
    color: "#88857D",
    textAlign: "center",
    marginBottom: 38,
    paddingHorizontal: 5,
  },

  inputSection: {
    marginBottom: 18,
  },

  label: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.2,
    color: "#77746C",
    marginBottom: 10,
  },

  inputContainer: {
    height: 58,
    backgroundColor: "#FFFFFF",
    borderRadius: 15,
    borderWidth: 1,
    borderColor: "#E8E2D7",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 17,
  },

  input: {
    flex: 1,
    fontSize: 14,
    color: "#26352F",
    marginLeft: 12,
    height: "100%",
  },

  errorContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FCEDEA",
    borderRadius: 12,
    padding: 12,
    marginBottom: 18,
  },

  errorText: {
    flex: 1,
    color: "#C44B43",
    fontSize: 12,
    marginLeft: 8,
    lineHeight: 18,
  },

  submitButton: {
    height: 58,
    backgroundColor: "#26352F",
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
    gap: 12,
  },

  disabledButton: {
    opacity: 0.85,
  },

  buttonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },

  // Circular segmented loader
  loaderCircle: {
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
  },

  loaderBar: {
    position: "absolute",
    width: 3,
    height: 7,
    borderRadius: 3,
    backgroundColor: "#D9B77C",
  },

  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 35,
    gap: 7,
  },

  footerText: {
    fontSize: 11,
    color: "#9A958B",
  },
});
