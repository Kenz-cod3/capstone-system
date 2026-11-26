import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import api from "@/services/api";
import Echo from "@/services/echo";

type Message = {
    id: number;
    message: {
        message: string;
        sender_id: number;
    };
    status?: "sending" | "sent" | "failed";
};

export default function ChatPage() {
    const { userId } = useParams();
    const parsedUserId = Number(userId);
    const currentUser = JSON.parse(localStorage.getItem("user")!);

    const [messages, setMessages] = useState<Message[]>([]);
    const [newMessage, setNewMessage] = useState("");
    const [sending, setSending] = useState(false);

    const bottomRef = useRef<HTMLDivElement | null>(null);

    // 🔥 FETCH MESSAGES
    const fetchMessages = async () => {
        if (!parsedUserId || !currentUser?.id) return;

        try {
            const res = await api.get(
                `/messages/conversation/${currentUser.id}/${parsedUserId}`,
            );

            setMessages(Array.isArray(res.data) ? res.data : []);
        } catch (err) {
            console.error("❌ FETCH ERROR:", err);
            setMessages([]);
        }
    };

    // 🔥 INITIAL LOAD
    useEffect(() => {
        fetchMessages();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [parsedUserId, currentUser?.id]);

    // 🔥 REALTIME
    useEffect(() => {
        if (!currentUser?.id || !parsedUserId) return;

        console.log("💬 CHAT PAGE LISTENING:", `chat.${currentUser.id}`);

        const channel = Echo.channel(`chat.${currentUser.id}`);

        const handler = (e: any) => {
            console.log("🔥 REALTIME MESSAGE:", e);

            const raw = e.message ?? e;

            if (!raw?.id) return;

            const senderId = Number(raw?.sender_id);
            const receiverId = Number(
                raw?.receiver_id ??
                    raw?.target_id ??
                    raw?.targets?.[0]?.target_id,
            );

            // Only messages that belong to THIS conversation
            const belongsHere =
                senderId === parsedUserId || receiverId === parsedUserId;

            if (!belongsHere) return;

            const incoming: Message = {
                id: raw.id,
                message: {
                    message: raw.message,
                    sender_id: raw.sender_id,
                },
                status: "sent",
            };

            setMessages((prev) => {
                // Replace optimistic message if it's ours and matches
                // by content + sender (so no duplicate)
                const optimisticIdx = prev.findIndex(
                    (m) =>
                        m.id > 1_000_000_000_000 && // tempId range
                        m.message?.sender_id === incoming.message.sender_id &&
                        m.message?.message === incoming.message.message,
                );

                if (optimisticIdx !== -1) {
                    const copy = [...prev];
                    copy[optimisticIdx] = incoming;
                    return copy;
                }

                const exists = prev.some((m) => m.id === incoming.id);
                if (exists) return prev;

                return [...prev, incoming];
            });
        };

        channel.listen(".MessageSent", handler);

        return () => {
            // Only remove this listener — don't nuke the channel
            // (Layout is also listening on it)
            channel.stopListening(".MessageSent", handler);
        };
    }, [parsedUserId, currentUser?.id]);

    // 🔥 AUTO SCROLL
    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    // 🔥 SEND MESSAGE
    const sendMessage = async () => {
        if (!newMessage.trim() || sending) return;

        const tempId = Date.now();

        const optimisticMessage: Message = {
            id: tempId,
            message: {
                message: newMessage.trim(),
                sender_id: currentUser.id,
            },
            status: "sending",
        };

        setMessages((prev) => [...prev, optimisticMessage]);

        const messageToSend = newMessage.trim();
        setNewMessage("");
        setSending(true);

        try {
            const res = await api.post("/messages", {
                sender_id: currentUser.id,
                content: messageToSend,
                targets: [
                    {
                        target_id: parsedUserId,
                        target_type: "App\\Models\\User",
                    },
                ],
            });

            // Replace optimistic row with the real one (avoids duplicates
            // when the realtime event for our own message arrives)
            const messageData = res.data?.data;
            const realTarget = messageData?.targets?.[0];
            const realId = realTarget?.id ?? messageData?.id ?? tempId;

            setMessages((prev) =>
                prev.map((m) =>
                    m.id === tempId
                        ? {
                              id: realId,
                              message: {
                                  message:
                                      messageData?.message ?? messageToSend,
                                  sender_id:
                                      messageData?.sender_id ??
                                      currentUser.id,
                              },
                              status: "sent",
                          }
                        : m,
                ),
            );
        } catch (err) {
            console.error("❌ SEND ERROR:", err);

            setMessages((prev) =>
                prev.map((m) =>
                    m.id === tempId ? { ...m, status: "failed" } : m,
                ),
            );
        } finally {
            setSending(false);
        }
    };

    // 🔥 HELPER: derive display info for the other user
    // (used in header; fallback only — you can pass via route state later)
    const headerName = `Chat #${parsedUserId}`;

    return (
        <div className="flex flex-col h-full bg-white">
            {/* 🔥 HEADER */}
            <div className="border-b border-gray-200 p-4 flex items-center justify-between">
                <h1 className="text-lg font-semibold text-gray-800">
                    {headerName}
                </h1>
            </div>

            {/* 🔥 MESSAGES */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-gray-50">
                {messages.length === 0 && (
                    <div className="text-center text-gray-400 mt-10">
                        No messages
                    </div>
                )}

                {messages.map((m, index) => {
                    const isMine = m.message?.sender_id === currentUser.id;
                    const isLast = index === messages.length - 1;

                    return (
                        <div
                            key={m.id}
                            className={`flex ${
                                isMine ? "justify-end" : "justify-start"
                            }`}
                        >
                            <div
                                className={`flex flex-col ${
                                    isMine ? "items-end" : "items-start"
                                } max-w-[75%]`}
                            >
                                <div
                                    className={`px-4 py-3 rounded-2xl text-sm shadow-sm break-words whitespace-pre-wrap ${
                                        isMine
                                            ? "bg-emerald-500 text-white rounded-br-md"
                                            : "bg-white text-gray-800 border border-gray-200 rounded-bl-md"
                                    } ${
                                        m.status === "failed"
                                            ? "opacity-70 ring-1 ring-red-300"
                                            : ""
                                    }`}
                                >
                                    {m.message?.message}
                                </div>

                                {isMine && isLast && m.status && (
                                    <div className="mt-1 px-1 text-[10px] text-slate-400">
                                        {m.status === "sending" && "Sending..."}
                                        {m.status === "failed" && "Failed"}
                                        {m.status === "sent" && "Sent"}
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}

                <div ref={bottomRef} />
            </div>

            {/* 🔥 INPUT */}
            <div className="border-t border-gray-200 p-4 bg-white">
                <div className="flex items-center gap-3">
                    <input
                        type="text"
                        value={newMessage}
                        onChange={(e) => setNewMessage(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                sendMessage();
                            }
                        }}
                        disabled={sending}
                        placeholder={
                            sending ? "Sending..." : "Type a message..."
                        }
                        className="flex-1 border border-gray-300 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-60"
                    />

                    <button
                        onClick={sendMessage}
                        disabled={!newMessage.trim() || sending}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-3 rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {sending ? "..." : "Send"}
                    </button>
                </div>
            </div>
        </div>
    );
}