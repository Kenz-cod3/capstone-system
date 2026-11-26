import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ImageBackground,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Keyboard,
  TouchableWithoutFeedback,
  useWindowDimensions,
  StyleSheet,
  Alert,
  findNodeHandle,
  UIManager,
} from "react-native";
import { useRef, useState, useEffect, useCallback } from "react";
import { useRouter } from "expo-router";
import { register } from "../../services/authServices";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";

const CREAM = "#F7F4EF";
const INK = "#1B2B27";
const GOLD = "#C89B5A";

type FieldKey =
  | "firstName"
  | "lastName"
  | "middleName"
  | "contact"
  | "address"
  | "email"
  | "password"
  | "confirm"
  | null;

type FormField =
  | "firstName"
  | "lastName"
  | "contact"
  | "address"
  | "email"
  | "password"
  | "confirm";

// ==================== VALIDATION HELPERS ====================
const NAME_REGEX = /^[a-zA-ZÀ-ÿÑñ' .-]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^09\d{9}$/;

const validateFirstName = (value: string): string | undefined => {
  const v = value.trim();
  if (!v) return "First name is required.";
  if (v.length < 2) return "First name must be at least 2 characters.";
  if (v.length > 50) return "First name is too long (max 50).";
  if (!NAME_REGEX.test(v)) return "First name contains invalid characters.";
  return undefined;
};

const validateLastName = (value: string): string | undefined => {
  const v = value.trim();
  if (!v) return "Last name is required.";
  if (v.length < 2) return "Last name must be at least 2 characters.";
  if (v.length > 50) return "Last name is too long (max 50).";
  if (!NAME_REGEX.test(v)) return "Last name contains invalid characters.";
  return undefined;
};

const validateContact = (value: string): string | undefined => {
  const v = value.trim();
  if (!v) return "Contact number is required.";
  if (!/^\d+$/.test(v)) return "Contact number must contain digits only.";
  if (v.length !== 11) return `Contact number must be 11 digits (${v.length}/11).`;
  if (!PHONE_REGEX.test(v)) return "Contact number must start with 09.";
  return undefined;
};

const validateAddress = (value: string): string | undefined => {
  const v = value.trim();
  if (!v) return "Address is required.";
  if (v.length < 5) return "Address must be at least 5 characters.";
  if (v.length > 200) return "Address is too long (max 200).";
  return undefined;
};

const validateEmail = (value: string): string | undefined => {
  const v = value.trim();
  if (!v) return "Email address is required.";
  if (!EMAIL_REGEX.test(v)) return "Please enter a valid email address.";
  if (v.length > 100) return "Email address is too long.";
  return undefined;
};

const validatePassword = (value: string): string | undefined => {
  if (!value) return "Password is required.";
  if (value.length < 8) return "Password must be at least 8 characters.";
  if (value.length > 64) return "Password is too long (max 64).";
  if (!/[A-Z]/.test(value)) return "Password must contain an uppercase letter.";
  if (!/[a-z]/.test(value)) return "Password must contain a lowercase letter.";
  if (!/\d/.test(value)) return "Password must contain a number.";
  return undefined;
};

const validateConfirm = (
  value: string,
  password: string,
): string | undefined => {
  if (!value) return "Please confirm your password.";
  if (value !== password) return "Passwords do not match.";
  return undefined;
};

export default function Register() {
  const router = useRouter();
  const { height } = useWindowDimensions();

  const [isNavigating, setIsNavigating] = useState(false);

  const [first_name, setFirstName] = useState("");
  const [middle_name, setMiddleName] = useState("");
  const [last_name, setLastName] = useState("");
  const [contact_number, setContactNumber] = useState("");
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<FormField, string>>
  >({});
  const [touched, setTouched] = useState<Partial<Record<FormField, boolean>>>({});
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [focusedField, setFocusedField] = useState<FieldKey>(null);

  const isProcessing = useRef(false);

  // ==================== HELPERS ====================
  const clearFieldError = (field: FormField) => {
    setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    setError("");
  };

  const getInputStyle = (field: FormField) => [
    styles.inputWrap,
    fieldErrors[field] ? styles.inputWrapInvalid : null,
  ];

  const showFieldError = (field: FormField) => {
    if (!fieldErrors[field]) return null;
    return <Text style={styles.fieldError}>{fieldErrors[field]}</Text>;
  };

  const markTouched = (field: FormField) =>
    setTouched((prev) => ({ ...prev, [field]: true }));

  // ==================== REFS ====================
  const firstNameRef = useRef<TextInput>(null);
  const lastNameRef = useRef<TextInput>(null);
  const middleNameRef = useRef<TextInput>(null);
  const contactRef = useRef<TextInput>(null);
  const addressRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const confirmRef = useRef<TextInput>(null);

  const scrollRef = useRef<ScrollView>(null);

  // ==================== KEYBOARD ====================
  useEffect(() => {
    const showSub = Keyboard.addListener("keyboardDidShow", (e) => {
      setKeyboardHeight(e.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener("keyboardDidHide", () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    if (!focusedField) return;
    const t = setTimeout(() => scrollToFocused(focusedField), 250);
    return () => clearTimeout(t);
  }, [focusedField, keyboardHeight]);

  const scrollToFocused = (field: FieldKey) => {
    if (!field || !scrollRef.current) return;
    const map: Record<string, React.RefObject<TextInput | null>> = {
      firstName: firstNameRef,
      lastName: lastNameRef,
      middleName: middleNameRef,
      contact: contactRef,
      address: addressRef,
      email: emailRef,
      password: passwordRef,
      confirm: confirmRef,
    };
    const target = map[field]?.current;
    if (!target) return;
    const handle = findNodeHandle(target);
    if (!handle) return;
    // @ts-ignore
    const scrollNode = scrollRef.current.getInnerViewNode
      ? scrollRef.current.getInnerViewNode()
      : findNodeHandle(scrollRef.current);
    UIManager.measureLayout(
      handle,
      scrollNode,
      () => {},
      (_x: number, y: number) => {
        scrollRef.current?.scrollTo({
          y: Math.max(y - 140, 0),
          animated: true,
        });
      },
    );
  };

  // ==================== VALIDATION (REAL-TIME) ====================
  const validateField = useCallback(
    (field: FormField, value: string) => {
      let err: string | undefined;
      switch (field) {
        case "firstName":
          err = validateFirstName(value);
          break;
        case "lastName":
          err = validateLastName(value);
          break;
        case "contact":
          err = validateContact(value);
          break;
        case "address":
          err = validateAddress(value);
          break;
        case "email":
          err = validateEmail(value);
          break;
        case "password":
          err = validatePassword(value);
          break;
        case "confirm":
          err = validateConfirm(value, password);
          break;
      }
      setFieldErrors((prev) => ({ ...prev, [field]: err }));
      return err;
    },
    [password],
  );

  // Validate all required fields at once
  const validateAll = (): boolean => {
    const errors: Partial<Record<FormField, string>> = {
      firstName: validateFirstName(first_name),
      lastName: validateLastName(last_name),
      contact: validateContact(contact_number),
      address: validateAddress(address),
      email: validateEmail(email),
      password: validatePassword(password),
      confirm: validateConfirm(confirmPassword, password),
    };

    (Object.keys(errors) as FormField[]).forEach((k) => {
      if (errors[k] === undefined) delete errors[k];
    });

    setFieldErrors(errors);

    setTouched({
      firstName: true,
      lastName: true,
      contact: true,
      address: true,
      email: true,
      password: true,
      confirm: true,
    });

    const firstInvalid = (
      [
        "firstName",
        "lastName",
        "contact",
        "address",
        "email",
        "password",
        "confirm",
      ] as FormField[]
    ).find((f) => errors[f]);

    if (firstInvalid) {
      const refMap: Record<FormField, React.RefObject<TextInput | null>> = {
        firstName: firstNameRef,
        lastName: lastNameRef,
        contact: contactRef,
        address: addressRef,
        email: emailRef,
        password: passwordRef,
        confirm: confirmRef,
      };
      refMap[firstInvalid].current?.focus();
      setError("Please fix the highlighted fields below.");
      return false;
    }

    return true;
  };

  // ==================== SUBMIT ====================
  const handleRegister = async () => {
    if (loading || isProcessing.current || isNavigating) {
      console.log("Prevented double click");
      return;
    }

    setError("");

    if (!validateAll()) return;

    isProcessing.current = true;
    setLoading(true);
    Keyboard.dismiss();

    try {
      const res = await register({
        first_name: first_name.trim(),
        middle_name: middle_name.trim() || null,
        last_name: last_name.trim(),
        contact_number: contact_number.trim(),
        address: address.trim(),
        email: email.trim().toLowerCase(),
        password,
        password_confirmation: confirmPassword,
      });

      console.log("REGISTER RESPONSE:", res);

      if (res?.message?.includes("not verified")) {
        Alert.alert(
          "Account Not Verified",
          "This email is already registered but not verified.\n\nDo you want to continue verification?",
          [
            {
              text: "Cancel",
              style: "cancel",
              onPress: () => {
                isProcessing.current = false;
                setLoading(false);
              },
            },
            {
              text: "Continue",
              onPress: () => {
                setIsNavigating(true);
                router.replace({
                  pathname: "/auth/otp",
                  params: {
                    email: email.trim().toLowerCase(),
                    from: "register",
                  },
                });
              },
            },
          ],
        );
        return;
      }

      setIsNavigating(true);
      router.replace({
        pathname: "/auth/otp",
        params: { email: email.trim().toLowerCase() },
      });
    } catch (e: any) {
      console.log("ERROR DATA:", e.response?.data);

      const status = e.response?.status;
      const data = e.response?.data;

      // Laravel validation errors (422)
      if (status === 422 && data?.errors) {
        const serverErrors: Partial<Record<FormField, string>> = {};
        const map: Record<string, FormField> = {
          first_name: "firstName",
          last_name: "lastName",
          contact_number: "contact",
          address: "address",
          email: "email",
          password: "password",
        };
        Object.keys(data.errors).forEach((key) => {
          const field = map[key];
          if (field) {
            serverErrors[field] = Array.isArray(data.errors[key])
              ? data.errors[key][0]
              : String(data.errors[key]);
          }
        });
        setFieldErrors((prev) => ({ ...prev, ...serverErrors }));
        setError(data.message || "Please check the highlighted fields.");
        isProcessing.current = false;
        setLoading(false);
        return;
      }

      if (status === 400 && data?.message === "Email already registered") {
        Alert.alert(
          "Registration Failed",
          "This email is already registered and verified. Please login instead.",
          [
            {
              text: "Cancel",
              style: "cancel",
              onPress: () => {
                isProcessing.current = false;
                setLoading(false);
              },
            },
            {
              text: "Go to Login",
              onPress: () => {
                isProcessing.current = false;
                setLoading(false);
                router.push("/auth/login");
              },
            },
          ],
        );
      } else {
        const errorMessage =
          data?.message || "Registration failed. Please try again.";
        setError(errorMessage);
        isProcessing.current = false;
        setLoading(false);
      }
    }
  };

  // ==================== RENDER ====================
  return (
    <View style={{ flex: 1, backgroundColor: CREAM }}>
      <StatusBar style="light" />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <ScrollView
            ref={scrollRef}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            contentContainerStyle={{ flexGrow: 1 }}
          >
            {/* ===================== HERO PANEL ===================== */}
            <View
              style={{
                height: Math.max(height * 0.38, 280),
                overflow: "hidden",
              }}
            >
              <ImageBackground
                source={require("../../assets/bg.jpg")}
                style={{ flex: 1 }}
                resizeMode="cover"
              >
                <LinearGradient
                  colors={[
                    "rgba(27,43,39,0.35)",
                    "rgba(27,43,39,0.65)",
                    "rgba(27,43,39,0.95)",
                  ]}
                  style={{
                    flex: 1,
                    justifyContent: "space-between",
                    paddingHorizontal: 24,
                    paddingTop: 60,
                    paddingBottom: 60,
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center" }}>
                    <View
                      style={{
                        width: 32,
                        height: 1,
                        backgroundColor: GOLD,
                        marginRight: 10,
                      }}
                    />
                    <Text style={styles.eyebrowWhite}>
                      EST. 2019 · ALUBIJID
                    </Text>
                  </View>

                  <View>
                    <Text style={styles.heroTitle}>
                      Join the{"\n"}
                      <Text style={{ color: GOLD, fontStyle: "italic" }}>
                        family
                      </Text>
                      .
                    </Text>

                    <Text style={styles.heroScript}>
                      "A quiet place to rest,{"\n"}a warm place to return."
                    </Text>

                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        marginTop: 12,
                      }}
                    >
                      <View
                        style={{
                          width: 24,
                          height: 1,
                          backgroundColor: GOLD,
                          marginRight: 8,
                        }}
                      />
                      <Text style={styles.heroLabel}>TRAVELERS INN</Text>
                    </View>
                  </View>
                </LinearGradient>
              </ImageBackground>
            </View>

            {/* ===================== FORM PANEL ===================== */}
            <View
              style={{
                backgroundColor: "#FFFFFF",
                borderTopLeftRadius: 28,
                borderTopRightRadius: 28,
                marginTop: -28,
                paddingHorizontal: 24,
                paddingTop: 32,
                paddingBottom: 40,
                ...Platform.select({
                  ios: {
                    shadowColor: INK,
                    shadowOpacity: 0.08,
                    shadowRadius: 20,
                    shadowOffset: { width: 0, height: -8 },
                  },
                  android: { elevation: 6 },
                }),
              }}
            >
              <View style={{ marginBottom: 22 }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    marginBottom: 10,
                  }}
                >
                  <View
                    style={{
                      width: 28,
                      height: 1,
                      backgroundColor: GOLD,
                      marginRight: 10,
                    }}
                  />
                  <Text style={styles.eyebrow}>CREATE ACCOUNT</Text>
                </View>

                <Text style={styles.formTitle}>
                  Register your{"\n"}guest account.
                </Text>

                <Text style={styles.formSubtitle}>
                  Fill in your details below to get started.
                </Text>
              </View>

              {!!error && (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}

              {/* ============ NAME ROW ============ */}
              <View style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>FIRST NAME *</Text>
                  <View style={getInputStyle("firstName")}>
                    <Ionicons
                      name="person-outline"
                      size={15}
                      color="rgba(27,43,39,0.4)"
                      style={{ marginRight: 8 }}
                    />
                    <TextInput
                      ref={firstNameRef}
                      value={first_name}
                      onChangeText={(t) => {
                        setFirstName(t);
                        if (touched.firstName) validateField("firstName", t);
                        else clearFieldError("firstName");
                      }}
                      onFocus={() => setFocusedField("firstName")}
                      onBlur={() => {
                        setFocusedField(null);
                        markTouched("firstName");
                        validateField("firstName", first_name);
                      }}
                      placeholder="Juan"
                      placeholderTextColor="rgba(27,43,39,0.35)"
                      autoCapitalize="words"
                      returnKeyType="next"
                      onSubmitEditing={() => lastNameRef.current?.focus()}
                      editable={!loading}
                      style={styles.input}
                    />
                  </View>
                  {showFieldError("firstName")}
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>LAST NAME *</Text>
                  <View style={getInputStyle("lastName")}>
                    <Ionicons
                      name="person-outline"
                      size={15}
                      color="rgba(27,43,39,0.4)"
                      style={{ marginRight: 8 }}
                    />
                    <TextInput
                      ref={lastNameRef}
                      value={last_name}
                      onChangeText={(t) => {
                        setLastName(t);
                        if (touched.lastName) validateField("lastName", t);
                        else clearFieldError("lastName");
                      }}
                      onFocus={() => setFocusedField("lastName")}
                      onBlur={() => {
                        setFocusedField(null);
                        markTouched("lastName");
                        validateField("lastName", last_name);
                      }}
                      placeholder="Dela Cruz"
                      placeholderTextColor="rgba(27,43,39,0.35)"
                      autoCapitalize="words"
                      returnKeyType="next"
                      onSubmitEditing={() => middleNameRef.current?.focus()}
                      editable={!loading}
                      style={styles.input}
                    />
                  </View>
                  {showFieldError("lastName")}
                </View>
              </View>

              {/* Middle name (OPTIONAL) */}
              <Text style={[styles.fieldLabel, { marginTop: 16 }]}>
                MIDDLE NAME
              </Text>
              <View style={styles.inputWrap}>
                <Ionicons
                  name="person-outline"
                  size={15}
                  color="rgba(27,43,39,0.4)"
                  style={{ marginRight: 10 }}
                />
                <TextInput
                  ref={middleNameRef}
                  value={middle_name}
                  onChangeText={setMiddleName}
                  onFocus={() => setFocusedField("middleName")}
                  onBlur={() => setFocusedField(null)}
                  placeholder="Optional"
                  placeholderTextColor="rgba(27,43,39,0.35)"
                  autoCapitalize="words"
                  returnKeyType="next"
                  onSubmitEditing={() => contactRef.current?.focus()}
                  editable={!loading}
                  style={styles.input}
                />
              </View>

              {/* Contact (REQUIRED) */}
              <Text style={[styles.fieldLabel, { marginTop: 16 }]}>
                CONTACT NUMBER *
              </Text>
              <View style={getInputStyle("contact")}>
                <Ionicons
                  name="call-outline"
                  size={15}
                  color="rgba(27,43,39,0.4)"
                  style={{ marginRight: 10 }}
                />
                <TextInput
                  ref={contactRef}
                  value={contact_number}
                  onChangeText={(text) => {
                    const digits = text.replace(/\D/g, "").slice(0, 11);
                    setContactNumber(digits);
                    if (touched.contact) validateField("contact", digits);
                    else clearFieldError("contact");
                  }}
                  onFocus={() => setFocusedField("contact")}
                  onBlur={() => {
                    setFocusedField(null);
                    markTouched("contact");
                    validateField("contact", contact_number);
                  }}
                  placeholder="09XX XXX XXXX"
                  placeholderTextColor="rgba(27,43,39,0.35)"
                  keyboardType="number-pad"
                  maxLength={11}
                  returnKeyType="next"
                  onSubmitEditing={() => addressRef.current?.focus()}
                  editable={!loading}
                  style={styles.input}
                />
              </View>
              {showFieldError("contact")}

              {/* Address (REQUIRED) */}
              <Text style={[styles.fieldLabel, { marginTop: 16 }]}>
                ADDRESS *
              </Text>
              <View style={getInputStyle("address")}>
                <Ionicons
                  name="location-outline"
                  size={15}
                  color="rgba(27,43,39,0.4)"
                  style={{ marginRight: 10 }}
                />
                <TextInput
                  ref={addressRef}
                  value={address}
                  onChangeText={(t) => {
                    setAddress(t);
                    if (touched.address) validateField("address", t);
                    else clearFieldError("address");
                  }}
                  onFocus={() => setFocusedField("address")}
                  onBlur={() => {
                    setFocusedField(null);
                    markTouched("address");
                    validateField("address", address);
                  }}
                  placeholder="House No., Street, Barangay, City"
                  placeholderTextColor="rgba(27,43,39,0.35)"
                  returnKeyType="next"
                  onSubmitEditing={() => emailRef.current?.focus()}
                  editable={!loading}
                  style={styles.input}
                />
              </View>
              {showFieldError("address")}

              {/* Email */}
              <Text style={[styles.fieldLabel, { marginTop: 16 }]}>
                EMAIL ADDRESS *
              </Text>
              <View style={getInputStyle("email")}>
                <Ionicons
                  name="mail-outline"
                  size={15}
                  color="rgba(27,43,39,0.4)"
                  style={{ marginRight: 10 }}
                />
                <TextInput
                  ref={emailRef}
                  value={email}
                  onChangeText={(t) => {
                    setEmail(t);
                    if (touched.email) validateField("email", t);
                    else clearFieldError("email");
                  }}
                  onFocus={() => setFocusedField("email")}
                  onBlur={() => {
                    setFocusedField(null);
                    markTouched("email");
                    validateField("email", email);
                  }}
                  placeholder="you@example.com"
                  placeholderTextColor="rgba(27,43,39,0.35)"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  returnKeyType="next"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                  editable={!loading}
                  style={styles.input}
                />
              </View>
              {showFieldError("email")}

              {/* Password */}
              <Text style={[styles.fieldLabel, { marginTop: 16 }]}>
                PASSWORD *
              </Text>
              <View style={getInputStyle("password")}>
                <Ionicons
                  name="lock-closed-outline"
                  size={15}
                  color="rgba(27,43,39,0.4)"
                  style={{ marginRight: 10 }}
                />
                <TextInput
                  ref={passwordRef}
                  value={password}
                  onChangeText={(t) => {
                    setPassword(t);
                    if (touched.password) validateField("password", t);
                    else clearFieldError("password");
                    if (touched.confirm) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        confirm: validateConfirm(confirmPassword, t),
                      }));
                    }
                  }}
                  onFocus={() => setFocusedField("password")}
                  onBlur={() => {
                    setFocusedField(null);
                    markTouched("password");
                    validateField("password", password);
                  }}
                  placeholder="At least 8 characters"
                  placeholderTextColor="rgba(27,43,39,0.35)"
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="next"
                  onSubmitEditing={() => confirmRef.current?.focus()}
                  editable={!loading}
                  style={styles.input}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword((s) => !s)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={17}
                    color="rgba(27,43,39,0.4)"
                  />
                </TouchableOpacity>
              </View>
              {showFieldError("password")}

              {/* Confirm Password */}
              <Text style={[styles.fieldLabel, { marginTop: 16 }]}>
                CONFIRM PASSWORD *
              </Text>
              <View style={getInputStyle("confirm")}>
                <Ionicons
                  name="lock-closed-outline"
                  size={15}
                  color="rgba(27,43,39,0.4)"
                  style={{ marginRight: 10 }}
                />
                <TextInput
                  ref={confirmRef}
                  value={confirmPassword}
                  onChangeText={(t) => {
                    setConfirmPassword(t);
                    if (touched.confirm) validateField("confirm", t);
                    else clearFieldError("confirm");
                  }}
                  onFocus={() => setFocusedField("confirm")}
                  onBlur={() => {
                    setFocusedField(null);
                    markTouched("confirm");
                    validateField("confirm", confirmPassword);
                  }}
                  placeholder="Re-enter password"
                  placeholderTextColor="rgba(27,43,39,0.35)"
                  secureTextEntry={!showConfirmPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="go"
                  onSubmitEditing={handleRegister}
                  editable={!loading}
                  style={styles.input}
                />
                <TouchableOpacity
                  onPress={() => setShowConfirmPassword((s) => !s)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons
                    name={
                      showConfirmPassword ? "eye-off-outline" : "eye-outline"
                    }
                    size={17}
                    color="rgba(27,43,39,0.4)"
                  />
                </TouchableOpacity>
              </View>
              {showFieldError("confirm")}

              {/* Register button */}
              <TouchableOpacity
                onPress={handleRegister}
                disabled={loading || isNavigating}
                activeOpacity={0.9}
                style={{ borderRadius: 999, overflow: "hidden", marginTop: 26 }}
              >
                <LinearGradient
                  colors={[INK, INK]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={{
                    height: 52,
                    borderRadius: 999,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: loading || isNavigating ? 0.7 : 1,
                  }}
                >
                  {loading ? (
                    <>
                      <ActivityIndicator size="small" color={CREAM} />
                      <Text style={[styles.registerText, { marginLeft: 10 }]}>
                        Creating account...
                      </Text>
                    </>
                  ) : isNavigating ? (
                    <Text style={styles.registerText}>Redirecting...</Text>
                  ) : (
                    <>
                      <Text style={styles.registerText}>Create account</Text>
                      <Ionicons
                        name="arrow-forward"
                        size={16}
                        color={CREAM}
                        style={{ marginLeft: 8 }}
                      />
                    </>
                  )}
                </LinearGradient>
              </TouchableOpacity>

              {/* Login link */}
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "center",
                  marginTop: 22,
                }}
              >
                <Text style={styles.loginText}>Already have an account? </Text>
                <TouchableOpacity
                  onPress={() => !loading && router.push("/auth/login")}
                  disabled={loading}
                  activeOpacity={0.7}
                >
                  <Text style={styles.loginLink}>Sign in</Text>
                </TouchableOpacity>
              </View>

              {/* Security badge */}
              <View style={styles.securityBadge}>
                <View style={styles.securityIconWrap}>
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={18}
                    color={GOLD}
                  />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.securityTitle}>Your data is safe</Text>
                  <Text style={styles.securityBody}>
                    We protect your details with enterprise-grade security.
                  </Text>
                </View>
              </View>
            </View>

            {keyboardHeight > 0 && <View style={{ height: keyboardHeight }} />}
          </ScrollView>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  eyebrow: {
    color: GOLD,
    fontSize: 10,
    letterSpacing: 2.5,
    fontWeight: "600",
  },
  eyebrowWhite: {
    color: GOLD,
    fontSize: 10,
    letterSpacing: 2.5,
    fontWeight: "600",
  },

  heroTitle: {
    color: "#FFFFFF",
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -0.3,
    fontFamily: Platform.select({ ios: "Georgia", android: "serif" }),
  },
  heroScript: {
    color: "rgba(247,244,239,0.85)",
    fontSize: 14,
    lineHeight: 20,
    marginTop: 12,
    fontStyle: "italic",
    fontFamily: Platform.select({ ios: "Georgia", android: "serif" }),
  },
  heroLabel: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 10,
    letterSpacing: 2,
    fontWeight: "600",
  },

  formTitle: {
    color: INK,
    fontSize: 26,
    lineHeight: 30,
    fontFamily: Platform.select({ ios: "Georgia", android: "serif" }),
  },
  formSubtitle: {
    color: "rgba(27,43,39,0.55)",
    fontSize: 13,
    lineHeight: 20,
    marginTop: 8,
  },

  errorBox: {
    backgroundColor: "#FEF2F2",
    borderLeftWidth: 2,
    borderLeftColor: "#F87171",
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
  },
  errorText: {
    color: "#B91C1C",
    fontSize: 13,
    lineHeight: 18,
  },

  fieldLabel: {
    color: "rgba(27,43,39,0.55)",
    fontSize: 10,
    letterSpacing: 1.8,
    fontWeight: "600",
    marginBottom: 8,
    marginLeft: 4,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "rgba(27,43,39,0.12)",
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 50,
  },
  inputWrapInvalid: {
    borderColor: "#DC2626",
    backgroundColor: "#FEF2F2",
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: INK,
    paddingVertical: 0,
  },
  fieldError: {
    color: "#DC2626",
    fontSize: 11,
    marginTop: 6,
    marginLeft: 4,
  },

  registerText: {
    color: CREAM,
    fontSize: 14,
    fontWeight: "600",
    letterSpacing: 0.3,
  },

  loginText: {
    color: "rgba(27,43,39,0.6)",
    fontSize: 13,
  },
  loginLink: {
    color: INK,
    fontSize: 13,
    fontWeight: "700",
    textDecorationLine: "underline",
    textDecorationColor: GOLD,
  },

  securityBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(27,43,39,0.04)",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(27,43,39,0.06)",
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 24,
  },
  securityIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "rgba(200,155,90,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  securityTitle: {
    color: INK,
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 2,
  },
  securityBody: {
    color: "rgba(27,43,39,0.55)",
    fontSize: 11,
    lineHeight: 15,
  },
});