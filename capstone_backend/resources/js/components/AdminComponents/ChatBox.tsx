import { useRef, useEffect, useState } from "react";
import { Loader2, Send } from "lucide-react";
import api from "@/services/api";
import Echo from "@/services/echo";
import InlineLoader from "@/components/InlineLoader";

type ChatBoxProps = {
    userId: number;
    userName: string;
    userRole?: string;
    userProfileImage?: string | null;
    onClose: () => void;
    onMessageSent?: (msg: string) => void;
};

export default function ChatBox({
    userId,
    userName,
    userRole,
    userProfileImage,
    onClose,
    onMessageSent,
}: ChatBoxProps) {
    const currentUser = JSON.parse(localStorage.getItem("user") || "null");

    // =====================================
    // IMAGE URL
    // =====================================

    const getImageUrl = (img?: string | null) => {
        if (!img) return null;

        if (img.startsWith("http")) return img;

        const baseURL =
            api.defaults.baseURL ||
            import.meta.env.VITE_API_URL ||
            window.location.origin;

        const API_BASE = baseURL.replace(/\/api\/?$/, "");

        const path = img.replace(/^\/+/, "");

        if (path.startsWith("storage/")) {
            return `${API_BASE}/${path}`;
        }

        return `${API_BASE}/storage/${path}`;
    };

    // =====================================
    // INITIALS FALLBACK
    // =====================================

    const getInitials = (name?: string) => {
        return (
            name
                ?.trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((part: string) => part[0])
                .join("")
                .toUpperCase() || "U"
        );
    };

    const getCurrentUserName = () => {
        if (currentUser?.first_name && currentUser?.last_name) {
            return `${currentUser.first_name} ${currentUser.last_name}`;
        }

        return currentUser?.name || currentUser?.first_name || "You";
    };

    // =====================================
    // AVATAR COMPONENT
    // =====================================

    const ProfileAvatar = ({
        image,
        name,
        isMine = false,
        size = "h-8 w-8",
    }: {
        image?: string | null;
        name?: string;
        isMine?: boolean;
        size?: string;
    }) => {
        const [imageFailed, setImageFailed] = useState(false);

        const imageUrl = getImageUrl(image);

        return (
            <div
                className={`
                    ${size}
                    shrink-0 overflow-hidden rounded-full
                    flex items-center justify-center
                    ${
                        isMine
                            ? "bg-emerald-50 ring-1 ring-emerald-100"
                            : "bg-slate-100 ring-1 ring-slate-200"
                    }
                `}
            >
                {imageUrl && !imageFailed ? (
                    <img
                        src={imageUrl}
                        alt={name || "User profile"}
                        className="block h-full w-full object-cover"
                        style={{
                            objectPosition: "center 20%",
                        }}
                        onError={() => setImageFailed(true)}
                    />
                ) : (
                    <span
                        className={`
                            text-[11px] font-semibold
                            ${isMine ? "text-emerald-700" : "text-slate-600"}
                        `}
                    >
                        {getInitials(name)}
                    </span>
                )}
            </div>
        );
    };

    // =====================================
    // STATES
    // =====================================

    const [messages, setMessages] = useState<any[]>([]);
    const [newMessage, setNewMessage] = useState("");

    const [loadingMessages, setLoadingMessages] = useState(true);
    const [sendingMessage, setSendingMessage] = useState(false);

    const bottomRef = useRef<HTMLDivElement | null>(null);
    const isAtBottom = useRef(true);

    // =====================================
    // AUTO SCROLL
    // =====================================

    useEffect(() => {
        if (!bottomRef.current) return;

        if (isAtBottom.current) {
            bottomRef.current.scrollTop = bottomRef.current.scrollHeight;
        }
    }, [messages]);

    // =====================================
    // MARK AS READ
    // =====================================

    const markAsRead = async () => {
        try {
            await api.put(`/messages/read/${currentUser.id}/${userId}`);
        } catch (err) {
            console.error("Failed to mark messages as read:", err);
        }
    };

    // =====================================
    // FETCH MESSAGES
    // =====================================

    const fetchMessages = async () => {
        if (!currentUser?.id) return;

        setLoadingMessages(true);

        try {
            await markAsRead();

            const res = await api.get(
                `/messages/conversation/${currentUser.id}/${userId}`,
            );

            const newData = Array.isArray(res.data) ? res.data : [];

            setMessages(newData);
        } catch (err) {
            console.error("Failed to fetch messages:", err);
            setMessages([]);
        } finally {
            setLoadingMessages(false);
        }
    };

    // =====================================
    // REALTIME
    // =====================================

    useEffect(() => {
        if (!userId || !currentUser?.id) return;

        fetchMessages();

        console.log("CHATBOX LISTENING:", `chat.${currentUser.id}`);

        const channel = Echo.channel(`chat.${currentUser.id}`);

        const handler = (e: any) => {
            console.log("CHATBOX REALTIME:", e);

            const raw = e.message;

            // Only receive messages from selected user
            if (!raw?.id || Number(raw.message?.sender_id) !== Number(userId)) {
                return;
            }

            const incoming = {
                id: raw.id,
                is_read: raw.is_read,
                status: "sent",
                message: raw.message,
            };

            setMessages((prev) => {
                const exists = prev.some((m) => m.id === incoming.id);

                if (exists) return prev;

                return [...prev, incoming];
            });

            markAsRead();
        };

        channel.listen(".MessageSent", handler);

        return () => {
            channel.stopListening(".MessageSent", handler);
        };

        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId]);

    // =====================================
    // SEND MESSAGE
    // =====================================

    const sendMessage = async () => {
        if (!newMessage.trim() || sendingMessage) return;
        if (!currentUser?.id) return;

        const messageToSend = newMessage.trim();
        const tempId = Date.now();

        // Optimistic UI
        setMessages((prev) => [
            ...prev,
            {
                id: tempId,
                message: {
                    message: messageToSend,
                    sender_id: currentUser.id,
                },
                is_read: false,
                status: "sending",
            },
        ]);

        setNewMessage("");
        setSendingMessage(true);

        try {
            const res = await api.post("/messages", {
                sender_id: currentUser.id,
                content: messageToSend,
                targets: [
                    {
                        target_id: userId,
                    },
                ],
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
                                  message: messageData.message,
                                  sender_id: messageData.sender_id,
                              },
                              status: "sent",
                          }
                        : m,
                ),
            );

            if (onMessageSent) {
                onMessageSent(messageToSend);
            }
        } catch (err) {
            console.error("Failed to send message:", err);

            setMessages((prev) =>
                prev.map((m) =>
                    m.id === tempId
                        ? {
                              ...m,
                              status: "failed",
                          }
                        : m,
                ),
            );
        } finally {
            setSendingMessage(false);
        }
    };

    // =====================================
    // RENDER
    // =====================================

    return (
        <div className="fixed bottom-4 right-4 z-50 flex h-96 w-80 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
            {/* =====================================
                HEADER
            ===================================== */}

            <div className="flex shrink-0 items-center justify-between bg-emerald-600 px-3 py-3 text-white">
                <div className="flex min-w-0 items-center gap-2">
                    <ProfileAvatar
                        image={userProfileImage}
                        name={userName}
                        size="h-9 w-9"
                    />

                    <div className="flex min-w-0 flex-col">
                        <span className="truncate text-sm font-semibold leading-5">
                            {userName}
                        </span>

                        {userRole && (
                            <span className="text-[11px] leading-4 text-emerald-100">
                                {userRole}
                            </span>
                        )}
                    </div>
                </div>

                <button
                    onClick={onClose}
                    className="ml-2 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white transition hover:bg-emerald-700"
                >
                    ✕
                </button>
            </div>

            {/* =====================================
                MESSAGES
            ===================================== */}

            <div
                ref={bottomRef}
                onScroll={(e) => {
                    const el = e.currentTarget;

                    const isBottom =
                        el.scrollHeight - el.scrollTop <= el.clientHeight + 20;

                    isAtBottom.current = isBottom;
                }}
                className="flex-1 overflow-y-auto px-3 py-4"
            >
                {loadingMessages ? (
                    <InlineLoader
                        size={48}
                        label="Loading messages..."
                        className="h-full"
                    />
                ) : messages.length === 0 ? (
                    /* EMPTY STATE */

                    <div className="flex h-full items-center justify-center">
                        <div className="text-center">
                            <p className="text-sm text-slate-400">
                                No messages yet
                            </p>

                            <p className="mt-1 text-xs text-slate-300">
                                Start a conversation with {userName}
                            </p>
                        </div>
                    </div>
                ) : (
                    /* MESSAGE LIST */

                    <div className="flex flex-col gap-2">
                        {messages.map((m, index) => {
                            const isMine =
                                Number(m.message?.sender_id) ===
                                Number(currentUser.id);

                            const isLast = index === messages.length - 1;

                            const messageText =
                                m.message?.message || "No message";

                            return (
                                <div
                                    key={m.id}
                                    className={`flex w-full items-end gap-2 ${
                                        isMine ? "justify-end" : "justify-start"
                                    }`}
                                >
                                    {/* RECEIVER AVATAR */}

                                    {!isMine && (
                                        <ProfileAvatar
                                            image={userProfileImage}
                                            name={userName}
                                        />
                                    )}

                                    {/* MESSAGE CONTENT */}

                                    <div
                                        className={`flex max-w-[75%] flex-col ${
                                            isMine ? "items-end" : "items-start"
                                        }`}
                                    >
                                        {/* MESSAGE BUBBLE */}

                                        <div
                                            className={`break-words whitespace-pre-wrap px-3 py-2 text-sm leading-relaxed shadow-sm ${
                                                isMine
                                                    ? "rounded-2xl rounded-br-md bg-emerald-600 text-white"
                                                    : "rounded-2xl rounded-bl-md bg-slate-100 text-slate-800"
                                            }`}
                                        >
                                            {messageText}
                                        </div>

                                        {/* MESSAGE STATUS */}

                                        {isMine && isLast && (
                                            <div className="mt-1 px-1 text-[10px] text-slate-400">
                                                {m.status === "sending" &&
                                                    "Sending..."}

                                                {m.status === "failed" &&
                                                    "Failed"}

                                                {m.status === "sent" &&
                                                    (m.is_read
                                                        ? "Seen"
                                                        : "Sent")}
                                            </div>
                                        )}
                                    </div>

                                    {/* CURRENT USER AVATAR */}

                                    {isMine && (
                                        <ProfileAvatar
                                            image={currentUser?.profile_image}
                                            name={getCurrentUserName()}
                                            isMine
                                        />
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* =====================================
                INPUT
            ===================================== */}

            <div className="shrink-0 border-t border-slate-100 bg-white p-2.5">
                <div className="flex items-end gap-2">
                    <textarea
                        value={newMessage}
                        onChange={(e) => {
                            setNewMessage(e.target.value);

                            e.target.style.height = "auto";

                            const maxHeight = 120;

                            e.target.style.height =
                                Math.min(e.target.scrollHeight, maxHeight) +
                                "px";
                        }}
                        onKeyDown={(e) => {
                            if (
                                e.key === "Enter" &&
                                !e.shiftKey &&
                                newMessage.trim()
                            ) {
                                e.preventDefault();
                                sendMessage();
                            }
                        }}
                        disabled={sendingMessage || loadingMessages}
                        className="min-h-[38px] max-h-[120px] flex-1 resize-none overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm leading-5 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-1 focus:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
                        placeholder={sendingMessage ? "Sending..." : "Type..."}
                        rows={1}
                    />

                    <button
                        type="button"
                        onClick={sendMessage}
                        disabled={
                            !newMessage.trim() ||
                            sendingMessage ||
                            loadingMessages
                        }
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white transition hover:bg-emerald-700 disabled:pointer-events-none disabled:opacity-40"
                    >
                        {sendingMessage ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            <Send className="h-4 w-4" />
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
