import { useState, useEffect, useCallback } from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { toast } from "sonner";
import {
    LayoutDashboard,
    ShoppingCart,
    UtensilsCrossed,
    ClipboardList,
    LogOut,
    PanelLeft,
    PanelRight,
    MessageCircle,
    Settings,
    ChevronUp,
    HandCoins,
    Sun,
    Moon,
} from "lucide-react";
import ChatBox from "@/components/AdminComponents/ChatBox";
import SettingsModal from "@/components/AdminComponents/SettingsModal";
import ShiftStatusModal from "@/components/StaffComponents/ShiftStatusModal";
import CloseShiftModal from "@/components/StaffComponents/CloseShiftModal";
import ShiftContext from "@/components/StaffComponents/ShiftContext";
import api, { API_BASE } from "@/services/api";
import { useTheme } from "@/lib/theme";
import logoL from "../../images/logoL.png";
import logoD from "../../images/logoD.png";

const SIDEBAR_TRANSITION = "duration-300 ease-[cubic-bezier(0.4,0,0.2,1)]";

export default function StaffLayout() {
    const [isSidebarOpen, setSidebarOpen] = useState(true);
    const [chatOpen, setChatOpen] = useState(false);
    const [chatRecipient, setChatRecipient] = useState<any>(null);
    const [chatRecipientLoading, setChatRecipientLoading] = useState(false);
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);

    const navigate = useNavigate();
    const location = useLocation();
    const { resolved, setTheme } = useTheme();

    const [isDark, setIsDark] = useState(
        () =>
            typeof document !== "undefined" &&
            document.documentElement.classList.contains("dark"),
    );

    useEffect(() => {
        const observer = new MutationObserver(() => {
            setIsDark(document.documentElement.classList.contains("dark"));
        });

        observer.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ["class"],
        });

        return () => observer.disconnect();
    }, []);

    const user =
        typeof window !== "undefined"
            ? JSON.parse(localStorage.getItem("user") || "null")
            : null;

    // SHIFT
    const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);
    const [isCloseShiftModalOpen, setIsCloseShiftModalOpen] = useState(false);
    const [currentShift, setCurrentShift] = useState<any>(null);
    const [closingShift, setClosingShift] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);
    const [shiftNumber, setShiftNumber] = useState<string | null>(null);
    const [hasShift, setHasShift] = useState<boolean | null>(null);

    const isCashier = user?.role?.toLowerCase() === "cashier";
    const viewOnly = isCashier && hasShift === false;

    // =========================================
    // LOAD ADMIN AS CASHIER CHAT RECIPIENT
    // =========================================

    useEffect(() => {
        if (!chatOpen || !isCashier) return;

        let cancelled = false;

        const loadAdminRecipient = async () => {
            setChatRecipientLoading(true);

            try {
                const res = await api.get("/chat/users");

                const admins = (Array.isArray(res.data) ? res.data : []).filter(
                    (u: any) => u.role?.toLowerCase() === "admin",
                );

                if (!cancelled) {
                    setChatRecipient(admins[0] ?? null);
                }
            } catch (error) {
                console.error("Failed to load admin recipient:", error);

                if (!cancelled) {
                    setChatRecipient(null);
                }
            } finally {
                if (!cancelled) {
                    setChatRecipientLoading(false);
                }
            }
        };

        loadAdminRecipient();

        return () => {
            cancelled = true;
        };
    }, [chatOpen, isCashier]);

    // =========================================
    // SHIFT MANAGEMENT
    // =========================================

    const refreshShift = useCallback(async () => {
        if (!user?.id || user.role?.toLowerCase() !== "cashier") {
            return;
        }

        try {
            const res = await api.get("/shift/current");
            const has = !!res.data?.has_shift;

            setHasShift(has);
            setShiftNumber(has ? res.data.shift_number : null);

            return has;
        } catch (err) {
            console.error("Failed to check shift:", err);

            setHasShift(false);
            setShiftNumber(null);

            return false;
        }
    }, [user?.id]);

    useEffect(() => {
        refreshShift().then((has) => {
            if (has === false) {
                setIsShiftModalOpen(true);
            }
        });
    }, [refreshShift]);

    // =========================================
    // USER INFORMATION
    // =========================================

    const getDisplayName = () => {
        if (user?.first_name && user?.last_name) {
            return `${user.first_name} ${user.last_name}`;
        }

        if (user?.first_name) return user.first_name;
        if (user?.name) return user.name;

        return user?.email?.split("@")[0] || "Staff";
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

        return "S";
    };

    const getRoleLabel = () => {
        if (!user?.role) return "Cashier";

        return user.role.charAt(0).toUpperCase() + user.role.slice(1);
    };

    // =========================================
    // PROFILE IMAGE URL
    // =========================================

    const getImageUrl = (img?: string | null) => {
        if (!img) return null;

        if (img.startsWith("http://") || img.startsWith("https://")) {
            return img;
        }

        const path = img.replace(/^\/+/, "");

        if (path.startsWith("storage/")) {
            return `${API_BASE}/${path}`;
        }

        return `${API_BASE}/storage/${path}`;
    };

    const profileImageUrl = getImageUrl(
        user?.avatar_url || user?.profile_image,
    );

    // =========================================
    // LOGOUT
    // =========================================

    const finishLogout = () => {
        localStorage.clear();
        sessionStorage.removeItem("shiftPromptShown");

        navigate("/login", { replace: true });
    };

    const handleLogout = async () => {
        if (loggingOut) return;

        try {
            setLoggingOut(true);

            const res = await api.get("/shift/current");

            if (res.data?.id) {
                setCurrentShift(res.data);
                setIsCloseShiftModalOpen(true);
                return;
            }

            await api.post("/auth/logout");
        } catch (err) {
            console.log(err);
        } finally {
            setLoggingOut(false);
        }

        finishLogout();
    };

    const handleCloseShiftAndLogout = async (closedCash: number) => {
        if (!currentShift || closingShift) return;

        try {
            setClosingShift(true);

            await api.post(`/shift/close/${currentShift.id}`, {
                closed_cash: closedCash,
            });

            // Keep the modal open (spinner + "Closing...") until logout finishes.
            try {
                await api.post("/auth/logout");
            } catch (logoutError) {
                console.log(logoutError);
            }
        } catch (err: any) {
            console.log(err);

            const message = String(err.response?.data?.message || "");
            const alreadyClosed =
                err.response?.status === 400 &&
                message.toLowerCase().includes("already closed");

            // If the shift was already closed, continue with logout.
            if (!alreadyClosed) {
                setClosingShift(false);
                alert(message || "Failed to close shift.");
                return;
            }
        }

        // Success path — outside the try/catch so a toast issue can never be
        // mistaken for a failed shift close.
        toast.success("Shift closed successfully. Logging out...");

        setTimeout(() => {
            finishLogout();
        }, 700);
    };

    // =========================================
    // SIDEBAR
    // =========================================

    const toggleSidebar = () => {
        setSidebarOpen(!isSidebarOpen);
    };

    const isActive = (path: string) => location.pathname.startsWith(path);

    const navItems = [
        {
            name: "Dashboard",
            description: "Overview & analytics",
            href: "/restaurant",
            icon: LayoutDashboard,
        },
        {
            name: "POS / Orders",
            description: "Process orders",
            href: "/orders",
            icon: ShoppingCart,
        },
        {
            name: "Menu",
            description: "Manage menu items",
            href: "/menu",
            icon: UtensilsCrossed,
        },
        {
            name: "Order Management",
            description: "Track order sales",
            href: "/product",
            icon: ClipboardList,
        },
        {
            name: "Remittance",
            description: "Hand over shift cash",
            href: "/remittance",
            icon: HandCoins,
        },
    ];

    const getPageTitle = () => {
        const currentItem = navItems.find((item) => isActive(item.href));

        return currentItem?.name || "Cashier panel";
    };

    // =========================================
    // RENDER
    // =========================================

    return (
        <ShiftContext.Provider
            value={{
                hasShift,
                viewOnly,
                shiftNumber,
                refreshShift,
                openShiftModal: () => setIsShiftModalOpen(true),
            }}
        >
            <>
                <style>
                    {`
                    .sidebar-nav-scroll {
                        scrollbar-width: thin;
                        scrollbar-color: #3ECF8E transparent;
                    }

                    .sidebar-nav-scroll::-webkit-scrollbar {
                        width: 4px;
                    }

                    .sidebar-nav-scroll::-webkit-scrollbar-track {
                        background: transparent;
                    }

                    .sidebar-nav-scroll::-webkit-scrollbar-thumb {
                        background-color: transparent;
                        border-radius: 999px;
                        transition: background-color 0.2s ease;
                    }

                    .sidebar-nav-scroll:hover::-webkit-scrollbar-thumb {
                        background-color: #3ECF8E;
                    }

                    .sidebar-nav-scroll::-webkit-scrollbar-thumb:hover {
                        background-color: #2fa876;
                    }

                    .sidebar-nav-scroll:hover {
                        scrollbar-color: #2fa876 transparent;
                    }

                    .sidebar-nav-scroll::-webkit-scrollbar-button {
                        display: none;
                    }

                    .main-content-scroll {
                        scrollbar-width: thin;
                        scrollbar-color: #3ECF8E transparent;
                    }

                    .main-content-scroll::-webkit-scrollbar {
                        width: 6px;
                    }

                    .main-content-scroll::-webkit-scrollbar-track {
                        background: transparent;
                    }

                    .main-content-scroll::-webkit-scrollbar-thumb {
                        background-color: #3ECF8E;
                        border-radius: 999px;
                        transition: background-color 0.2s ease;
                    }

                    .main-content-scroll::-webkit-scrollbar-thumb:hover {
                        background-color: #2fa876;
                    }

                    .main-content-scroll::-webkit-scrollbar-button {
                        display: none;
                    }

                    html, body {
                        scrollbar-width: thin;
                        scrollbar-color: #3ECF8E transparent;
                    }

                    html::-webkit-scrollbar,
                    body::-webkit-scrollbar {
                        width: 6px;
                    }

                    html::-webkit-scrollbar-track,
                    body::-webkit-scrollbar-track {
                        background: transparent;
                    }

                    html::-webkit-scrollbar-thumb,
                    body::-webkit-scrollbar-thumb {
                        background-color: #3ECF8E;
                        border-radius: 999px;
                    }

                    html::-webkit-scrollbar-thumb:hover,
                    body::-webkit-scrollbar-thumb:hover {
                        background-color: #2fa876;
                    }

                    html::-webkit-scrollbar-button,
                    body::-webkit-scrollbar-button {
                        display: none;
                        width: 0;
                        height: 0;
                    }
                `}
                </style>

                <div className="min-h-screen bg-[color:var(--app-bg)] app-dark">
                    {dropdownOpen && (
                        <div
                            className="fixed inset-0 z-0"
                            onClick={() => setDropdownOpen(false)}
                        />
                    )}

                    {/* SIDEBAR */}
                    <aside
                        className={`fixed top-3 left-3 bottom-3 bg-[color:var(--panel)] shadow-[0_10px_30px_-12px_rgba(28,36,32,0.25)] transition-[width] ${SIDEBAR_TRANSITION} will-change-[width] z-50
                    ${
                        isSidebarOpen ? "w-64" : "w-20"
                    } flex flex-col rounded-lg border border-[color:var(--border-strong)]`}
                    >
                        {/* LOGO */}
                        <div
                            className={`h-20 flex items-center transition-[padding] ${SIDEBAR_TRANSITION} ${
                                isSidebarOpen ? "px-5" : "justify-center"
                            } flex-shrink-0 border-b border-[color:var(--border-strong)]`}
                        >
                            <div
                                onClick={() => navigate("/restaurant")}
                                className="flex items-center gap-3 cursor-pointer hover:opacity-80 transition-opacity"
                            >
                                <div className="h-11 w-11 rounded-full overflow-hidden bg-[color:var(--panel-hover)] flex items-center justify-center flex-shrink-0">
                                    <img
                                        src={isDark ? logoD : logoL}
                                        alt="Lynn Ennia's Logo"
                                        className="h-full w-auto object-contain scale-110 transition-opacity duration-300"
                                        onError={(e) => {
                                            e.currentTarget.style.display =
                                                "none";

                                            const parent =
                                                e.currentTarget.parentElement;

                                            if (parent) {
                                                const fallbackIcon =
                                                    document.createElement(
                                                        "div",
                                                    );

                                                fallbackIcon.className =
                                                    "h-11 w-11 rounded-full bg-[#3ECF8E] flex items-center justify-center text-white font-bold text-lg";

                                                fallbackIcon.innerHTML = "🍽️";

                                                parent.appendChild(
                                                    fallbackIcon,
                                                );
                                            }
                                        }}
                                    />
                                </div>

                                <div
                                    className={`flex flex-col overflow-hidden transition-all ${SIDEBAR_TRANSITION} ${
                                        isSidebarOpen
                                            ? "max-w-[160px] opacity-100"
                                            : "max-w-0 opacity-0"
                                    }`}
                                >
                                    <span className="font-['Space_Grotesk'] font-semibold text-[15px] tracking-tight leading-tight text-[color:var(--ink)] whitespace-nowrap">
                                        Lynn Ennia's
                                    </span>

                                    <span className="text-[10px] text-[color:var(--brand-text)] tracking-[0.14em] uppercase font-['IBM_Plex_Mono'] whitespace-nowrap">
                                        Restaurant
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* NAVIGATION */}
                        <nav className="sidebar-nav-scroll flex-1 p-3 space-y-1.5 overflow-y-auto">
                            {navItems.map((item) => {
                                const active = isActive(item.href);

                                return (
                                    <div
                                        key={item.name}
                                        onClick={() => navigate(item.href)}
                                        className={`
                                            flex items-center gap-3 px-3 py-2.5 rounded-md cursor-pointer transition-colors ${SIDEBAR_TRANSITION} group
                                            ${
                                                active
                                                    ? "bg-[#3ECF8E]"
                                                    : "text-[color:var(--ink-3)] hover:bg-[color:var(--panel-hover)]"
                                            }
                                            ${!isSidebarOpen && "justify-center"}
                                        `}
                                    >
                                        <item.icon
                                            className={`h-4.5 w-4.5 flex-shrink-0 ${
                                                active
                                                    ? "text-white"
                                                    : "text-[color:var(--ink-3)]"
                                            }`}
                                        />

                                        <div
                                            className={`flex flex-col min-w-0 overflow-hidden transition-all ${SIDEBAR_TRANSITION} ${
                                                isSidebarOpen
                                                    ? "max-w-[160px] opacity-100"
                                                    : "max-w-0 opacity-0"
                                            }`}
                                        >
                                            <span
                                                className={`text-[13px] font-medium truncate whitespace-nowrap ${
                                                    active
                                                        ? "text-white"
                                                        : "text-[color:var(--ink-2)]"
                                                }`}
                                            >
                                                {item.name}
                                            </span>

                                            <span
                                                className={`text-[9.5px] font-['IBM_Plex_Mono'] whitespace-nowrap transition-colors ${
                                                    active
                                                        ? "text-white/85"
                                                        : "text-[color:var(--ink-4)]"
                                                }`}
                                            >
                                                {item.description}
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </nav>

                        {/* FOOTER */}
                        <div className="p-3 flex-shrink-0 relative z-20 border-t border-[color:var(--border-strong)]">
                            <div className="relative">
                                <button
                                    onClick={() =>
                                        setDropdownOpen(!dropdownOpen)
                                    }
                                    className={`w-full flex items-center gap-3 p-2 rounded-md hover:bg-[color:var(--panel-hover)] transition-colors ${SIDEBAR_TRANSITION} ${
                                        !isSidebarOpen && "justify-center"
                                    }`}
                                >
                                    <div className="w-9 h-9 rounded-full overflow-hidden bg-[#3ECF8E] text-white flex items-center justify-center text-xs font-semibold flex-shrink-0 font-['IBM_Plex_Mono']">
                                        {profileImageUrl ? (
                                            <img
                                                src={profileImageUrl}
                                                alt={getDisplayName()}
                                                className="w-full h-full object-cover"
                                                onError={(e) => {
                                                    e.currentTarget.style.display =
                                                        "none";
                                                }}
                                            />
                                        ) : (
                                            getUserInitials()
                                        )}
                                    </div>

                                    <div
                                        className={`flex items-center flex-1 min-w-0 overflow-hidden transition-all ${SIDEBAR_TRANSITION} ${
                                            isSidebarOpen
                                                ? "max-w-[160px] opacity-100"
                                                : "max-w-0 opacity-0"
                                        }`}
                                    >
                                        <div className="-mb-2 flex-1 text-left min-w-0">
                                            <p className="mb-0.5 text-[13px] font-medium text-[color:var(--ink)] truncate whitespace-nowrap">
                                                {getDisplayName()}
                                            </p>

                                            <p className="text-[11px] text-[color:var(--ink-4)] whitespace-nowrap">
                                                {getRoleLabel()}
                                            </p>
                                        </div>

                                        <ChevronUp
                                            className={`h-3.5 w-3.5 text-[color:var(--ink-4)] flex-shrink-0 transition-transform ${SIDEBAR_TRANSITION} ${
                                                dropdownOpen ? "rotate-180" : ""
                                            }`}
                                        />
                                    </div>
                                </button>

                                {dropdownOpen && (
                                    <div
                                        className={`absolute bottom-full left-0 right-0 mb-2 bg-[color:var(--panel)] rounded-lg shadow-[0_10px_30px_-12px_rgba(28,36,32,0.5)] border border-[color:var(--border-soft)] overflow-hidden z-30 ${
                                            !isSidebarOpen &&
                                            "left-1/2 -translate-x-1/2 w-48"
                                        }`}
                                    >
                                        <button
                                            onClick={() => {
                                                setDropdownOpen(false);
                                                setIsSettingsOpen(true);
                                            }}
                                            className="w-full flex items-center gap-3 px-4 py-3 hover:bg-[color:var(--panel-hover)] transition-colors text-left"
                                        >
                                            <Settings className="h-4 w-4 text-[color:var(--ink-4)]" />

                                            <span className="text-sm text-[color:var(--ink-2)]">
                                                Settings
                                            </span>
                                        </button>

                                        <div className="border-t border-[color:var(--border-soft)]" />

                                        <button
                                            onClick={() => {
                                                setDropdownOpen(false);
                                                handleLogout();
                                            }}
                                            disabled={loggingOut}
                                            className="w-full flex items-center gap-3 px-4 py-3 hover:bg-[color:var(--danger-hover)] transition-colors text-left disabled:cursor-not-allowed disabled:opacity-70"
                                        >
                                            {loggingOut ? (
                                                <>
                                                    <span
                                                        aria-hidden="true"
                                                        className="h-4 w-4 animate-spin rounded-full border-2 border-[color:var(--danger-ink)]/30 border-t-[color:var(--danger-ink)]"
                                                    />
                                                    <span className="text-sm text-[color:var(--danger-ink-2)]">
                                                        Logging out...
                                                    </span>
                                                </>
                                            ) : (
                                                <>
                                                    <LogOut className="h-4 w-4 text-[color:var(--danger-ink)]" />
                                                    <span className="text-sm text-[color:var(--danger-ink-2)]">
                                                        Logout
                                                    </span>
                                                </>
                                            )}
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    </aside>

                    {/* MAIN */}
                    <main
                        className={`transition-[padding-left] ${SIDEBAR_TRANSITION} will-change-[padding-left] ${
                            isSidebarOpen ? "pl-72" : "pl-28"
                        } flex flex-col min-h-screen`}
                    >
                        <header
                            className={`sticky top-3 z-30 px-4 pt-3 transition-[padding-left] ${SIDEBAR_TRANSITION}`}
                        >
                            <div className="bg-[color:var(--panel-glass)] backdrop-blur-md rounded-lg shadow-sm border border-[color:var(--border-soft)] px-6 py-3 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <button
                                        onClick={toggleSidebar}
                                        className="h-8 w-8 rounded-md hover:bg-[color:var(--panel-hover)] flex items-center justify-center transition-colors"
                                    >
                                        {isSidebarOpen ? (
                                            <PanelLeft className="h-4 w-4 text-[color:var(--ink-4)]" />
                                        ) : (
                                            <PanelRight className="h-4 w-4 text-[color:var(--ink-4)]" />
                                        )}
                                    </button>

                                    <div className="w-px h-5 bg-[color:var(--border-soft)]" />

                                    <p className="text-[11px] font-semibold tracking-[0.16em] text-[color:var(--brand-text)] uppercase font-['IBM_Plex_Mono']">
                                        {getPageTitle()}
                                    </p>
                                </div>

                                <div className="flex items-center gap-1">
                                    {shiftNumber && (
                                        <div
                                            className="hidden sm:flex items-center gap-1.5 mr-2 px-2.5 py-1 rounded-full bg-[color:var(--chip-bg)] border border-[color:var(--chip-border)] select-none"
                                            title="Current shift"
                                        >
                                            <span className="relative flex h-2 w-2">
                                                <span className="absolute inline-flex h-full w-full rounded-full bg-[#3ECF8E] opacity-75 animate-ping" />
                                                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#3ECF8E]" />
                                            </span>

                                            <span className="text-[10px] font-medium text-[color:var(--brand-text)] tracking-wide font-['IBM_Plex_Mono']">
                                                {shiftNumber}
                                            </span>
                                        </div>
                                    )}

                                    {viewOnly && (
                                        <button
                                            onClick={() =>
                                                setIsShiftModalOpen(true)
                                            }
                                            className="hidden sm:flex items-center gap-1.5 mr-2 px-2.5 py-1 rounded-full bg-[color:var(--warn-bg)] border border-[color:var(--warn-border)] select-none hover:bg-[color:var(--warn-hover)] transition-colors"
                                            title="Click to open a shift"
                                        >
                                            <span className="h-2 w-2 rounded-full bg-yellow-500" />

                                            <span className="text-[10px] font-medium text-[color:var(--warn-ink)] tracking-wide">
                                                View Only · Open Shift
                                            </span>
                                        </button>
                                    )}

                                    <button
                                        onClick={(e) =>
                                            setTheme(
                                                resolved === "dark"
                                                    ? "light"
                                                    : "dark",
                                                {
                                                    x: e.clientX,
                                                    y: e.clientY,
                                                },
                                            )
                                        }
                                        aria-label="Toggle dark mode"
                                        title={
                                            resolved === "dark"
                                                ? "Switch to light mode"
                                                : "Switch to dark mode"
                                        }
                                        className="relative p-2 rounded-md hover:bg-[color:var(--panel-hover)] transition-colors"
                                    >
                                        {resolved === "dark" ? (
                                            <Sun className="h-4 w-4 text-[color:var(--ink-3)]" />
                                        ) : (
                                            <Moon className="h-4 w-4 text-[color:var(--ink-3)]" />
                                        )}
                                    </button>

                                    <button
                                        onClick={() => setChatOpen(true)}
                                        className="relative p-2 rounded-md hover:bg-[color:var(--panel-hover)] transition-colors"
                                    >
                                        <MessageCircle className="h-4 w-4 text-[color:var(--ink-3)]" />
                                    </button>
                                </div>
                            </div>
                        </header>

                        {/* MAIN CONTENT */}
                        <div className="main-content-scroll flex-1 p-6 overflow-y-auto">
                            <Outlet />
                        </div>
                    </main>
                </div>

                {/* =====================================
                    CHAT BOX WITH PROFILE PHOTOS
                ===================================== */}

                {chatOpen && (
                    <>
                        {isCashier ? (
                            chatRecipientLoading ? (
                                <div className="fixed bottom-4 right-4 z-50 rounded-xl border bg-white px-5 py-4 text-sm text-slate-500 shadow-xl">
                                    Loading admin...
                                </div>
                            ) : chatRecipient ? (
                                <ChatBox
                                    userId={chatRecipient.id}
                                    userName={
                                        [
                                            chatRecipient.first_name,
                                            chatRecipient.last_name,
                                        ]
                                            .filter(Boolean)
                                            .join(" ") || "Admin"
                                    }
                                    userRole="Admin"
                                    userProfileImage={
                                        chatRecipient.avatar_url ||
                                        chatRecipient.profile_image ||
                                        null
                                    }
                                    onClose={() => setChatOpen(false)}
                                />
                            ) : (
                                <div className="fixed bottom-4 right-4 z-50 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500 shadow-xl">
                                    No admin account found.
                                    <button
                                        onClick={() => setChatOpen(false)}
                                        className="ml-3 text-emerald-600"
                                    >
                                        Close
                                    </button>
                                </div>
                            )
                        ) : (
                            <ChatBox
                                userId={user?.id || 1}
                                userName={getDisplayName()}
                                userRole={getRoleLabel()}
                                userProfileImage={
                                    user?.avatar_url ||
                                    user?.profile_image ||
                                    null
                                }
                                onClose={() => setChatOpen(false)}
                            />
                        )}
                    </>
                )}

                {isSettingsOpen && (
                    <SettingsModal onClose={() => setIsSettingsOpen(false)} />
                )}

                {isShiftModalOpen && (
                    <ShiftStatusModal
                        open={isShiftModalOpen}
                        onClose={() => {
                            setIsShiftModalOpen(false);
                            refreshShift();
                        }}
                        onShiftChange={(s) => {
                            setHasShift(!!s);
                            setShiftNumber(s?.shift_number ?? null);
                        }}
                        onLogout={() => {
                            setIsShiftModalOpen(false);
                            handleLogout();
                        }}
                    />
                )}

                <CloseShiftModal
                    open={isCloseShiftModalOpen}
                    shift={currentShift}
                    onClose={() => setIsCloseShiftModalOpen(false)}
                    onLogout={handleCloseShiftAndLogout}
                    loading={closingShift}
                />
            </>
        </ShiftContext.Provider>
    );
}
