import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  Keyboard,
  Platform,
  StyleSheet,
  Image,
  KeyboardEvent,
  RefreshControl,
} from "react-native";

import { memo, useEffect, useRef, useState, useCallback, useMemo } from "react";

import { useLocalSearchParams, useRouter } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import api from "@/services/api";
import { connectRealtime } from "@/services/realtime";
import { useAuthStore } from "@/store/authStore";
import PageLoader from "@/components/PageLoader";

// =====================================================
// TYPES & HELPERS
// =====================================================

type Sender = {
  id: number;
  first_name?: string;
  last_name?: string;
  role?: string;
  profile_image?: string | null;
};

type Message = {
  id: number;
  is_read: boolean;
  status?: "sending" | "sent" | "failed";

  message: {
    id?: number;
    message: string;
    sender_id: number;
    sender?: Sender;
    conversation_key?: string;
  };
};

type ChatMode = "frontdesk" | "support";

const pairKey = (a: number, b: number) => `${Math.min(a, b)}-${Math.max(a, b)}`;

const fullName = (u?: Sender) =>
  [u?.first_name, u?.last_name].filter(Boolean).join(" ");

const senderName = (s?: Sender) => fullName(s) || "Staff";

const roleLabel = (role?: string) => {
  const r = (role || "").toLowerCase().trim();
  if (r === "admin" || r === "administrator") return "Admin";
  if (!r) return "";
  return r.charAt(0).toUpperCase() + r.slice(1);
};

// profile_image: full URL o path lang (hal. "profiles/abc.jpg")
const imageUrl = (path?: string | null) => {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;

  const base = String(api.defaults?.baseURL || "")
    .replace(/\/api\/?$/, "")
    .replace(/\/$/, "");

  return `${base}/storage/${path.replace(/^\/+/, "").replace(/^storage\//, "")}`;
};

const keyExtractor = (item: Message) => String(item.id);

// =====================================================
// KEYBOARD HOOK
// =====================================================

function useKeyboard() {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const onShow = (e: KeyboardEvent) => setHeight(e.endCoordinates.height);
    const onHide = () => setHeight(0);

    const subs = [
      Keyboard.addListener(showEvent, onShow),
      Keyboard.addListener(hideEvent, onHide),
    ];

    return () => subs.forEach((s) => s.remove());
  }, []);

  return height;
}

// =====================================================
// STATIC STYLES
// =====================================================

const styles = StyleSheet.create({
  bubbleBase: {
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 12,
    maxWidth: "80%",
  },
  bubbleMine: {
    backgroundColor: "#1a4a35",
    borderBottomRightRadius: 4,
  },
  bubbleOther: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: "rgba(26,74,53,0.1)",
    borderBottomLeftRadius: 4,
  },
  listContent: {
    padding: 20,
    paddingBottom: 20,
  },
});

// =====================================================
// HEADER
// support mode  -> front desk icon (balik sa front desk)
// frontdesk mode -> headset icon (diretso sa Support chat)
// May badge kapag may unread sa kabilang chat.
// =====================================================

const ChatHeader = memo(function ChatHeader({
  name,
  mode,
  badge,
  showAction,
  onBack,
  onAction,
}: {
  name: string;
  mode: ChatMode;
  badge: number;
  showAction: boolean;
  onBack: () => void;
  onAction: () => void;
}) {
  const insets = useSafeAreaInsets();

  return (
    <LinearGradient
      colors={["#0d2e1f", "#1a4a35", "#0d2e1f"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        paddingTop: insets.top + 12,
        paddingBottom: 18,
        paddingHorizontal: 20,
        borderBottomLeftRadius: 28,
        borderBottomRightRadius: 28,
        overflow: "hidden",
      }}
    >
      <View
        className="absolute rounded-full border border-white/5"
        style={{ width: 160, height: 160, top: -60, right: -40 }}
      />

      <View className="flex-row items-center">
        <TouchableOpacity
          onPress={onBack}
          className="w-9 h-9 rounded-full bg-white/10 border border-white/10 justify-center items-center"
        >
          <Ionicons name="chevron-back" size={20} color="#c9a96e" />
        </TouchableOpacity>

        <View className="w-10 h-10 rounded-full bg-[#c9a96e]/20 border border-[#c9a96e]/40 justify-center items-center ml-3">
          {mode === "support" ? (
            <MaterialCommunityIcons
              name="face-agent"
              size={24}
              color="#c9a96e"
            />
          ) : (
            <Ionicons name="person" size={20} color="#c9a96e" />
          )}
        </View>

        <View className="ml-3 flex-1">
          <Text
            className="text-white text-lg"
            numberOfLines={1}
            style={{ fontFamily: "Georgia" }}
          >
            {name || "Agent"}
          </Text>

          <View className="flex-row items-center gap-1.5 mt-0.5">
            <View className="w-1.5 h-1.5 rounded-full bg-[#c9a96e]" />

            <Text className="text-white/50 text-[11px] tracking-widest uppercase">
              {mode === "support" ? "Support" : "Front Desk"}
            </Text>
          </View>
        </View>

        {showAction && (
          <TouchableOpacity
            onPress={onAction}
            activeOpacity={0.8}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            className="w-9 h-9 rounded-full bg-[#c9a96e]/20 border border-[#c9a96e]/40 justify-center items-center"
          >
            <Ionicons
              name={mode === "support" ? "bed-outline" : "headset-outline"}
              size={18}
              color="#c9a96e"
            />

            {badge > 0 && (
              <View
                style={{
                  position: "absolute",
                  top: -6,
                  right: -6,
                  minWidth: 18,
                  height: 18,
                  borderRadius: 9,
                  backgroundColor: "#ef4444",
                  justifyContent: "center",
                  alignItems: "center",
                  paddingHorizontal: 4,
                  borderWidth: 1.5,
                  borderColor: "#0d2e1f",
                }}
              >
                <Text
                  style={{ color: "#fff", fontSize: 10, fontWeight: "bold" }}
                >
                  {badge > 99 ? "99+" : badge}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        )}
      </View>
    </LinearGradient>
  );
});

// =====================================================
// MESSAGE ITEM
// =====================================================

const Avatar = memo(function Avatar({ mode }: { mode: ChatMode }) {
  return (
    <View className="w-8 h-8 rounded-full bg-[#1a4a35] border border-[#c9a96e]/40 justify-center items-center mr-2">
      {mode === "support" ? (
        <MaterialCommunityIcons name="face-agent" size={18} color="#c9a96e" />
      ) : (
        <Ionicons name="person" size={16} color="#c9a96e" />
      )}
    </View>
  );
});

// SARILING AVATAR: profile_image kung meron, initial/icon kung wala o nag-fail
const MyAvatar = memo(function MyAvatar({
  uri,
  initial,
}: {
  uri: string | null;
  initial: string;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <View className="w-8 h-8 rounded-full bg-[#c9a96e]/20 border border-[#c9a96e]/50 justify-center items-center ml-2 overflow-hidden">
      {uri && !failed ? (
        <Image
          source={{ uri }}
          style={{ width: "100%", height: "100%" }}
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
      ) : initial ? (
        <Text
          className="text-[#1a4a35] text-xs font-bold"
          style={{ fontFamily: "Georgia" }}
        >
          {initial}
        </Text>
      ) : (
        <Ionicons name="person" size={16} color="#1a4a35" />
      )}
    </View>
  );
});

const MessageItem = memo(function MessageItem({
  item,
  isMe,
  showLabel,
  showStatus,
  mode,
  myImage,
}: {
  item: Message;
  isMe: boolean;
  showLabel: boolean;
  showStatus: boolean;
  mode: ChatMode;
  myImage?: string | null;
}) {
  // MESSAGE NG KAUSAP: avatar sa kaliwa ng bubble
  if (!isMe) {
    return (
      <View className="mb-3 flex-row items-end">
        <Avatar mode={mode} />

        <View style={{ maxWidth: "78%" }}>
          {showLabel && (
            <Text className="text-[10px] text-[#1a4a35]/50 mb-1 ml-1">
              {senderName(item.message.sender)}
              {item.message.sender?.role
                ? ` · ${roleLabel(item.message.sender.role)}`
                : ""}
            </Text>
          )}

          <View
            style={[
              styles.bubbleBase,
              styles.bubbleOther,
              { maxWidth: "100%" },
            ]}
          >
            <Text className="text-[15px] text-[#1a4a35]">
              {item.message.message}
            </Text>
          </View>
        </View>
      </View>
    );
  }

  // MESSAGE KO: avatar (initial ng pangalan ko) sa kanan ng bubble
  const myInitial = (item.message.sender?.first_name || "")
    .charAt(0)
    .toUpperCase();

  return (
    <View className="mb-3 flex-row items-end justify-end">
      <View style={{ maxWidth: "78%" }} className="items-end">
        <View
          style={[styles.bubbleBase, styles.bubbleMine, { maxWidth: "100%" }]}
        >
          <Text className="text-[15px] text-white">{item.message.message}</Text>
        </View>

        {showStatus && (
          <View className="flex-row items-center mt-1.5 mr-1 gap-1">
            {item.status === "sent" && item.is_read && (
              <View className="w-1 h-1 rounded-full bg-[#c9a96e]" />
            )}

            <Text
              className={`text-[11px] tracking-wide ${
                item.status === "failed" ? "text-red-500" : "text-[#1a4a35]/40"
              }`}
            >
              {item.status === "sending" && "Sending..."}
              {item.status === "failed" && "Failed to send"}
              {item.status === "sent" && (item.is_read ? "Seen" : "Sent")}
            </Text>
          </View>
        )}
      </View>

      <MyAvatar
        uri={imageUrl(myImage ?? item.message.sender?.profile_image)}
        initial={myInitial}
      />
    </View>
  );
});

// =====================================================
// CHAT INPUT
// =====================================================

const ChatInput = memo(function ChatInput({
  onSend,
  keyboardVisible,
  prefill,
}: {
  onSend: (text: string) => void;
  keyboardVisible: boolean;
  prefill?: { text: string; n: number };
}) {
  const insets = useSafeAreaInsets();

  const [text, setText] = useState(prefill?.text || "");
  const [inputHeight, setInputHeight] = useState(45);

  useEffect(() => {
    if (prefill?.text) setText(prefill.text);
  }, [prefill?.n]);

  const canSend = text.trim().length > 0;

  const handleSend = () => {
    const value = text.trim();
    if (!value) return;

    onSend(value);
    setText("");
    setInputHeight(45);
  };

  return (
    <View
      className="bg-white border-t border-[#1a4a35]/10"
      style={{
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: keyboardVisible ? 8 : Math.max(insets.bottom, 8),
      }}
    >
      <View className="flex-row items-end">
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Type a message..."
          placeholderTextColor="rgba(26,74,53,0.35)"
          multiline
          maxLength={500}
          onContentSizeChange={(e) => {
            const h = Math.round(e.nativeEvent.contentSize.height);
            const next = Math.min(140, Math.max(45, h));

            setInputHeight((prev) => (prev === next ? prev : next));
          }}
          style={{
            height: inputHeight,
            minHeight: 45,
            maxHeight: 140,
            textAlignVertical: "top",
            paddingTop: 12,
            paddingBottom: 10,
            marginBottom: 15,
            includeFontPadding: true,
          }}
          className="flex-1 bg-[#faf8f3] rounded-3xl px-4 mr-2 text-[15px] text-[#1a4a35] border border-[#1a4a35]/10"
        />

        <TouchableOpacity
          onPress={handleSend}
          disabled={!canSend}
          activeOpacity={0.85}
          style={{
            height: 45,
            width: 45,
            borderRadius: 22.5,
            overflow: "hidden",
            marginBottom: 15,
          }}
        >
          {canSend ? (
            <LinearGradient
              colors={["#1a4a35", "#0d2e1f"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                flex: 1,
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <Ionicons name="arrow-up" size={20} color="#c9a96e" />
            </LinearGradient>
          ) : (
            <View className="flex-1 justify-center items-center bg-[#1a4a35]/10">
              <Ionicons name="arrow-up" size={20} color="rgba(26,74,53,0.3)" />
            </View>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
});

// =====================================================
// MAIN SCREEN
// =====================================================

export default function Chat() {
  const { user } = useAuthStore();
  const router = useRouter();
  const params = useLocalSearchParams();
  const insets = useSafeAreaInsets();

  const myId = user?.id as number;
  const isGuest = (user?.role || "").toLowerCase() === "guest";

  const otherUserId = params.userId as string;
  const otherId = Number(otherUserId);
  const name = (params.name as string) || "";

  // Galing sa Home = "frontdesk". Galing sa Support = "support".
  const mode: ChatMode = params.mode === "support" ? "support" : "frontdesk";

  // galing sa Front Desk button kapag walang naka-shift (fallback sa admin)
  const isFallback = params.fallback === "1";

  const threadKey = useMemo(() => pairKey(myId, otherId), [myId, otherId]);

  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);

  // PULL TO REFRESH
  const [refreshing, setRefreshing] = useState(false);

  // SUPPORT (pang-iwas sa double tap)
  const [supportLoading, setSupportLoading] = useState(false);
  const [prefill, setPrefill] = useState({
    text: (params.prefill as string) || "",
    n: 0,
  });

  // KABILANG CHAT (support <-> front desk): id at unread count
  const [counterpartId, setCounterpartId] = useState<number | null>(null);
  const [badge, setBadge] = useState(0);

  // KEYBOARD
  const keyboardHeight = useKeyboard();
  const keyboardVisible = keyboardHeight > 0;

  const keyboardOffset = keyboardVisible
    ? Platform.OS === "ios"
      ? Math.max(keyboardHeight - insets.bottom, 0)
      : keyboardHeight
    : 0;

  const flatListRef = useRef<FlatList<Message>>(null);
  const didInitialScroll = useRef(false);

  useEffect(() => {
    if (!keyboardVisible) return;

    const t = setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 100);

    return () => clearTimeout(t);
  }, [keyboardVisible]);

  // =====================================================
  // KABILANG CHAT: kunin kung sino at ilan ang unread
  // =====================================================

  // Sino ang kabilang chat? (support mode -> front desk, kung hindi -> admin)
  useEffect(() => {
    if (!isGuest || !myId) return;

    let active = true;

    api
      .get(mode === "support" ? "/chat/front-desk" : "/chat/support")
      .then((res) => {
        if (active) setCounterpartId(res.data?.user?.id ?? null);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [isGuest, myId, mode]);

  const refreshBadge = useCallback(async () => {
    // Kapag pareho ang kausap (fallback sa admin), walang badge
    if (!counterpartId || counterpartId === otherId) {
      setBadge(0);
      return;
    }

    try {
      const res = await api.get("/messages/conversations");
      const list: any[] = Array.isArray(res.data) ? res.data : [];

      const found = list.find((c) => c.user?.id === counterpartId);

      setBadge(found?.unread ?? 0);
    } catch {
      // huwag guluhin ang chat kapag nag-fail
    }
  }, [counterpartId, otherId]);

  useEffect(() => {
    if (!isGuest) return;

    refreshBadge();

    const id = setInterval(refreshBadge, 5000);

    return () => clearInterval(id);
  }, [isGuest, refreshBadge]);

  // =====================================================
  // OPEN SUPPORT (admin) - diretso, walang modal
  // =====================================================

  const openSupport = useCallback(
    async (text: string = "") => {
      if (supportLoading) return;

      setSupportLoading(true);

      try {
        const res = await api.get("/chat/support");
        const u = res.data?.user;

        if (!u) return;

        // si admin na ang kausap: i-prefill lang (kung may text)
        if (u.id === otherId) {
          if (text) setPrefill((p) => ({ text, n: p.n + 1 }));
          return;
        }

        router.replace({
          pathname: "/chat/[userId]",
          params: {
            userId: String(u.id),
            name: fullName(u),
            prefill: text,
            mode: "support",
          },
        });
      } catch (e) {
        console.log("support error:", e);
      } finally {
        setSupportLoading(false);
      }
    },
    [supportLoading, otherId, router],
  );

  // =====================================================
  // BALIK SA FRONT DESK
  // =====================================================

  const goFrontDesk = useCallback(async () => {
    try {
      const res = await api.get("/chat/front-desk");
      const u = res.data?.user;

      if (!u) return;

      router.replace({
        pathname: "/chat/[userId]",
        params: {
          userId: String(u.id),
          name: fullName(u),
          fallback: res.data?.is_fallback ? "1" : "0",
          mode: "frontdesk",
        },
      });
    } catch (e) {
      console.log("front desk error:", e);
    }
  }, [router]);

  // =====================================================
  // HEADER ACTION
  // support mode  -> front desk
  // frontdesk mode -> diretso sa Support chat
  // =====================================================

  const handleHeaderAction = useCallback(() => {
    if (mode === "support") {
      goFrontDesk();
      return;
    }

    Keyboard.dismiss();
    openSupport("");
  }, [mode, goFrontDesk, openSupport]);

  // =====================================================
  // FETCH MESSAGES
  // =====================================================

  const fetchMessages = useCallback(async () => {
    if (!myId) return;

    try {
      const res = await api.get(
        `/messages/conversation/${myId}/${otherUserId}`,
      );

      const data: any[] = Array.isArray(res.data) ? res.data : [];

      setMessages((prev) => {
        const statusById = new Map(prev.map((p) => [p.id, p.status]));

        return data.map((msg) => ({
          ...msg,
          status: statusById.get(msg.id) || "sent",
        }));
      });
    } catch (error) {
      console.log("FETCH ERROR:", error);
    } finally {
      setLoading(false);
    }
  }, [myId, otherUserId]);

  // =====================================================
  // PULL TO REFRESH
  // =====================================================

  const handleRefresh = useCallback(async () => {
    if (!myId) return;

    setRefreshing(true);

    try {
      await fetchMessages();

      api.put(`/messages/read/${myId}/${otherUserId}`).catch(() => {});

      if (isGuest) refreshBadge();
    } finally {
      setRefreshing(false);
    }
  }, [myId, otherUserId, fetchMessages, isGuest, refreshBadge]);

  // =====================================================
  // INITIAL LOAD / FOCUS
  // =====================================================

  useFocusEffect(
    useCallback(() => {
      let active = true;

      (async () => {
        await fetchMessages();

        if (!active || !myId) return;

        api.put(`/messages/read/${myId}/${otherUserId}`).catch(() => {});
      })();

      return () => {
        active = false;
      };
    }, [fetchMessages, myId, otherUserId]),
  );

  // =====================================================
  // SEND MESSAGE
  // =====================================================

  const sendMessage = useCallback(
    async (messageToSend: string) => {
      if (!myId) return;

      const tempId = Date.now();

      setMessages((prev) => [
        ...prev,
        {
          id: tempId,
          message: {
            message: messageToSend,
            sender_id: myId,
            sender: user,
          },
          is_read: false,
          status: "sending",
        },
      ]);

      try {
        const res = await api.post("/messages", {
          sender_id: myId,
          content: messageToSend,
          targets: [{ target_id: otherId }],
        });

        const messageData = res.data.data;
        const realTarget = messageData.targets[0];

        setMessages((prev) =>
          prev.map((m) =>
            m.id === tempId
              ? {
                  ...m,
                  id: realTarget.id,
                  is_read: realTarget.is_read,
                  message: {
                    id: messageData.id,
                    message: messageData.message,
                    sender_id: messageData.sender_id,
                    sender: user,
                    conversation_key: messageData.conversation_key,
                  },
                  status: "sent",
                }
              : m,
          ),
        );
      } catch (err) {
        console.log(err);

        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...m, status: "failed" } : m)),
        );
      }
    },
    [myId, otherId, user],
  );

  // =====================================================
  // REALTIME
  // =====================================================

  useEffect(() => {
    if (!myId) return;

    const disconnect = connectRealtime(
      myId,

      () => {},

      () => {},

      (payload) => {
        const raw = payload?.message;

        if (!raw?.id) return;

        // Hindi ito ang open thread: baka reply ito sa kabilang chat
        if (raw.message?.conversation_key !== threadKey) {
          if (isGuest) refreshBadge();
          return;
        }

        const incoming: Message = {
          id: raw.id,
          is_read: raw.is_read,
          status: "sent",
          message: raw.message,
        };

        setMessages((prev) => {
          const exists = prev.some(
            (m) =>
              m.id === incoming.id ||
              (m.message?.id && m.message.id === incoming.message?.id),
          );

          return exists ? prev : [...prev, incoming];
        });

        api.put(`/messages/read/${myId}/${otherUserId}`).catch(() => {});
      },

      () => {},
    );

    return () => {
      disconnect?.();
    };
  }, [myId, threadKey, otherUserId, isGuest, refreshBadge]);

  // =====================================================
  // SCROLL
  // =====================================================

  const handleContentSizeChange = useCallback(() => {
    flatListRef.current?.scrollToEnd({ animated: didInitialScroll.current });
    didInitialScroll.current = true;
  }, []);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) router.back();
  }, [router]);

  // =====================================================
  // LIST
  // =====================================================

  const lastId = messages.length ? messages[messages.length - 1].id : null;

  const renderItem = useCallback(
    ({ item }: { item: Message }) => {
      const senderId = item.message.sender_id;
      const isMe = senderId === myId;

      return (
        <MessageItem
          item={item}
          isMe={isMe}
          showLabel={!isMe && senderId !== otherId}
          showStatus={isMe && item.id === lastId}
          mode={mode}
          myImage={(user as any)?.profile_image}
        />
      );
    },
    [myId, otherId, lastId, mode, user],
  );

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <View className="flex-1 bg-[#faf8f3]">
      <ChatHeader
        name={name}
        mode={mode}
        badge={badge}
        showAction={isGuest}
        onBack={handleBack}
        onAction={handleHeaderAction}
      />

      <View style={{ flex: 1, paddingBottom: keyboardOffset }}>
        {isFallback && (
          <View className="mx-5 mt-3 rounded-xl bg-[#c9a96e]/15 border border-[#c9a96e]/30 px-3 py-2">
            <Text className="text-[12px] text-[#1a4a35]">
              Front desk is currently unavailable. You are connected to our
              admin.
            </Text>
          </View>
        )}

        <View className="flex-1">
          {/* BACKGROUND ICON: support = headset, front desk = bed */}
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: 0,
              right: 0,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Image
              source={require("@/assets/logoL.png")}
              resizeMode="contain"
              style={{ width: 520, height: 520, opacity: 0.08 }}
            />

            {/* ICON: nakapatong sa gitna ng logo */}
            <View style={{ position: "absolute" }}>
              {mode === "support" ? (
                <MaterialCommunityIcons
                  name="face-agent"
                  size={120}
                  color="#1a4a35"
                  style={{ opacity: 0.12 }}
                />
              ) : (
                <Ionicons
                  name="bed-outline"
                  size={110}
                  color="#1a4a35"
                  style={{ opacity: 0.12 }}
                />
              )}
            </View>
          </View>

          {loading ? (
            <View style={{ flex: 1, overflow: "hidden" }}>
              <PageLoader
                label="Loading messages..."
                size={90}
                backgroundColor="#faf8f3"
              />
            </View>
          ) : (
            <FlatList
              ref={flatListRef}
              data={messages}
              renderItem={renderItem}
              keyExtractor={keyExtractor}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={
                Platform.OS === "ios" ? "interactive" : "on-drag"
              }
              contentContainerStyle={[
                styles.listContent,
                messages.length === 0 && { flexGrow: 1 },
              ]}
              showsVerticalScrollIndicator={false}
              onContentSizeChange={handleContentSizeChange}
              initialNumToRender={20}
              maxToRenderPerBatch={10}
              windowSize={10}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={handleRefresh}
                  tintColor="#1a4a35"
                  colors={["#1a4a35"]}
                  progressBackgroundColor="#ffffff"
                />
              }
            />
          )}
        </View>

        <ChatInput
          onSend={sendMessage}
          keyboardVisible={keyboardVisible}
          prefill={prefill}
        />
      </View>
    </View>
  );
}
