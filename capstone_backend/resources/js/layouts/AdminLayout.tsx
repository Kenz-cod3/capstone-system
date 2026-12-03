import { useRef } from "react";
import { Outlet } from "react-router-dom";
import { useNavigate, useLocation } from "react-router-dom";
import React, { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import ChatBox from "@/components/AdminComponents/ChatBox";
import {
    LogOut,
    LayoutDashboard,
    CalendarDays,
    Users,
    Key,
    ClipboardList,
    PanelLeft,
    PanelRight,
    ChevronDown,
    Settings,
    Bell,
    ShoppingCart,
    UtensilsCrossed,
    MessageCircle,
    RefreshCw,
    ChevronRight,
    ChevronUp,
    Menu,
    X,
    TrendingUp,
    TrendingDown,
    Clock,
    ReceiptText, // <-- IDINAGDAG ITO
    ScrollText,
    HandCoins,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import SettingsModal from "@/components/AdminComponents/SettingsModal";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "@/components/ui/dialog";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import api, { API_BASE } from "@/services/api";
import logo from "../../images/logo1.png";
import Echo from "@/services/echo";
import NProgress from "nprogress";
import { toast } from "sonner";
import "nprogress/nprogress.css";

function NotificationGuestAvatar({
    src,
    name,
    loading,
}: {
    src?: string | null;
    name?: string | null;
    loading?: boolean;
}) {
    const [status, setStatus] = useState<"loading" | "loaded" | "error">(
        src ? "loading" : "error",
    );
    const imgRef = useRef<HTMLImageElement | null>(null);

    useEffect(() => {
        if (!src) {
            setStatus("error");
            return;
        }
        if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
            setStatus("loaded");
        } else {
            setStatus("loading");
        }
    }, [src]);

    // Naglo-load pa ang booking data
    if (loading) {
        return <div className="avatar-skeleton h-8 w-8 shrink-0" />;
    }

    // Walang image (walk-in) o nag-error: letter
    if (!src || status === "error") {
        return (
            <div className="h-8 w-8 shrink-0 rounded-full bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center uppercase">
                {name?.[0] || "G"}
            </div>
        );
    }

    return (
        <div className="relative h-8 w-8 shrink-0">
            {status === "loading" && (
                <div className="avatar-skeleton h-8 w-8" />
            )}
            <img
                ref={imgRef}
                src={src}
                alt=""
                onLoad={() => setStatus("loaded")}
                onError={() => setStatus("error")}
                className="h-8 w-8 rounded-full object-cover"
                style={{ display: status === "loaded" ? "block" : "none" }}
            />
        </div>
    );
}

const AdminLayout = ({
    children,
    pageTitle,
}: {
    children?: React.ReactNode;
    pageTitle?: string;
}) => {
    const [isSidebarOpen, setSidebarOpen] = useState(() => {
        const savedState = localStorage.getItem("adminSidebarOpen");
        // On mobile, default to closed
        const isMobile =
            typeof window !== "undefined" && window.innerWidth < 1024;
        if (isMobile) return false;
        return savedState !== null ? JSON.parse(savedState) : true;
    });
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [isTransitioning, setIsTransitioning] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);

    const [messages, setMessages] = useState<any[]>([]);
    const [chatFilter, setChatFilter] = useState<
        "all" | "guest" | "staff" | "cashier"
    >("all");
    const [unreadMessages, setUnreadMessages] = useState(0);
    const [isChatOpen, setIsChatOpen] = useState(false);

    const messageRef = useRef<HTMLDivElement | null>(null);
    const chatButtonRef = useRef<HTMLButtonElement | null>(null);
    const mobileMenuButtonRef = useRef<HTMLButtonElement | null>(null);

    const [messagesLoading, setMessagesLoading] = useState(false);

    const [activeChatUser, setActiveChatUser] = useState<{
        id: number;
        name: string;
        role: string;
        profileImage: string | null;
    } | null>(null);

    const chatDropdownRef = useRef<HTMLDivElement | null>(null);
    const chatBoxRef = useRef<HTMLDivElement | null>(null);

    const [notifications, setNotifications] = useState<any[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [isNotifOpen, setIsNotifOpen] = useState(false);
    const [limit, setLimit] = useState(10);
    const [expanded, setExpanded] = useState(false);

    const notifRef = useRef<HTMLDivElement | null>(null);
    const isScrolling = useRef(false);
    const notifScroll = useRef(0);
    const isFirstLoad = useRef(true);
    const isClickingNotif = useRef(false);
    const notifButtonRef = useRef<HTMLButtonElement | null>(null);
    const notifDropdownRef = useRef<HTMLDivElement | null>(null);
    const ignoreOutsideClick = useRef(false);
    const bookingCache = useRef<
        Record<string, { guestName: string | null; bookingInfo: any }>
    >({});
    const timeMapRef = useRef<{ [key: number]: string }>({});
    const [notificationsLoading, setNotificationsLoading] = useState(false);
    const [offset, setOffset] = useState(0);

    const [selectedNotification, setSelectedNotification] = useState<any>(null);
    const [guestName, setGuestName] = useState<string | null>(null);
    const [guestNameLoading, setGuestNameLoading] = useState(false);
    const [bookingInfo, setBookingInfo] = useState<{
        reference: string | null;
        rooms: string | null;
        roomTypes: string | null;
        actor: string | null;
        guestAvatar: string | null;
        guestType: "online" | "walk_in" | null;
    } | null>(null);

    // State for dropdown toggles
    const [openDropdowns, setOpenDropdowns] = useState<{
        [key: string]: boolean;
    }>(() => {
        const saved = localStorage.getItem("adminDropdowns");
        return saved
            ? JSON.parse(saved)
            : {
                  bookings: false,
                  users: false,
              };
    });

    const user =
        typeof window !== "undefined"
            ? JSON.parse(localStorage.getItem("user") || "null")
            : null;
    const location = useLocation();

    const routesMap: any = {
        "/dashboard": "Dashboard",
        "/reservation-monitor": "Reservation Monitor",
        "/messages": "Messages",
        "/bookings": "Bookings",
        "/booking-management": "Booking List",
        "/booking-transaction": "Booking Transaction",
        "/booking-addon-transaction": "Add-on Transactions",
        "/incidents": "Incidents Reports",
        "/walk-in-guests": "Walk-in Guests",
        "/rooms": "Rooms",
        "/expenses": "All Cash Transactions",
        "/cash-management": "Cash Collections",
        "/guests": "Online Guests",
        "/walkin-guest": "WalkIn Guest",
        "/staff": "System Users",
        "/housekeepers": "House Keepers",
        "/admin/menu": "Menu",
        "/admin/orders": "Order Reports",
        "/reports": "Reports",
        "/payment-logs": "Payment Logs",
        "/remittances": "Remittances",
    };

    const getPageTitle = () => {
        // Booking Details should still belong under Bookings
        // and should not display "Booking Details" in the breadcrumb.
        if (location.pathname.startsWith("/booking-details/")) {
            return "Bookings Details";
        }

        return routesMap[location.pathname] || "Dashboard";
    };

    useEffect(() => {
        const isMobile = window.innerWidth < 1024;
        if (!isMobile) {
            localStorage.setItem(
                "adminSidebarOpen",
                JSON.stringify(isSidebarOpen),
            );
        }
    }, [isSidebarOpen]);

    useEffect(() => {
        const handleResize = () => {
            const isMobile = window.innerWidth < 1024;
            if (!isMobile) {
                setIsMobileMenuOpen(false);
                const savedState = localStorage.getItem("adminSidebarOpen");
                if (savedState !== null) {
                    setSidebarOpen(JSON.parse(savedState));
                } else {
                    setSidebarOpen(true);
                }
            } else {
                setSidebarOpen(false);
                setIsMobileMenuOpen(false);
            }
        };
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, []);

    useEffect(() => {
        localStorage.setItem("adminDropdowns", JSON.stringify(openDropdowns));
    }, [openDropdowns]);

    useEffect(() => {
        setOpenDropdowns((prev: any) => ({
            ...prev,
            bookings: location.pathname.includes("booking")
                ? true
                : prev.bookings,
            users:
                location.pathname.includes("guest") ||
                location.pathname.includes("staff") ||
                location.pathname.includes("housekeeper")
                    ? true
                    : prev.users,
        }));
    }, [location.pathname]);

    const navigate = useNavigate();

    useEffect(() => {
        const token = localStorage.getItem("token");
        if (!token) {
            navigate("/login");
        }
    }, [navigate]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "f") {
                e.preventDefault();

                setIsTransitioning(true);

                setSidebarOpen((prev: boolean) => !prev);

                setTimeout(() => {
                    setIsTransitioning(false);
                }, 200);
            }
        };

        window.addEventListener("keydown", handleKeyDown);

        return () => {
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, []);

    const handleLogout = async () => {
        if (loggingOut) return;

        NProgress.start();
        setLoggingOut(true);

        try {
            await api.post("/auth/logout");
        } catch (err) {
            console.log("Logout API failed");
        } finally {
            localStorage.removeItem("token");
            localStorage.removeItem("user");

            navigate("/login");

            setTimeout(() => {
                NProgress.done();
            }, 200);
        }
    };

    const handleNavigation = (href: string) => {
        navigate(href);
        setIsMobileMenuOpen(false);
        // On mobile, close sidebar after navigation
        if (window.innerWidth < 1024) {
            setSidebarOpen(false);
        }
    };

    const toggleSidebar = (e: React.MouseEvent) => {
        e.stopPropagation();
        setIsTransitioning(true);
        setSidebarOpen(!isSidebarOpen);
        setTimeout(() => setIsTransitioning(false), 200);
    };

    const toggleMobileMenu = () => {
        setIsMobileMenuOpen(!isMobileMenuOpen);
    };

    const toggleDropdown = (dropdownName: string, e: React.MouseEvent) => {
        e.stopPropagation();
        setOpenDropdowns((prev) => ({
            ...prev,
            [dropdownName]: !prev[dropdownName],
        }));
    };

    const getUserInitials = () => {
        if (user?.first_name && user?.last_name) {
            return `${user.first_name[0]}${user.last_name[0]}`.toUpperCase();
        }
        if (user?.first_name) {
            return user.first_name[0].toUpperCase();
        }
        if (user?.name) {
            return user.name[0].toUpperCase();
        }
        if (user?.email) {
            return user.email[0].toUpperCase();
        }
        return "U";
    };

    const getDisplayName = () => {
        if (user?.first_name && user?.last_name) {
            return `${user.first_name} ${user.last_name}`;
        }
        if (user?.first_name) {
            return user.first_name;
        }
        if (user?.name) {
            return user.name;
        }
        return user?.email?.split("@")[0] || "Admin";
    };

    const isFetching = useRef(false);

    const fetchMessages = async () => {
        if (!user?.id || isFetching.current) return;

        isFetching.current = true;

        try {
            const res = await api.get(`/messages/conversations`);
            const data = Array.isArray(res.data) ? res.data : [];

            setMessages((prev) => {
                if (prev.length === data.length) {
                    let same = true;
                    for (let i = 0; i < prev.length; i++) {
                        if (prev[i].last_message !== data[i].last_message) {
                            same = false;
                            break;
                        }
                    }
                    if (same) return prev;
                }
                return data;
            });

            const unread = data.reduce((sum, c) => sum + (c.unread || 0), 0);
            setUnreadMessages((prev) => (prev === unread ? prev : unread));
        } catch (err) {
            console.error(err);
        } finally {
            isFetching.current = false;
        }
    };

    const getImageUrl = (img?: string | null) => {
        if (!img) return null;
        if (img.startsWith("http")) return img;
        if (img.includes("storage/")) {
            return `${API_BASE}/${img}`;
        }
        return `${API_BASE}/storage/${img}`;
    };

    const fetchNotifications = useCallback(async () => {
        if (!user?.id) return;
        if (document.visibilityState !== "visible") return;
        if (isScrolling.current) return;
        if (isClickingNotif.current) return;

        if (isFirstLoad.current) {
            setNotificationsLoading(true);
        }

        try {
            const scrollTop = notifRef.current?.scrollTop || 0;
            const prevHeight = notifRef.current?.scrollHeight || 0;

            const res = await api.get(
                `/notifications/user/${user.id}?limit=10&offset=${offset}`,
            );

            const notificationsData = (res.data || []).map((n: any) => {
                if (!timeMapRef.current[n.id]) {
                    timeMapRef.current[n.id] = timeAgo(n.created_at);
                }
                return {
                    ...n,
                    display_time: timeMapRef.current[n.id],
                };
            });

            setNotifications((prev) => {
                if (offset === 0) {
                    return notificationsData;
                }

                const existingIds = new Set(prev.map((n) => n.id));

                const merged = [
                    ...notificationsData.filter(
                        (n: any) => !existingIds.has(n.id),
                    ),
                    ...prev,
                ];

                return merged.slice(0, 20);
            });

            setTimeout(() => {
                if (notifRef.current && isClickingNotif.current) {
                    const newHeight = notifRef.current.scrollHeight;
                    notifRef.current.scrollTop =
                        scrollTop + (newHeight - prevHeight);
                    isClickingNotif.current = false;
                }
            }, 0);

            const unreadRes = await api.get(
                `/notifications/user/${user.id}/unread-count`,
            );
            setUnreadCount(unreadRes.data.count);
        } catch (err) {
            console.error("Failed to fetch notifications:", err);
        } finally {
            if (isFirstLoad.current) {
                setNotificationsLoading(false);
                isFirstLoad.current = false;
            }
        }
    }, [user?.id, offset]);

    const markNotificationAsRead = async (id: number) => {
        try {
            isClickingNotif.current = true;
            await api.put(`/notifications/${id}/read`);
            const scrollTop = notifRef.current?.scrollTop || 0;

            setNotifications((prev) => {
                const updated = [...prev];

                const index = updated.findIndex((n) => n.id === id);

                if (index !== -1) {
                    updated[index] = {
                        ...updated[index],
                        is_read: true,
                    };
                }

                return updated;
            });

            setUnreadCount((prev) => (prev > 0 ? prev - 1 : 0));

            requestAnimationFrame(() => {
                if (notifRef.current) {
                    notifRef.current.scrollTop = scrollTop;
                }

                setTimeout(() => {
                    isClickingNotif.current = false;
                }, 300);
            });
        } catch (err) {
            console.error("Failed to mark notification as read:", err);
        }
    };

    const markAllNotificationsAsRead = async () => {
        try {
            await api.put(`/notifications/user/${user.id}/read-all`);
            setNotifications((prev) =>
                prev.map((n) => ({ ...n, is_read: true })),
            );
            setUnreadCount(0);
        } catch (err) {
            console.error("Failed to mark all notifications as read:", err);
        }
    };

    // Humingi ng permission sa unang click (kailangan ito ng browser)
    useEffect(() => {
        if (!("Notification" in window)) return;
        if (Notification.permission !== "default") return;

        const ask = () => {
            Notification.requestPermission();
            window.removeEventListener("click", ask);
        };
        window.addEventListener("click", ask);
        return () => window.removeEventListener("click", ask);
    }, []);

    const playNotificationSound = () => {
        const audio = new Audio("/sounds/notification.mp3");
        audio.volume = 0.7;
        audio.play().catch((err) => console.error("Sound blocked:", err));
    };

    const playMessageSound = () => {
        const audio = new Audio("/sounds/notification.mp3");
        audio.volume = 0.7;
        audio.play().catch((err) => console.error("Sound blocked:", err));
    };

    const showDesktopNotification = (n: any) => {
        if (!("Notification" in window)) return;
        if (Notification.permission !== "granted") return;

        const desktopNotif = new Notification(n.title ?? "New notification", {
            body: n.message ?? "",
            icon: logo,
            tag: `notif-${n.id}`,
        });

        desktopNotif.onclick = () => {
            window.focus();
            setSelectedNotification(n);
            desktopNotif.close();
        };
    };

    const refreshData = () => {
        fetchMessages();
        fetchNotifications();
    };

    useEffect(() => {
        if (!user?.id) return;

        // INITIAL LOAD
        fetchNotifications();

        // 🔥 REALTIME NOTIFICATIONS
        Echo.private(`notifications.${user.id}`).listen(
            ".NotificationCreated",
            (e: any) => {
                console.log("🔔 REALTIME:", e);

                const newNotification = e.notification;

                setNotifications((prev) => {
                    const exists = prev.some(
                        (n) => n.id === newNotification.id,
                    );

                    if (exists) return prev;

                    return [
                        {
                            ...newNotification,
                            display_time: "Just now",
                        },
                        ...prev,
                    ];
                });

                setUnreadCount((prev) => prev + 1);
                playNotificationSound();
                showDesktopNotification(newNotification);
            },
        );

        return () => {
            Echo.leave(`notifications.${user.id}`);
        };
    }, [user?.id]);

    useEffect(() => {
        if (!user?.id) return;

        // INITIAL LOAD
        fetchMessages();

        console.log("📩 LISTENING CHAT:", `chat.${user.id}`);

        Echo.channel(`chat.${user.id}`).listen(".MessageSent", (e: any) => {
            console.log("📩 REALTIME MESSAGE:", e);

            fetchMessages();
            playMessageSound();
        });

        return () => {
            Echo.leaveChannel(`chat.${user.id}`);
        };
    }, [user?.id]);

    // ⏰ OVERDUE GUEST TOASTS (shadcn / Sonner)
    // Checks checked-in rooms every minute and shows a toast for each one
    // that is past its expected checkout time (only once per room).
    useEffect(() => {
        if (!user?.id) return;

        const CHECK_EVERY_MS = 60_000; // how often to check
        const TOAST_MS = 12_000; // how long each toast stays
        const MAX_SINGLE_TOASTS = 3; // more than this = one summary toast

        // booked_room ids we already showed a toast for
        const shown = new Set<number>();

        const guestNameOf = (booking: any): string => {
            if (!booking) return "Guest";
            if (booking.booking_type === "walk_in") {
                return booking.walk_in_guest?.full_name || "Guest";
            }
            return (
                `${booking.user?.first_name ?? ""} ${booking.user?.last_name ?? ""}`.trim() ||
                "Guest"
            );
        };

        const dueAtOf = (br: any): Date | null => {
            const raw = br.expected_checkout_at ?? br.overdue_started_at;
            return raw ? new Date(raw) : null;
        };

        const overdueLabel = (due: Date): string => {
            const mins = Math.max(
                1,
                Math.floor((Date.now() - due.getTime()) / 60000),
            );
            const d = Math.floor(mins / 1440);
            const h = Math.floor((mins % 1440) / 60);
            const m = mins % 60;
            if (d > 0) return `${d}d ${h}h`;
            if (h > 0) return `${h}h ${m}m`;
            return `${m}m`;
        };

        const openDetails = (br: any) => {
            const bookingId = br.booking?.id ?? br.booking_id;
            if (!bookingId) return;
            navigate(`/booking-details/${bookingId}`, {
                state: { from: "/booking-management", fromTab: "active" },
            });
        };

        const checkOverdue = async () => {
            if (document.visibilityState !== "visible") return;

            try {
                const res = await api.get(
                    "/booked-rooms?status=checked_in&per_page=100",
                );
                const rows: any[] = res.data?.data ?? [];
                const now = Date.now();

                const overdue = rows.filter((br) => {
                    if (br.status !== "checked_in") return false;
                    const due = dueAtOf(br);
                    if (due) return due.getTime() < now;
                    return br.checkout_status === "overdue";
                });

                const overdueIds = new Set<number>(overdue.map((br) => br.id));

                // Room was checked out or extended: forget it and close its toast
                shown.forEach((id) => {
                    if (!overdueIds.has(id)) {
                        shown.delete(id);
                        toast.dismiss(`overdue-${id}`);
                    }
                });

                const fresh = overdue.filter((br) => !shown.has(br.id));
                if (fresh.length === 0) return;

                fresh.forEach((br) => shown.add(br.id));

                // Many at once: one summary toast instead of spamming
                if (fresh.length > MAX_SINGLE_TOASTS) {
                    const rooms = fresh
                        .map((br) => br.room?.room_number ?? "-")
                        .join(", ");

                    toast.warning(`${fresh.length} rooms are overdue`, {
                        id: "overdue-summary",
                        description: `Rooms ${rooms} are past their checkout time.`,
                        duration: TOAST_MS,
                        action: {
                            label: "Open list",
                            onClick: () => navigate("/booking-management"),
                        },
                    });
                    return;
                }

                fresh.forEach((br) => {
                    const due = dueAtOf(br);

                    toast.warning(
                        `Room ${br.room?.room_number ?? "-"} is overdue`,
                        {
                            id: `overdue-${br.id}`,
                            description: `${guestNameOf(br.booking)} (${
                                br.booking?.booking_reference ?? "-"
                            }) ${
                                due
                                    ? `is ${overdueLabel(due)} past checkout time.`
                                    : "is past checkout time."
                            }`,
                            duration: TOAST_MS,
                            action: {
                                label: "View",
                                onClick: () => openDetails(br),
                            },
                        },
                    );
                });
            } catch (err) {
                console.error("Overdue check failed:", err);
            }
        };

        checkOverdue();
        const interval = window.setInterval(checkOverdue, CHECK_EVERY_MS);

        return () => {
            window.clearInterval(interval);
            shown.forEach((id) => toast.dismiss(`overdue-${id}`));
            toast.dismiss("overdue-summary");
        };
    }, [user?.id]);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            const target = e.target as HTMLElement;

            // Detect clicks inside the filter dropdown (Radix portal)
            const insideChatFilter = target.closest(
                "[data-chat-filter-select]",
            );

            const insideChatDropdown =
                chatDropdownRef.current?.contains(target);
            const insideChatBox = chatBoxRef.current?.contains(target);
            const insideChatButton = chatButtonRef.current?.contains(target);
            const insideNotifDropdown =
                notifDropdownRef.current?.contains(target);
            const insideNotifButton = notifButtonRef.current?.contains(target);
            const insideMobileMenu =
                mobileMenuButtonRef.current?.contains(target);
            const insideMobileSidebar = document
                .querySelector(".mobile-sidebar")
                ?.contains(target);

            // Habang nakabukas ang notification modal, huwag isara ang dropdown
            if (!selectedNotification && !ignoreOutsideClick.current) {
                if (
                    !insideChatDropdown &&
                    !insideChatBox &&
                    !insideChatButton &&
                    !insideChatFilter
                ) {
                    setIsChatOpen(false);
                }

                if (!insideNotifDropdown && !insideNotifButton) {
                    setIsNotifOpen(false);
                }
            }

            // Only close mobile menu when clicking outside, not when clicking inside dropdown items
            if (!insideMobileMenu && !insideMobileSidebar && isMobileMenuOpen) {
                // Check if click is on a dropdown item or navigation item
                const isDropdownItem = (e.target as HTMLElement).closest(
                    "[data-dropdown-item]",
                );
                const isNavItem = (e.target as HTMLElement).closest(
                    "[data-nav-item]",
                );
                if (!isDropdownItem && !isNavItem) {
                    setIsMobileMenuOpen(false);
                }
            }
        };
        window.addEventListener("mousedown", handleClickOutside);
        return () =>
            window.removeEventListener("mousedown", handleClickOutside);
    }, [isMobileMenuOpen, selectedNotification]);

    useEffect(() => {
        if (!selectedNotification) {
            setGuestName(null);
            setBookingInfo(null);
            return;
        }

        const { bookingReference } = parseNotificationDetails(
            selectedNotification.message,
        );

        const bookingId = selectedNotification.booking_id;

        if (!bookingId && !bookingReference) {
            setGuestName(null);
            setBookingInfo(null);
            return;
        }

        const cached = bookingCache.current[String(selectedNotification.id)];
        if (cached) {
            setGuestName(cached.guestName);
            setBookingInfo(cached.bookingInfo);
            setGuestNameLoading(false);
            return;
        }

        setGuestNameLoading(true);

        const request = bookingId
            ? api.get(`/bookings/${bookingId}`).then((res) => {
                  const b = res.data;
                  const person =
                      b?.booking_type === "walk_in"
                          ? (b?.walk_in_guest ?? null)
                          : (b?.user ?? null);
                  const name = person
                      ? `${person.first_name ?? ""} ${person.last_name ?? ""}`.trim()
                      : null;
                  const bookedRooms = b?.booked_rooms ?? [];

                  const rooms = bookedRooms
                      .map((br: any) => br.room?.room_number)
                      .filter(Boolean)
                      .join(", ");

                  const roomTypes = Array.from(
                      new Set(
                          bookedRooms
                              .map(
                                  (br: any) =>
                                      br.room?.room_type?.name ??
                                      br.room?.room_type?.type_name ??
                                      br.room?.room_type?.room_type_name ??
                                      br.room?.room_type?.title,
                              )
                              .filter(Boolean),
                      ),
                  ).join(", ");

                  const statusByTitle: Record<string, string> = {
                      "Checked-out": "checked_out",
                      "Guest Checked In": "checked_in",
                      "Booking Cancelled": "cancelled",
                      "Booking Confirmed": "confirmed",
                  };
                  const targetStatus =
                      statusByTitle[selectedNotification.title];
                  const matches = (b?.histories ?? []).filter(
                      (h: any) =>
                          !targetStatus || h.new_status === targetStatus,
                  );
                  const lastChange = matches[matches.length - 1];
                  const actor = lastChange?.user
                      ? `${lastChange.user.first_name ?? ""} ${lastChange.user.last_name ?? ""}`.trim()
                      : null;

                  setGuestName(name || null);
                  setBookingInfo({
                      reference: b?.booking_reference ?? null,
                      guestType:
                          b?.booking_type === "walk_in" ? "walk_in" : "online",
                      rooms: rooms || null,
                      roomTypes: roomTypes || null,
                      actor: actor || null,
                      guestAvatar: b?.user?.avatar_url ?? null,
                  });
              })
            : api.get(`/bookings/reference/${bookingReference}`).then((res) => {
                  setGuestName(res.data?.guest_name ?? null);
                  setBookingInfo(null);
              });

        request
            .catch(() => {
                setGuestName(null);
                setBookingInfo(null);
            })
            .finally(() => {
                setGuestNameLoading(false);
            });
    }, [selectedNotification]);

    useEffect(() => {
        if (
            selectedNotification &&
            !guestNameLoading &&
            (guestName || bookingInfo)
        ) {
            bookingCache.current[String(selectedNotification.id)] = {
                guestName,
                bookingInfo,
            };
        }
    }, [guestNameLoading, guestName, bookingInfo]);

    if (!user) {
        return null;
    }

    const navigationGroups = [
        {
            label: "MAIN",
            items: [
                {
                    name: "Dashboard",
                    description: "Overview & Analytics",
                    href: "/dashboard",
                    icon: LayoutDashboard,
                },
                {
                    name: "Reservation Monitor",
                    description: "Live Room Reservation Calendar",
                    href: "/reservation-monitor",
                    icon: CalendarDays,
                },
                {
                    name: "Messages",
                    description: "Chat & Conversations",
                    href: "/messages",
                    icon: MessageCircle,
                },
            ],
        },
        {
            label: "MANAGEMENT",
            items: [
                {
                    name: "Bookings Management",
                    description: "Booking Monitoring & Reservations",
                    href: "/bookings",
                    icon: CalendarDays,
                    hasDropdown: true,
                    dropdownItems: [
                        {
                            name: "Booking List",
                            description: "Manage booking list transactions",
                            href: "/booking-management",
                            icon: CalendarDays,
                        },
                        {
                            name: "Booking Transactions",
                            description: "View and print transaction",
                            href: "/booking-transaction",
                            icon: ClipboardList,
                        },
                        {
                            name: "Add-on Transactions",
                            description: "Record of room add-ons sold",
                            href: "/booking-addon-transaction",
                            icon: ReceiptText,
                        },
                    ],
                },

                // {
                //     name: "Add-Ons",
                //     description: "Manage room add-ons",
                //     href: "/add-ons",
                //     icon: Package
                // },
                {
                    name: "User & Guest",
                    description: "User & Guest Management",
                    href: "/users",
                    icon: Users,
                    hasDropdown: true,
                    dropdownItems: [
                        {
                            name: "Online Guest",
                            description: "Guest profiles and history",
                            href: "/guests",
                            icon: Users,
                        },
                        {
                            name: "Walk-in Guests",
                            description: "Manage walk-in guest records",
                            href: "/walkin-guest",
                            icon: Users,
                        },
                        {
                            name: "System Users",
                            description: "Admin & Employee accounts and roles",
                            href: "/staff",
                            icon: Users,
                        },
                        // {
                        //     name: "House Keeper",
                        //     description: "Housekeeping assignments",
                        //     href: "/housekeepers",
                        //     icon: Users
                        // }
                    ],
                },
                {
                    name: "Rooms",
                    description: "Room Management",
                    href: "/rooms",
                    icon: Key,
                },
                {
                    name: "Room Incidents",
                    description: "View reported Incidents",
                    href: "/incidents",
                    icon: ClipboardList,
                },
            ],
        },
        {
            label: "FINANCE",
            items: [
                {
                    name: "Cash Collections",
                    description: "Cash Collection of the staff",
                    href: "/cash-management",
                    icon: TrendingUp,
                },
                {
                    name: "Expenses",
                    description: "Expense tracking",
                    href: "/expenses",
                    icon: TrendingDown,
                },
                {
                    name: "Payment Logs",
                    description: "PayMongo payment history",
                    href: "/payment-logs",
                    icon: ScrollText,
                },
                {
                    name: "Remittances",
                    description: "Receive staff shift cash",
                    href: "/remittances",
                    icon: HandCoins,
                },
            ],
        },
        {
            label: "RESTAURANT",
            items: [
                {
                    name: "Menu",
                    description: "Food & Beverage",
                    href: "/admin/menu",
                    icon: ShoppingCart,
                },
            ],
        },
        {
            label: "REPORTS & ANALYTICS",
            items: [
                {
                    name: "Reports",
                    description: "Reports & Analytics",
                    href: "/reports",
                    icon: ClipboardList,
                },
                {
                    name: "Orders Report",
                    description: "Order Sales Management",
                    href: "/admin/orders",
                    icon: UtensilsCrossed,
                },
                {
                    name: "Orders Transaction Report",
                    description: "View all POS payments",
                    href: "/admin/orders-transaction-report",
                    icon: ReceiptText,
                },
            ],
        },
    ];

    const parseNotificationDetails = (message: string) => {
        const roomMatch = message.match(/Room\s+([A-Za-z0-9\-]+)/i);
        const bookingMatch = message.match(/BOOK-[A-Z0-9]+/i);

        return {
            room: roomMatch ? roomMatch[1] : null,
            bookingReference: bookingMatch ? bookingMatch[0] : null,
        };
    };

    const timeAgo = (dateString: string) => {
        const now = new Date();
        const date = new Date(dateString);
        const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

        if (seconds < 60) return "Just now";
        const minutes = Math.floor(seconds / 60);
        if (minutes < 60) return `${minutes} min${minutes > 1 ? "s" : ""} ago`;
        const hours = Math.floor(minutes / 60);
        if (hours < 24) return `${hours} hr${hours > 1 ? "s" : ""} ago`;
        const days = Math.floor(hours / 24);
        if (days < 7) return `${days} day${days > 1 ? "s" : ""} ago`;
        if (days < 30) {
            const weeks = Math.floor(days / 7);
            return `${weeks} week${weeks > 1 ? "s" : ""} ago`;
        }
        if (days < 365) {
            const months = Math.floor(days / 30);
            return `${months} month${months > 1 ? "s" : ""} ago`;
        }
        const years = Math.floor(days / 365);
        return `${years} year${years > 1 ? "s" : ""} ago`;
    };

    // Render navigation item with nested dropdown and vertical line indicators
    const renderNavItem = (
        item: any,
        isSidebarOpen: boolean,
        depth: number = 0,
        isMobile: boolean = false,
    ) => {
        const isBookingDetails =
            location.pathname.startsWith("/booking-details/");

        const isActive =
            isBookingDetails && item.name === "Bookings Management"
                ? true
                : location.pathname === item.href ||
                  (item.dropdownItems &&
                      item.dropdownItems.some(
                          (subItem: any) => location.pathname === subItem.href,
                      ));
        const isOpen =
            openDropdowns[
                `${isMobile ? "mobile_" : ""}${item.name.toLowerCase()}`
            ];
        const expanded = isSidebarOpen || isMobile;

        if (item.hasDropdown && expanded) {
            return (
                <div key={item.name} className="space-y-1 select-none">
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <div
                                onClick={(e) => {
                                    e.stopPropagation();
                                    const dropdownKey = `${isMobile ? "mobile_" : ""}${item.name.toLowerCase()}`;
                                    if (!isMobile && !isSidebarOpen) {
                                        setSidebarOpen(true);
                                        setOpenDropdowns((prev) => ({
                                            ...prev,
                                            [dropdownKey]: true,
                                        }));
                                    } else {
                                        setOpenDropdowns((prev) => ({
                                            ...prev,
                                            [dropdownKey]: !prev[dropdownKey],
                                        }));
                                    }
                                }}
                                className={cn(
                                    "flex items-center gap-3 h-10 px-3 rounded-lg overflow-hidden cursor-pointer select-none",
                                    "transition-colors duration-150",
                                    isActive
                                        ? "bg-emerald-500 text-white shadow-md"
                                        : "text-gray-700 hover:bg-gray-100 hover:text-gray-900",
                                )}
                            >
                                <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                                    <item.icon className="h-4 w-4" />
                                </span>
                                <div
                                    className={cn(
                                        "flex flex-col flex-1 min-w-0 whitespace-nowrap overflow-hidden",
                                        "transition-opacity duration-200 ease-linear",
                                        !expanded &&
                                            "opacity-0 pointer-events-none",
                                    )}
                                    aria-hidden={!expanded}
                                >
                                    <span className="text-xs font-medium truncate leading-tight">
                                        {item.name}
                                    </span>
                                    <span
                                        className={cn(
                                            "text-[8px] truncate leading-none",
                                            isActive
                                                ? "text-emerald-100"
                                                : "text-gray-400",
                                        )}
                                    >
                                        {item.description}
                                    </span>
                                </div>
                                <ChevronRight
                                    className={cn(
                                        "h-4 w-4 shrink-0 transition-transform duration-200",
                                        isOpen ? "rotate-90" : "",
                                        isActive
                                            ? "text-white"
                                            : "text-gray-400",
                                        "transition-opacity duration-200 ease-linear",
                                        !expanded && "opacity-0",
                                    )}
                                />
                            </div>
                        </TooltipTrigger>
                        <TooltipContent
                            side="right"
                            sideOffset={8}
                            hidden={expanded}
                        >
                            {item.name}
                        </TooltipContent>
                    </Tooltip>

                    <div
                        className={cn(
                            "grid transition-[grid-template-rows] duration-200 ease-linear",
                            isOpen && expanded
                                ? "grid-rows-[1fr]"
                                : "grid-rows-[0fr]",
                        )}
                    >
                        <div
                            className="overflow-hidden"
                            aria-hidden={!(isOpen && expanded)}
                        >
                            <div className="relative ml-2 pl-4 select-none">
                                <div className="absolute left-2 top-5 bottom-5 w-px bg-gray-200"></div>{" "}
                                {/*line for dropdown*/}
                                <div className="space-y-1">
                                    {item.dropdownItems.map((subItem: any) => {
                                        const isSubActive =
                                            subItem.href ===
                                            "/booking-management"
                                                ? location.pathname ===
                                                      "/booking-management" ||
                                                  location.pathname.startsWith(
                                                      "/booking-details/",
                                                  )
                                                : location.pathname ===
                                                  subItem.href;
                                        return (
                                            <div
                                                key={subItem.name}
                                                data-dropdown-item="true"
                                                onClick={() => {
                                                    handleNavigation(
                                                        subItem.href,
                                                    );
                                                }}
                                                className={cn(
                                                    "relative flex items-center gap-2 px-3 py-1 rounded-lg transition-all duration-200 group cursor-pointer",
                                                    isSubActive
                                                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                                        : "text-gray-600 hover:bg-emerald-50 hover:text-emerald-700",
                                                )}
                                            >
                                                <subItem.icon className="h-4 w-4 shrink-0" />
                                                <div className="flex-1 min-w-0">
                                                    <span className="text-xs font-medium truncate block">
                                                        {subItem.name}
                                                    </span>
                                                    {subItem.description && (
                                                        <p
                                                            className={cn(
                                                                "text-[8px] truncate",
                                                                isSubActive
                                                                    ? "text-emerald-600"
                                                                    : "text-gray-400",
                                                            )}
                                                        >
                                                            {
                                                                subItem.description
                                                            }
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            );
        }

        // For closed sidebar or items without dropdown
        return (
            <Tooltip key={item.name}>
                <TooltipTrigger asChild>
                    <div
                        data-nav-item="true"
                        onClick={() => {
                            if (item.hasDropdown && !expanded) {
                                setSidebarOpen(true);
                                setOpenDropdowns((prev) => ({
                                    ...prev,
                                    [`${isMobile ? "mobile_" : ""}${item.name.toLowerCase()}`]: true,
                                }));
                            } else {
                                handleNavigation(item.href);
                            }
                        }}
                        className={cn(
                            "flex items-center gap-3 h-10 px-3 rounded-lg overflow-hidden cursor-pointer select-none",
                            "transition-colors duration-150",
                            isActive
                                ? "bg-emerald-500 text-white shadow-md"
                                : "text-gray-700 hover:bg-gray-100 hover:text-gray-900",
                        )}
                    >
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                            <item.icon className="h-4 w-4" />
                        </span>
                        <div
                            className={cn(
                                "flex flex-col flex-1 min-w-0 whitespace-nowrap overflow-hidden",
                                "transition-opacity duration-200 ease-linear",
                                !expanded && "opacity-0 pointer-events-none",
                            )}
                            aria-hidden={!expanded}
                        >
                            <span className="text-xs font-medium truncate leading-tight">
                                {item.name}
                            </span>
                            <span
                                className={cn(
                                    "text-[8px] truncate leading-none",
                                    isActive
                                        ? "text-emerald-100"
                                        : "text-gray-400",
                                )}
                            >
                                {item.description}
                            </span>
                        </div>
                        {item.hasDropdown && (
                            <ChevronRight
                                className={cn(
                                    "h-4 w-4 shrink-0 transition-transform duration-200",
                                    isOpen ? "rotate-90" : "",
                                    isActive ? "text-white" : "text-gray-400",
                                    "transition-opacity duration-200 ease-linear",
                                    !expanded && "opacity-0",
                                )}
                            />
                        )}
                    </div>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={8} hidden={expanded}>
                    {item.name}
                </TooltipContent>
            </Tooltip>
        );
    };

    const MessageDropdownContent = () => {
        return (
            <div className="chat-dropdown w-96 max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-gray-100 shadow-sm">
                <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                    <h2 className="text-base font-bold text-gray-900">Chats</h2>
                    <div className="flex items-center gap-4">
                        <Select
                            value={chatFilter}
                            onValueChange={(value) =>
                                setChatFilter(
                                    value as
                                        | "all"
                                        | "guest"
                                        | "staff"
                                        | "cashier",
                                )
                            }
                        >
                            <SelectTrigger
                                className={`h-9 w-[140px] gap-2 rounded-lg !border-[1px] !bg-white px-3 text-xs font-medium text-slate-700 outline-none ring-0 transition-all ${
                                    chatFilter !== "all"
                                        ? "!border-emerald-400 !shadow-[0_1px_3px_rgba(16,185,129,0.12)]"
                                        : "!border-[#CBD5E1] !shadow-[0_1px_3px_rgba(15,23,42,0.08)]"
                                }`}
                            >
                                <SelectValue placeholder="All Chats" />
                            </SelectTrigger>

                            <SelectContent
                                data-chat-filter-select
                                className="!rounded-lg !border !border-slate-200 !bg-white p-1 shadow-md !outline-none !ring-0 focus:!outline-none focus:!ring-0"
                            >
                                <SelectItem
                                    value="all"
                                    className="cursor-pointer rounded-md py-2 pl-2 pr-8 text-xs font-medium text-slate-700 focus:bg-emerald-50 focus:text-emerald-700 data-[state=checked]:font-semibold data-[state=checked]:text-emerald-700"
                                >
                                    All Chats
                                </SelectItem>

                                <SelectItem
                                    value="guest"
                                    className="cursor-pointer rounded-md py-2 pl-2 pr-8 text-xs font-medium text-slate-700 focus:bg-emerald-50 focus:text-emerald-700 data-[state=checked]:font-semibold data-[state=checked]:text-emerald-700"
                                >
                                    Guest
                                </SelectItem>

                                <SelectItem
                                    value="staff"
                                    className="cursor-pointer rounded-md py-2 pl-2 pr-8 text-xs font-medium text-slate-700 focus:bg-emerald-50 focus:text-emerald-700 data-[state=checked]:font-semibold data-[state=checked]:text-emerald-700"
                                >
                                    Staff
                                </SelectItem>

                                <SelectItem
                                    value="cashier"
                                    className="cursor-pointer rounded-md py-2 pl-2 pr-8 text-xs font-medium text-slate-700 focus:bg-emerald-50 focus:text-emerald-700 data-[state=checked]:font-semibold data-[state=checked]:text-emerald-700"
                                >
                                    Cashier
                                </SelectItem>
                            </SelectContent>
                        </Select>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={refreshData}
                                className="text-gray-500 hover:text-gray-700"
                            >
                                <RefreshCw className="h-4 w-4" />
                            </button>
                            <span className="text-xs text-gray-500">
                                {unreadMessages} unread
                            </span>
                        </div>
                    </div>
                </div>

                <div
                    ref={messageRef}
                    data-scroll-area
                    className="max-h-96 overflow-y-auto scrollbar-mint px-2 py-0"
                >
                    {messagesLoading ? (
                        <div className="p-8 text-center text-gray-400 text-sm">
                            <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-emerald-500 mx-auto mb-2"></div>
                            Loading messages...
                        </div>
                    ) : messages.length === 0 ? (
                        <div className="p-8 text-center text-gray-400 text-sm">
                            No messages
                        </div>
                    ) : (
                        messages
                            .filter((c) => {
                                if (chatFilter === "all") return true;
                                return (
                                    c.user?.role?.toLowerCase() === chatFilter
                                );
                            })
                            .map((c) => {
                                const chatUser = c.user;
                                if (!chatUser) return null;
                                return (
                                    <div
                                        key={chatUser.id}
                                        onClick={() => {
                                            setActiveChatUser({
                                                id: chatUser.id,
                                                name: [
                                                    chatUser.first_name,
                                                    chatUser.last_name,
                                                ]
                                                    .filter(Boolean)
                                                    .join(" "),
                                                role: chatUser.role || "Guest",
                                                profileImage:
                                                    chatUser.avatar_url ||
                                                    chatUser.profile_image ||
                                                    null,
                                            });
                                            setMessages((prev) =>
                                                prev.map((msg) =>
                                                    msg.user.id === chatUser.id
                                                        ? { ...msg, unread: 0 }
                                                        : msg,
                                                ),
                                            );
                                            fetchMessages();
                                        }}
                                        className="px-4 py-4 cursor-pointer hover:bg-gray-50 transition select-none border-b border-gray-100 last:border-b-0 min-h-[72px]"
                                    >
                                        <div className="flex items-center gap-3">
                                            <Avatar className="h-10 w-10 shrink-0 overflow-hidden border-2 border-white ring-2 ring-emerald-100 shadow-sm">
                                                <AvatarImage
                                                    src={chatUser.avatar_url}
                                                    className="h-full w-full object-cover border-0"
                                                />
                                                <AvatarFallback className="bg-emerald-500 text-white flex items-center justify-center w-full h-full border-0 ring-0 shadow-none">
                                                    {chatUser.first_name?.[0]}
                                                </AvatarFallback>
                                            </Avatar>
                                            <div className="flex-1 min-w-0 flex flex-col justify-center gap-0">
                                                <div className="flex items-center justify-between">
                                                    <span className="text-[13px] font-semibold text-gray-800 truncate leading-[16px]">
                                                        {[
                                                            chatUser.first_name,
                                                            chatUser.last_name,
                                                        ]
                                                            .filter(Boolean)
                                                            .join(" ")}
                                                    </span>

                                                    {c.unread > 0 && (
                                                        <span className="text-xs bg-blue-500 text-white px-2 py-0.5 rounded-full">
                                                            {c.unread}
                                                        </span>
                                                    )}
                                                </div>

                                                <span className="text-[11px] text-gray-500 truncate leading-[14px]">
                                                    {c.last_sender_id ===
                                                        user?.id && (
                                                        <span className="text-gray-400">
                                                            You:{" "}
                                                        </span>
                                                    )}
                                                    {c.last_message}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })
                    )}
                </div>

                <div className="text-center py-3 border-t border-gray-100 select-none">
                    <button
                        onClick={() => handleNavigation("/messages")}
                        className="text-xs text-emerald-600 hover:text-emerald-700 font-medium"
                    >
                        View all messages
                    </button>
                </div>
            </div>
        );
    };

    const NotificationDropdownContent = () => {
        return (
            <div className="chat-dropdown w-96 max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-gray-100 shadow-sm">
                <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                    <h2 className="text-base font-bold text-gray-900">
                        Notifications
                    </h2>
                    <div className="flex items-center gap-3">
                        {unreadCount > 0 && (
                            <button
                                onClick={markAllNotificationsAsRead}
                                className="text-xs text-emerald-600 hover:text-emerald-700 select-none"
                            >
                                Mark all
                            </button>
                        )}
                        <button
                            onClick={refreshData}
                            className="text-gray-500 hover:text-gray-700"
                        >
                            <RefreshCw className="h-4 w-4" />
                        </button>
                        <span className="text-xs text-gray-500">
                            {unreadCount} unread
                        </span>
                    </div>
                </div>

                <div className="relative">
                    <div
                        ref={notifRef}
                        onScroll={(e) => {
                            const el = e.currentTarget;
                            notifScroll.current = el.scrollTop;
                            isScrolling.current = true;
                            setTimeout(() => {
                                isScrolling.current = false;
                            }, 800);
                        }}
                        className={`${expanded ? "max-h-[600px]" : "max-h-96"} overflow-y-auto scrollbar-mint px-2 py-2`}
                    >
                        {notificationsLoading ? (
                            <div className="p-8 text-center text-gray-400 text-sm">
                                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-emerald-500 mx-auto mb-2"></div>
                                Loading notifications...
                            </div>
                        ) : notifications.length === 0 ? (
                            <div className="p-8 text-center text-gray-400 text-sm">
                                No notifications
                            </div>
                        ) : (
                            <>
                                {notifications.map((n) => (
                                    <div
                                        key={n.id}
                                        onClick={() => {
                                            if (!n.is_read)
                                                markNotificationAsRead(n.id);
                                            setSelectedNotification(n);
                                        }}
                                        className={`px-4 py-3 cursor-pointer hover:bg-gray-50 rounded-lg mb-1 select-none ${!n.is_read ? "bg-emerald-50" : ""}`}
                                    >
                                        <div className="flex justify-between items-center">
                                            <p className="text-sm font-semibold text-gray-800 truncate leading-5">
                                                {n.title}
                                            </p>
                                            {!n.is_read && (
                                                <div className="h-2 w-2 bg-emerald-500 rounded-full ml-2 flex-shrink-0"></div>
                                            )}
                                        </div>
                                        <p className="text-xs text-gray-500 truncate">
                                            {n.message}
                                        </p>
                                        <p className="text-[10px] text-gray-400 mt-1">
                                            {timeAgo(n.created_at)}
                                        </p>
                                    </div>
                                ))}
                                {!expanded && notifications.length >= 10 && (
                                    <div className="text-center py-3">
                                        <button
                                            onClick={async () => {
                                                isClickingNotif.current = true;
                                                const newOffset = offset + 10;
                                                setOffset(newOffset);
                                                setExpanded(true);
                                                const res = await api.get(
                                                    `/notifications/user/${user.id}?limit=10&offset=${newOffset}`,
                                                );
                                                const data = res.data || [];
                                                setNotifications((prev) => {
                                                    const merged = [
                                                        ...prev,
                                                        ...data,
                                                    ];
                                                    return merged.slice(0, 20);
                                                });
                                            }}
                                            className="text-xs text-emerald-600 hover:text-emerald-700 font-medium select-none"
                                        >
                                            See previous notifications
                                        </button>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                    {!expanded && notifications.length >= 10 && (
                        <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-10 bg-gradient-to-t from-white to-transparent" />
                    )}
                </div>
            </div>
        );
    };

    const fallback = `https://ui-avatars.com/api/?name=${user?.first_name}+${user?.last_name}&background=10b981&color=fff`;

    return (
        <TooltipProvider delayDuration={0}>
            <style>{`
                /* Apply DM Sans font to the entire admin layout */
                .min-h-screen, 
                .min-h-screen * {
                    font-family: 'DM Sans', sans-serif;
                }
                
                .scrollbar-mint::-webkit-scrollbar {
                    width: 6px;
                    height: 6px;
                }
                .scrollbar-mint::-webkit-scrollbar-track {
                    background: #f1f1f1;
                    border-radius: 10px;
                }
                .scrollbar-mint::-webkit-scrollbar-thumb {
                    background: #10b981;
                    border-radius: 10px;
                }
                .scrollbar-mint::-webkit-scrollbar-thumb:hover {
                    background: #059669;
                }
                .scrollbar-mint {
                    scrollbar-width: thin;
                    scrollbar-color: #10b981 #f1f1f1;
                }
                .sidebar-scrollbar::-webkit-scrollbar {
                    width: 4px;
                }
                .sidebar-scrollbar::-webkit-scrollbar-track {
                    background: transparent;
                    border-radius: 10px;
                }
                .sidebar-scrollbar::-webkit-scrollbar-thumb {
                    background: #d1d5db;
                    border-radius: 10px;
                }
                .sidebar-scrollbar::-webkit-scrollbar-thumb:hover {
                    background: #9ca3af;
                }
                .sidebar-scrollbar {
                    scrollbar-width: thin;
                    scrollbar-color: #d1d5db transparent;
                }
                .scrollbar-hide {
                    -ms-overflow-style: none;
                    scrollbar-width: none;
                }
                .scrollbar-hide::-webkit-scrollbar {
                    display: none;
                }
                .avatar-skeleton {
                    border-radius: 9999px;
                    background: linear-gradient(90deg, #e2e8f0 25%, #f1f5f9 50%, #e2e8f0 75%);
                    background-size: 200% 100%;
                    animation: avatarShimmer 1.2s ease-in-out infinite;
                }
                @keyframes avatarShimmer {
                    0% { background-position: 200% 0; }
                    100% { background-position: -200% 0; }
                }
                .select-none {
                    user-select: none;
                    -webkit-user-select: none;
                    -moz-user-select: none;
                    -ms-user-select: none;
                }
            `}</style>

            <div className="min-h-screen bg-gray-50 font-sans">
                {/* Mobile Menu Backdrop */}
                {isMobileMenuOpen && (
                    <div
                        className="fixed inset-0 bg-black/50 z-40 lg:hidden animate-in fade-in duration-200"
                        onClick={() => setIsMobileMenuOpen(false)}
                    />
                )}

                {/* Desktop Sidebar - White background with smooth transition */}
                <aside
                    className={cn(
                        "fixed top-0 left-0 h-full bg-white border-r border-gray-200 text-gray-700 z-50 flex flex-col",
                        "overflow-hidden transition-[width] duration-200 ease-linear motion-reduce:transition-none",
                        isSidebarOpen ? "w-64" : "w-[65px]",
                        "hidden lg:flex shadow-sm",
                    )}
                >
                    {/* Logo Section - Centered when closed */}
                    <div className="h-20 flex items-center px-3 shrink-0 border-b border-gray-200">
                        <div
                            onClick={() => handleNavigation("/dashboard")}
                            className="flex items-center gap-3 cursor-pointer overflow-hidden whitespace-nowrap"
                        >
                            <div className="h-10 w-10 shrink-0 rounded-full overflow-hidden flex items-center justify-center">
                                <img
                                    src={logo}
                                    alt="Traveler's Inn Logo"
                                    className="h-full w-auto object-contain scale-125"
                                    onError={(e) => {
                                        e.currentTarget.style.display = "none";
                                        const parent =
                                            e.currentTarget.parentElement;
                                        if (parent) {
                                            const fallbackIcon =
                                                document.createElement("div");
                                            fallbackIcon.className =
                                                "h-7 w-7 text-emerald-600 flex items-center justify-center";
                                            fallbackIcon.innerHTML =
                                                '<svg fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/></svg>';
                                            parent.appendChild(fallbackIcon);
                                        }
                                    }}
                                />
                            </div>
                            <div
                                className={cn(
                                    "flex flex-col transition-opacity duration-200 ease-linear",
                                    !isSidebarOpen &&
                                        "opacity-0 pointer-events-none",
                                )}
                            >
                                <span className="font-bold text-sm tracking-tight leading-tight text-gray-800 whitespace-nowrap">
                                    Lyn Enia's
                                </span>
                                <span className="text-[10px] text-emerald-600/80 tracking-wide whitespace-nowrap">
                                    Traveler's Inn
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Navigation with Scrollbar - No blinking on icons */}
                    <nav
                        className={cn(
                            "flex-1 py-6 px-3 overflow-y-auto overflow-x-hidden",
                            isSidebarOpen
                                ? "sidebar-scrollbar"
                                : "scrollbar-hide",
                        )}
                    >
                        <div className="flex flex-col">
                            {navigationGroups.map((group, index) => (
                                <div
                                    key={group.label}
                                    className={cn(
                                        "transition-[margin] duration-200 ease-linear motion-reduce:transition-none",
                                        index > 0 &&
                                            (isSidebarOpen ? "mt-6" : "mt-1"),
                                    )}
                                >
                                    <div
                                        className={cn(
                                            "overflow-hidden transition-[height,margin,opacity] duration-200 ease-linear",
                                            isSidebarOpen
                                                ? "h-4 mb-2 opacity-100"
                                                : "h-0 mb-0 opacity-0",
                                            !isSidebarOpen &&
                                                "pointer-events-none",
                                        )}
                                        aria-hidden={!isSidebarOpen}
                                    >
                                        <p className="text-[9px] font-semibold tracking-wider text-gray-400 uppercase px-3 select-none whitespace-nowrap">
                                            {group.label}
                                        </p>
                                    </div>
                                    <div className="space-y-1">
                                        {group.items.map((item) =>
                                            renderNavItem(
                                                item,
                                                isSidebarOpen,
                                                0,
                                                false,
                                            ),
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </nav>

                    {/* User Menu - Avatar centered when closed */}
                    <div className="border-t border-gray-200 py-3 px-3 shrink-0 mt-auto">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <button
                                    className={cn(
                                        "w-full flex items-center gap-3 rounded-lg overflow-hidden hover:bg-gray-50 transition-colors duration-150 focus:outline-none focus:ring-0 cursor-pointer select-none",
                                    )}
                                >
                                    <div className="h-10 w-10 shrink-0 rounded-xl overflow-hidden border border-gray-200 flex items-center justify-center">
                                        {user?.profile_image ? (
                                            <img
                                                src={
                                                    getImageUrl(
                                                        user?.profile_image,
                                                    ) || fallback
                                                }
                                                className="w-full h-full object-cover block"
                                                style={{
                                                    objectPosition:
                                                        "center 20%",
                                                    transform: "scale(1.1)",
                                                }}
                                                onError={(e) => {
                                                    e.currentTarget.src =
                                                        fallback;
                                                }}
                                            />
                                        ) : (
                                            <div className="w-full h-full flex items-center justify-center bg-emerald-500 text-white text-xs font-bold">
                                                {user?.first_name?.[0] || "U"}
                                            </div>
                                        )}
                                    </div>
                                    <div
                                        className={cn(
                                            "flex-1 text-left transition-opacity duration-200 ease-linear overflow-hidden whitespace-nowrap",
                                            !isSidebarOpen &&
                                                "opacity-0 pointer-events-none",
                                        )}
                                    >
                                        <p className="text-xs relative top-2 font-semibold text-gray-800 truncate leading-none select-none">
                                            {getDisplayName()}
                                        </p>
                                        <p className="text-[10px] text-gray-400 truncate select-none">
                                            {user.email}
                                        </p>
                                    </div>
                                    <div
                                        className={cn(
                                            "flex flex-col items-center justify-center leading-none text-gray-400 group-hover:text-gray-600 transition-opacity duration-200 ease-linear",
                                            !isSidebarOpen &&
                                                "opacity-0 pointer-events-none",
                                        )}
                                    >
                                        <ChevronUp className="h-4 w-3 -mb-1" />
                                        <ChevronDown className="h-4 w-3 -mt-1" />
                                    </div>
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                                align="end"
                                side="top"
                                className="mb-2 bg-white border border-gray-200 shadow-lg rounded-lg min-w-[200px] outline-none ring-0 focus:outline-none focus:ring-0 focus-visible:ring-0"
                            >
                                <DropdownMenuItem
                                    asChild
                                    className="text-gray-700 focus:bg-transparent focus:outline-none focus:ring-0 data-[highlighted]:bg-gray-50 data-[highlighted]:text-gray-900"
                                >
                                    <div
                                        onClick={() => setIsSettingsOpen(true)}
                                        className="flex items-center gap-2 px-3 py-2 text-gray-700 cursor-pointer hover:bg-gray-50 select-none"
                                    >
                                        <Settings className="h-4 w-4 text-gray-500" />
                                        <span>Settings</span>
                                    </div>
                                </DropdownMenuItem>
                                {/* <DropdownMenuItem
                                    asChild
                                    className="text-gray-700 focus:bg-transparent focus:outline-none focus:ring-0 data-[highlighted]:bg-gray-50 data-[highlighted]:text-gray-900"
                                >
                                    <div
                                        onClick={() =>
                                            handleNavigation("/help")
                                        }
                                        className="flex items-center gap-2 px-3 py-2 text-gray-700 cursor-pointer hover:bg-gray-50 select-none"
                                    >
                                        <LifeBuoy className="h-4 w-4 text-gray-500" />
                                        <span>Help Center</span>
                                    </div>
                                </DropdownMenuItem> */}
                                <DropdownMenuItem
                                    onClick={handleLogout}
                                    disabled={loggingOut}
                                    className="text-red-600 focus:bg-transparent focus:outline-none focus:ring-0 data-[highlighted]:bg-red-50 data-[highlighted]:text-red-700 select-none disabled:cursor-not-allowed disabled:opacity-70"
                                >
                                    {loggingOut ? (
                                        <>
                                            <span
                                                aria-hidden="true"
                                                className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-red-500/30 border-t-red-500"
                                            />
                                            <span className="text-red-600">
                                                Logging out...
                                            </span>
                                        </>
                                    ) : (
                                        <>
                                            <LogOut className="mr-2 h-4 w-4 text-red-500" />
                                            <span className="text-red-600">
                                                Logout
                                            </span>
                                        </>
                                    )}
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                </aside>

                {/* Mobile Sidebar - White background with smooth transition */}
                <div
                    className={`
                        fixed top-0 left-0 h-full w-72 bg-white border-r border-gray-200
                        text-gray-700 transition-transform duration-300 ease-out z-50 flex flex-col shadow-xl lg:hidden mobile-sidebar
                        ${isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"}
                    `}
                >
                    {/* Mobile Sidebar Header */}
                    <div className="h-20 flex items-center justify-between px-6 border-b border-gray-200">
                        <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-full overflow-hidden flex items-center justify-center">
                                <img
                                    src={logo}
                                    alt="Traveler's Inn Logo"
                                    className="h-full w-auto object-contain scale-125"
                                />
                            </div>
                            <div className="flex flex-col">
                                <span className="font-bold text-sm tracking-tight leading-tight text-gray-800">
                                    Lyn Enia's
                                </span>
                                <span className="text-[10px] text-emerald-600/80 tracking-wide">
                                    Traveler's Inn
                                </span>
                            </div>
                        </div>
                        <button
                            onClick={() => setIsMobileMenuOpen(false)}
                            className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
                        >
                            <X className="h-5 w-5 text-gray-500" />
                        </button>
                    </div>

                    {/* Mobile Navigation */}
                    <nav className="flex-1 py-6 px-4 overflow-y-auto sidebar-scrollbar">
                        <div className="space-y-6">
                            {navigationGroups.map((group) => (
                                <div key={group.label}>
                                    <p className="text-[9px] font-semibold tracking-wider text-gray-400 uppercase mb-2 px-2">
                                        {group.label}
                                    </p>
                                    <div className="space-y-1">
                                        {group.items.map((item) =>
                                            renderNavItem(item, true, 0, true),
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </nav>

                    {/* Mobile User Section */}
                    <div className="border-t border-gray-200 p-4">
                        <div className="flex items-center gap-3">
                            <div className="h-10 w-10 rounded-xl overflow-hidden border border-gray-200 flex items-center justify-center">
                                {user?.profile_image ? (
                                    <img
                                        src={
                                            getImageUrl(user?.profile_image) ||
                                            fallback
                                        }
                                        className="w-full h-full object-cover block"
                                        style={{
                                            objectPosition: "center 20%",
                                            transform: "scale(1.1)",
                                        }}
                                        onError={(e) => {
                                            e.currentTarget.src = fallback;
                                        }}
                                    />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center bg-emerald-500 text-white text-xs font-bold">
                                        {user?.first_name?.[0] || "U"}
                                    </div>
                                )}
                            </div>
                            <div className="flex-1">
                                <p className="text-sm font-semibold text-gray-800">
                                    {getDisplayName()}
                                </p>
                                <p className="text-[10px] text-gray-400 truncate">
                                    {user.email}
                                </p>
                            </div>
                        </div>
                        <div className="mt-3 pt-3 border-t border-gray-200 space-y-2">
                            <button
                                onClick={() => {
                                    setIsSettingsOpen(true);
                                    setIsMobileMenuOpen(false);
                                }}
                                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
                            >
                                <Settings className="h-4 w-4 text-gray-500" />
                                <span className="text-sm">Settings</span>
                            </button>
                            <button
                                onClick={handleLogout}
                                disabled={loggingOut}
                                className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-red-600 hover:bg-red-50 transition-colors disabled:cursor-not-allowed disabled:opacity-70"
                            >
                                {loggingOut ? (
                                    <>
                                        <span
                                            aria-hidden="true"
                                            className="h-4 w-4 animate-spin rounded-full border-2 border-red-500/30 border-t-red-500"
                                        />
                                        <span className="text-sm">
                                            Logging out...
                                        </span>
                                    </>
                                ) : (
                                    <>
                                        <LogOut className="h-4 w-4" />
                                        <span className="text-sm">Logout</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>

                {/* Main Content with smooth margin transition */}
                <main
                    className={cn(
                        "transition-[margin-left] duration-200 ease-linear motion-reduce:transition-none",
                        isSidebarOpen ? "lg:ml-64" : "lg:ml-[65px]",
                        "flex flex-col h-screen overflow-hidden",
                    )}
                >
                    {/* Header */}
                    <header className="bg-white/90 backdrop-blur-md sticky top-0 z-30 border-b border-gray-200 flex-shrink-0">
                        <div className="px-4 sm:px-6 py-3 flex items-center justify-between">
                            <div className="flex items-center gap-2 sm:gap-3">
                                {/* Mobile Menu Button */}
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 rounded-md hover:bg-gray-100 lg:hidden"
                                    onClick={toggleMobileMenu}
                                    ref={mobileMenuButtonRef}
                                >
                                    <Menu className="h-4 w-4 text-gray-500" />
                                </Button>

                                {/* Desktop Sidebar Toggle */}
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-8 w-8 rounded-md hover:bg-gray-100 hidden lg:flex transition-transform duration-200 hover:scale-105"
                                    onClick={toggleSidebar}
                                >
                                    {isSidebarOpen ? (
                                        <PanelLeft className="h-4 w-4 text-gray-500" />
                                    ) : (
                                        <PanelRight className="h-4 w-4 text-gray-500" />
                                    )}
                                </Button>

                                <div className="relative right-2 h-4 w-[1.5px] bg-gray-300 rounded-sm hidden sm:block"></div>

                                <div className="relative right-2 flex items-center gap-1 text-sm select-none">
                                    <span className="text-gray-400">
                                        Lyn Enia's
                                    </span>

                                    <ChevronRight className="h-3 w-3 text-gray-400" />

                                    <span className="font-medium text-gray-600">
                                        {getPageTitle()}
                                    </span>
                                </div>
                            </div>

                            <div className="flex items-center gap-1">
                                {/* Messages Dropdown */}
                                <div className="relative">
                                    <button
                                        ref={chatButtonRef}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setIsNotifOpen(false);
                                            setIsChatOpen((prev) => !prev);
                                        }}
                                        className="relative p-2 rounded-md hover:bg-gray-100 transition-colors select-none"
                                    >
                                        <MessageCircle className="h-4 w-4 text-gray-600" />
                                        {unreadMessages > 0 && (
                                            <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[9px] font-medium px-1.5 rounded-full select-none">
                                                {unreadMessages > 9
                                                    ? "9+"
                                                    : unreadMessages}
                                            </span>
                                        )}
                                    </button>
                                    {isChatOpen && (
                                        <div
                                            ref={chatDropdownRef}
                                            className="absolute right-0 mt-2 z-50 animate-in slide-in-from-top-2 fade-in duration-200"
                                            onClick={(e) => e.stopPropagation()}
                                        >
                                            {MessageDropdownContent()}
                                        </div>
                                    )}
                                </div>

                                {/* Notifications Dropdown */}
                                <div className="relative">
                                    <button
                                        ref={notifButtonRef}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setIsChatOpen(false);
                                            setIsNotifOpen((prev) => {
                                                const next = !prev;
                                                if (next) {
                                                    setOffset(0);
                                                    setExpanded(false);
                                                }
                                                return next;
                                            });
                                        }}
                                        className="relative p-2 rounded-md hover:bg-gray-100 transition-colors select-none"
                                    >
                                        <Bell className="h-4 w-4 text-gray-600" />
                                        {unreadCount > 0 && (
                                            <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[9px] font-medium px-1.5 rounded-full select-none">
                                                {unreadCount > 99
                                                    ? "99+"
                                                    : unreadCount}
                                            </span>
                                        )}
                                    </button>
                                    {isNotifOpen && (
                                        <div
                                            ref={notifDropdownRef}
                                            className="absolute right-0 mt-2 z-50 animate-in slide-in-from-top-2 fade-in duration-200"
                                            onClick={(e) => e.stopPropagation()}
                                        >
                                            {NotificationDropdownContent()}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </header>

                    {/* Scrollable content */}
                    <div
                        className={`flex-1 bg-gray-50 ${
                            location.pathname === "/reservation-monitor" ||
                            location.pathname === "/messages" ||
                            location.pathname === "/reports"
                                ? "overflow-hidden"
                                : "overflow-y-auto scrollbar-mint"
                        }`}
                    >
                        <div
                            className={
                                location.pathname === "/reservation-monitor" ||
                                location.pathname === "/messages" ||
                                location.pathname === "/reports"
                                    ? "h-full"
                                    : "px-4 sm:px-6 py-4 sm:py-6"
                            }
                        >
                            <Outlet />
                        </div>
                    </div>
                </main>
            </div>

            {/* Chat Box */}
            {activeChatUser && (
                <div ref={chatBoxRef}>
                    <ChatBox
                        userId={activeChatUser.id}
                        userName={activeChatUser.name}
                        userRole={
                            activeChatUser.role.charAt(0).toUpperCase() +
                            activeChatUser.role.slice(1).toLowerCase()
                        }
                        userProfileImage={activeChatUser.profileImage}
                        onClose={() => setActiveChatUser(null)}
                        onMessageSent={(msg) => {
                            setMessages((prev) => {
                                const exists = prev.find(
                                    (m) => m.user.id === activeChatUser.id,
                                );
                                if (exists) {
                                    return prev.map((m) =>
                                        m.user.id === activeChatUser.id
                                            ? {
                                                  ...m,
                                                  last_message: msg,
                                                  last_sender_id: user.id,
                                                  unread: 0,
                                              }
                                            : m,
                                    );
                                }
                                return [
                                    {
                                        user: {
                                            id: activeChatUser.id,
                                            first_name: activeChatUser.name,
                                        },
                                        last_message: msg,
                                        last_sender_id: user.id,
                                        unread: 0,
                                    },
                                    ...prev,
                                ];
                            });
                        }}
                    />
                </div>
            )}

            {isSettingsOpen && (
                <SettingsModal onClose={() => setIsSettingsOpen(false)} />
            )}

            <Dialog
                open={!!selectedNotification}
                onOpenChange={(open) => {
                    if (!open) {
                        ignoreOutsideClick.current = true;
                        setSelectedNotification(null);
                        setTimeout(() => {
                            ignoreOutsideClick.current = false;
                        }, 300);
                    }
                }}
            >
                <DialogContent className="sm:max-w-md p-0 overflow-hidden bg-white border border-gray-100 shadow-xl ring-0 outline-none focus:outline-none focus:ring-0 focus-visible:ring-0 gap-0">
                    {selectedNotification &&
                        (() => {
                            const { room, bookingReference } =
                                parseNotificationDetails(
                                    selectedNotification.message,
                                );

                            const actorByTitle: Record<string, string> = {
                                "Checked-out": "Checked out by",
                                "Guest Checked In": "Checked in by",
                                "Booking Cancelled": "Cancelled by",
                                "Booking Confirmed": "Confirmed by",
                            };
                            const actorLabel =
                                actorByTitle[selectedNotification.title] ||
                                "Handled by";

                            const created = new Date(
                                selectedNotification.created_at,
                            );
                            const formattedDate = isNaN(created.getTime())
                                ? null
                                : created.toLocaleString("en-PH", {
                                      month: "short",
                                      day: "numeric",
                                      year: "numeric",
                                      hour: "numeric",
                                      minute: "2-digit",
                                      hour12: true,
                                  });

                            const ref =
                                bookingInfo?.reference || bookingReference;
                            const roomValue = bookingInfo?.rooms || room;

                            const details = [
                                { label: "Room", value: roomValue },
                                {
                                    label: "Type",
                                    value: bookingInfo?.roomTypes,
                                },
                                {
                                    label: actorLabel,
                                    value: bookingInfo?.actor,
                                },
                            ].filter((d) => d.value);

                            return (
                                <>
                                    {/* Header */}
                                    <div className="px-5 pt-5 pb-3 pr-12">
                                        <div className="min-w-0">
                                            <DialogHeader className="space-y-0.5 text-left">
                                                <DialogTitle className="text-base font-semibold text-gray-900">
                                                    {selectedNotification.title}
                                                </DialogTitle>
                                                <DialogDescription className="text-xs text-gray-500 leading-snug">
                                                    {
                                                        selectedNotification.message
                                                    }
                                                </DialogDescription>
                                            </DialogHeader>
                                        </div>
                                    </div>

                                    {/* Guest + Ref */}
                                    {(guestName || guestNameLoading || ref) && (
                                        <div className="mx-5 flex items-center justify-between gap-3 rounded-lg bg-gray-50 px-3 py-2.5">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <NotificationGuestAvatar
                                                    src={
                                                        bookingInfo?.guestAvatar
                                                    }
                                                    name={guestName}
                                                    loading={guestNameLoading}
                                                />
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5 h-4">
                                                        <span className="text-[10px] uppercase tracking-wide text-gray-400 leading-4">
                                                            Guest
                                                        </span>
                                                        {bookingInfo?.guestType && (
                                                            <span
                                                                className={`inline-flex items-center h-4 rounded px-1.5 text-[9px] font-semibold leading-none ${
                                                                    bookingInfo.guestType ===
                                                                    "walk_in"
                                                                        ? "bg-emerald-50 text-emerald-600"
                                                                        : "bg-blue-50 text-blue-600"
                                                                }`}
                                                            >
                                                                {bookingInfo.guestType ===
                                                                "walk_in"
                                                                    ? "Walk-in"
                                                                    : "Online"}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-sm font-medium text-gray-900 truncate capitalize">
                                                        {guestNameLoading
                                                            ? "Loading..."
                                                            : guestName || "—"}
                                                    </p>
                                                </div>
                                            </div>
                                            {ref && (
                                                <span className="shrink-0 rounded-md bg-white border border-gray-200 px-2 py-1 text-[11px] font-mono text-gray-600">
                                                    {ref}
                                                </span>
                                            )}
                                        </div>
                                    )}

                                    {/* Details */}
                                    {details.length > 0 && (
                                        <div
                                            className={`mx-5 mt-3 grid gap-2 ${
                                                details.length === 1
                                                    ? "grid-cols-1"
                                                    : details.length === 2
                                                      ? "grid-cols-2"
                                                      : "grid-cols-3"
                                            }`}
                                        >
                                            {details.map((d) => (
                                                <div
                                                    key={d.label}
                                                    className="rounded-lg border border-gray-100 px-3 py-2"
                                                >
                                                    <p className="text-[10px] uppercase tracking-wide text-gray-400 leading-none">
                                                        {d.label}
                                                    </p>
                                                    <p className="mt-1 text-sm font-medium text-gray-800 truncate">
                                                        {d.value}
                                                    </p>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {/* Footer */}
                                    <div className="mt-4 flex items-center justify-between border-t border-gray-100 bg-gray-50/60 px-5 py-2.5 text-[11px] text-gray-400">
                                        <span className="flex items-center gap-1.5">
                                            <Clock className="h-3 w-3" />
                                            {formattedDate}
                                        </span>
                                        <span>
                                            {timeAgo(
                                                selectedNotification.created_at,
                                            )}
                                        </span>
                                    </div>
                                </>
                            );
                        })()}
                </DialogContent>
            </Dialog>
        </TooltipProvider>
    );
};

export default AdminLayout;
