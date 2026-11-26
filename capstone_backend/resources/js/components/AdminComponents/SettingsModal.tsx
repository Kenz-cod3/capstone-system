import React, { useState, useEffect } from "react";
import {
    Settings,
    User,
    Lock,
    Bell,
    Shield,
    HelpCircle,
    X,
    Camera,
    CheckCircle2,
    Calendar,
    ChevronRight,
    Save,
    Mail,
    Phone,
    MapPin,
    Info,
    Sun,
    Moon,
    Monitor,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import api, { API_BASE } from "@/services/api";
import { useTheme, type ThemeMode } from "@/lib/theme";
import { cn } from "@/lib/utils";

// Shared styles mapped to your CSS variables
const inputClass =
    "w-full pl-9 pr-3 py-2.5 rounded-lg border border-[color:var(--border-strong)] bg-[color:var(--app-bg)] text-[color:var(--ink)] placeholder:text-[color:var(--ink-4)] " +
    "focus:bg-[color:var(--panel)] focus:border-[#3ECF8E] focus:ring-1 focus:ring-[#3ECF8E] outline-none text-sm transition-colors";

const passwordInputClass =
    "w-full p-2.5 rounded-lg border border-[color:var(--border-strong)] bg-[color:var(--app-bg)] text-[color:var(--ink)] placeholder:text-[color:var(--ink-4)] " +
    "focus:bg-[color:var(--panel)] focus:border-[#3ECF8E] focus:ring-1 focus:ring-[#3ECF8E] outline-none text-sm transition-colors";

const cardClass =
    "bg-[color:var(--panel)] rounded-2xl border border-[color:var(--border-strong)] shadow-sm";

const labelClass =
    "text-xs font-medium text-[color:var(--ink-2)] mb-1 block";

export default function SettingsModal({ onClose }: { onClose: () => void }) {
    const user = JSON.parse(localStorage.getItem("user") || "null");

    type SectionId =
        | "account"
        | "notifications"
        | "security"
        | "privacy"
        | "help";
    const [activeSection, setActiveSection] = useState<SectionId>("account");
    const [emailNotifications, setEmailNotifications] = useState(true);
    const [pushNotifications, setPushNotifications] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    // Theme (system detection is handled in lib/theme.ts)
    const { mode: theme, resolved, setTheme } = useTheme();
    const isDark = resolved === "dark";

    const [image, setImage] = useState<File | null>(null);
    const [preview, setPreview] = useState<string | null>(null);
    const [currentUser, setCurrentUser] = useState(user);

    const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setImage(file);

        const previewUrl = URL.createObjectURL(file);
        setPreview(previewUrl);

        setCurrentUser((prev: any) => ({
            ...prev,
            profile_image: previewUrl,
        }));
    };

    const [profile, setProfile] = useState({
        first_name: user?.first_name || "",
        last_name: user?.last_name || "",
        email: user?.email || "",
        contact_number: user?.contact_number || "",
        address: user?.address || "",
        profile_image: user?.profile_image || "",
    });

    const [passwordData, setPasswordData] = useState({
        current_password: "",
        new_password: "",
        confirm_password: "",
    });

    useEffect(() => {
        const handleEsc = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                onClose();
            }
        };

        window.addEventListener("keydown", handleEsc);
        return () => window.removeEventListener("keydown", handleEsc);
    }, [onClose]);

    useEffect(() => {
        if (!user) return;

        const fetchUser = async () => {
            try {
                const res = await api.get("/users/" + user.id);
                const freshUser = res.data.data || res.data.user || res.data;

                setCurrentUser(freshUser);
                localStorage.setItem("user", JSON.stringify(freshUser));
            } catch (error) {
                console.error("Failed to fetch user", error);
            }
        };

        fetchUser();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Session check goes AFTER all hooks so hook order stays stable
    if (!user) {
        alert("Session expired. Please login again.");
        window.location.replace("/");
        return null;
    }

    const sections: { id: SectionId; name: string; icon: typeof User }[] = [
        { id: "account", name: "Profile", icon: User },
        { id: "notifications", name: "General", icon: Settings },
        { id: "security", name: "Security", icon: Lock },
        { id: "privacy", name: "Preferences", icon: Bell },
        { id: "help", name: "About", icon: Info },
    ];

    const sectionMeta: Record<
        SectionId,
        { title: string; description: string }
    > = {
        account: {
            title: "Account Settings",
            description:
                "Update your personal information and manage your account.",
        },
        security: {
            title: "Change Password",
            description: "Update your password to keep your account secure.",
        },
        notifications: {
            title: "Notification Settings",
            description: "Choose how you want to be notified.",
        },
        privacy: {
            title: "Privacy & Security",
            description: "Manage your privacy and security preferences.",
        },
        help: {
            title: "Help & Support",
            description: "Find answers or get in touch with our team.",
        },
    };

    const themeOptions: { id: ThemeMode; label: string; icon: typeof Sun }[] =
        [
            { id: "light", label: "Light", icon: Sun },
            { id: "dark", label: "Dark", icon: Moon },
            { id: "system", label: "System", icon: Monitor },
        ];

    const handleSave = async () => {
        const isChanged =
            profile.first_name !== user.first_name ||
            profile.last_name !== user.last_name ||
            profile.email !== user.email ||
            profile.contact_number !== user.contact_number ||
            profile.address !== user.address ||
            image !== null;

        if (!isChanged) {
            alert("No changes detected");
            setIsSaving(false);
            return;
        }

        setIsSaving(true);

        try {
            const token = localStorage.getItem("token");

            if (!token) {
                alert("Session expired. Please login again.");
                window.location.replace("/");
                return;
            }

            const formData = new FormData();

            formData.append("first_name", profile.first_name);
            formData.append("last_name", profile.last_name);
            formData.append("email", profile.email);
            formData.append("contact_number", profile.contact_number);
            formData.append("address", profile.address);

            if (image) {
                formData.append("profile_image", image);
            }

            formData.append("_method", "PUT");

            const res = await api.post("/users/" + user.id, formData);

            const updatedUser = res.data.data || res.data.user || res.data;

            localStorage.setItem("user", JSON.stringify(updatedUser));
            setCurrentUser(updatedUser);

            alert("Profile updated successfully!");
            onClose();
        } catch (error: any) {
            console.error(error);

            if (error.response) {
                alert(error.response.data.message || "Update failed");
            } else {
                alert("Network error");
            }
        } finally {
            setIsSaving(false);
        }
    };

    const handleChangePassword = async () => {
        try {
            if (passwordData.new_password !== passwordData.confirm_password) {
                alert("Passwords do not match");
                return;
            }

            if (passwordData.new_password.length < 6) {
                alert("Password must be at least 6 characters");
                return;
            }

            await api.post("/change-password", passwordData);

            alert("Password updated successfully!");

            setPasswordData({
                current_password: "",
                new_password: "",
                confirm_password: "",
            });
        } catch (error: any) {
            console.error(error);
            alert(error.response?.data?.message || "Failed to update password");
        }
    };

    const handleProfileChange = (field: string, value: string) => {
        setProfile((prev) => ({ ...prev, [field]: value }));
    };

    const fallback = `https://ui-avatars.com/api/?name=${profile.first_name}+${profile.last_name}&background=3ECF8E&color=fff`;

    const getImageUrl = (img?: string | null) => {
        if (!img) return null;
        if (img.startsWith("http")) return img;
        return `${API_BASE}/storage/${img}`;
    };

    const memberSince = currentUser?.created_at
        ? new Date(currentUser.created_at).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
          })
        : "—";

    const isVerified = !!(
        currentUser?.email_verified_at || currentUser?.is_verified
    );

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop */}
            <div
                className="fixed inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-sm transition-opacity"
                onClick={onClose}
            />

            {/* Modal Container */}
            <div className="relative w-full max-w-5xl bg-[color:var(--panel)] rounded-2xl shadow-[0_20px_50px_-12px_rgba(0,0,0,0.25)] dark:shadow-[0_20px_50px_-12px_rgba(0,0,0,0.6)] overflow-hidden animate-in zoom-in-95 fade-in duration-200 border border-[color:var(--border-strong)]">
                
                {/* Header */}
                <div className="px-6 py-4 border-b border-[color:var(--border-strong)] bg-[color:var(--panel)]">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="h-9 w-9 rounded-xl bg-[color:var(--chip-bg)] flex items-center justify-center border border-[color:var(--chip-border)]">
                                <Settings className="h-4 w-4 text-[color:var(--brand-text)]" />
                            </div>
                            <div>
                                <h1 className="text-base font-semibold text-[color:var(--ink)]">
                                    Settings
                                </h1>
                                <p className="text-xs text-[color:var(--ink-4)]">
                                    Manage your account and preferences
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-1">
                            {/* Quick light/dark toggle */}
                            <button
                                onClick={(e) =>
                                    setTheme(
                                        resolved === "dark" ? "light" : "dark",
                                        { x: e.clientX, y: e.clientY },
                                    )
                                }
                                aria-label="Toggle dark mode"
                                title="Toggle dark mode"
                                className="p-1.5 rounded-lg hover:bg-[color:var(--panel-hover)] transition-colors"
                            >
                                {resolved === "dark" ? (
                                    <Sun className="h-4 w-4 text-[color:var(--ink-3)]" />
                                ) : (
                                    <Moon className="h-4 w-4 text-[color:var(--ink-3)]" />
                                )}
                            </button>
                            <button
                                onClick={onClose}
                                aria-label="Close settings"
                                className="p-1.5 rounded-lg hover:bg-[color:var(--panel-hover)] transition-colors"
                            >
                                <X className="h-4 w-4 text-[color:var(--ink-3)]" />
                            </button>
                        </div>
                    </div>
                </div>

                <div className="flex flex-col md:flex-row h-[70vh] overflow-hidden">
                    {/* Sidebar */}
                    <div className="md:w-64 flex-shrink-0 border-r border-[color:var(--border-strong)] bg-[color:var(--panel)] overflow-y-auto scrollbar-mint">
                        <div className="p-3 space-y-1">
                            {sections.map((section) => {
                                const Icon = section.icon;
                                const isActive = activeSection === section.id;

                                return (
                                    <button
                                        key={section.id}
                                        onClick={() =>
                                            setActiveSection(section.id)
                                        }
                                        className={cn(
                                            "w-full flex items-center gap-4 px-4 py-3 rounded-lg text-left transition-all duration-150",
                                            isActive
                                                ? "bg-[color:var(--chip-bg)] text-[color:var(--brand-text)] font-medium border border-[color:var(--chip-border)]"
                                                : "text-[color:var(--ink-3)] hover:bg-[color:var(--panel-hover)] border border-transparent"
                                        )}
                                    >
                                        <Icon
                                            className={cn(
                                                "h-5 w-5 flex-shrink-0",
                                                isActive
                                                    ? "text-[color:var(--brand-text)]"
                                                    : "text-[color:var(--ink-4)]"
                                            )}
                                        />

                                        <span className="text-[15px] flex-1">
                                            {section.name}
                                        </span>

                                        {isActive && (
                                            <ChevronRight className="h-4 w-4 text-[color:var(--brand-text)]" />
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Main content */}
                    <div className="flex-1 overflow-y-auto scrollbar-mint bg-[color:var(--app-bg)]">
                        <div className="p-6 space-y-5">
                            
                            {/* Section header + verified badge */}
                            <div className="flex items-start justify-between gap-4">
                                <div>
                                    <h2 className="text-lg font-semibold text-[color:var(--ink)]">
                                        {sectionMeta[activeSection].title}
                                    </h2>
                                    <p className="text-xs text-[color:var(--ink-4)] mt-0.5">
                                        {sectionMeta[activeSection].description}
                                    </p>
                                </div>
                                {activeSection === "account" && (
                                    <div
                                        className={cn(
                                            "flex items-center gap-2 px-3 py-2 rounded-xl flex-shrink-0 border",
                                            isVerified
                                                ? "bg-[color:var(--chip-bg)] border-[color:var(--chip-border)]"
                                                : "bg-[color:var(--warn-bg)] border-[color:var(--warn-border)]"
                                        )}
                                    >
                                        <CheckCircle2
                                            className={cn(
                                                "h-4 w-4",
                                                isVerified
                                                    ? "text-[color:var(--brand-text)]"
                                                    : "text-[color:var(--warn-ink)]"
                                            )}
                                        />
                                        <div className="leading-tight">
                                            <p
                                                className={cn(
                                                    "text-xs font-semibold",
                                                    isVerified
                                                        ? "text-[color:var(--brand-text)]"
                                                        : "text-[color:var(--warn-ink)]"
                                                )}
                                            >
                                                {isVerified
                                                    ? "Verified Account"
                                                    : "Unverified Account"}
                                            </p>

                                            <p
                                                className={cn(
                                                    "text-[10px] mt-0.5 whitespace-nowrap",
                                                    isVerified
                                                        ? "text-[color:var(--brand-text)]"
                                                        : "text-[color:var(--warn-ink)]"
                                                )}
                                            >
                                                {isVerified
                                                    ? "Your account is verified and ready to use"
                                                    : "Please verify your account to access all features"}
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Account Settings */}
                            {activeSection === "account" && (
                                <>
                                    {/* Profile Information card */}
                                    <div className={cn(cardClass, "p-5 space-y-5")}>
                                        <div className="flex items-center justify-between flex-wrap gap-4">
                                            <div className="flex items-center gap-3">
                                                <div className="h-9 w-9 rounded-full bg-[color:var(--chip-bg)] border border-[color:var(--chip-border)] flex items-center justify-center flex-shrink-0">
                                                    <User className="h-5 w-5 text-[color:var(--brand-text)]" />
                                                </div>

                                                <div className="leading-tight">
                                                    <p className="text-sm font-semibold text-[color:var(--ink)]">
                                                        Profile Information
                                                    </p>

                                                    <p className="text-xs text-[color:var(--ink-4)] mt-0.5 whitespace-nowrap">
                                                        Keep your information up
                                                        to date for a better
                                                        experience
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-3">
                                                <div className="relative">
                                                    <div className="h-14 w-14 rounded-full overflow-hidden border-2 border-[#3ECF8E]">
                                                        <img
                                                            src={
                                                                currentUser?.profile_image?.startsWith(
                                                                    "blob:",
                                                                )
                                                                    ? currentUser.profile_image
                                                                    : getImageUrl(
                                                                          currentUser?.profile_image,
                                                                      ) ||
                                                                      fallback
                                                            }
                                                            alt="Profile"
                                                            className="w-full h-full object-cover"
                                                            onError={(e) => {
                                                                e.currentTarget.src =
                                                                    fallback;
                                                            }}
                                                        />
                                                    </div>
                                                    <label className="absolute -bottom-1 -right-1 p-1 bg-[color:var(--panel)] rounded-full shadow-md border border-[color:var(--border-strong)] hover:bg-[color:var(--panel-hover)] transition-colors cursor-pointer">
                                                        <Camera className="h-3 w-3 text-[color:var(--ink-2)]" />
                                                        <input
                                                            type="file"
                                                            accept="image/*"
                                                            onChange={
                                                                handleImageChange
                                                            }
                                                            className="hidden"
                                                        />
                                                    </label>
                                                </div>
                                                <div className="leading-tight">
                                                    <p className="text-xs font-medium text-[color:var(--ink-2)]">
                                                        Profile Photo
                                                    </p>
                                                    <p className="text-[10px] text-[color:var(--ink-4)]">
                                                        Upload a new photo. JPG,
                                                        PNG up to 2MB.
                                                    </p>
                                                    <label className="inline-flex items-center gap-1.5 mt-1.5 text-xs font-medium text-[color:var(--brand-text)] border border-[color:var(--chip-border)] bg-[color:var(--chip-bg)] hover:opacity-80 rounded-lg px-2.5 py-1 cursor-pointer transition-opacity">
                                                        <Camera className="h-3 w-3" />
                                                        Change Photo
                                                        <input
                                                            type="file"
                                                            accept="image/*"
                                                            onChange={
                                                                handleImageChange
                                                            }
                                                            className="hidden"
                                                        />
                                                    </label>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-4">
                                            <div>
                                                <label className={labelClass}>
                                                    First Name
                                                </label>
                                                <div className="relative">
                                                    <User className="h-3.5 w-3.5 text-[color:var(--ink-4)] absolute left-3 top-1/2 -translate-y-1/2" />
                                                    <input
                                                        type="text"
                                                        value={
                                                            profile.first_name
                                                        }
                                                        onChange={(e) =>
                                                            handleProfileChange(
                                                                "first_name",
                                                                e.target.value,
                                                            )
                                                        }
                                                        className={inputClass}
                                                    />
                                                </div>
                                            </div>
                                            <div>
                                                <label className={labelClass}>
                                                    Last Name
                                                </label>
                                                <div className="relative">
                                                    <User className="h-3.5 w-3.5 text-[color:var(--ink-4)] absolute left-3 top-1/2 -translate-y-1/2" />
                                                    <input
                                                        type="text"
                                                        value={
                                                            profile.last_name
                                                        }
                                                        onChange={(e) =>
                                                            handleProfileChange(
                                                                "last_name",
                                                                e.target.value,
                                                            )
                                                        }
                                                        className={inputClass}
                                                    />
                                                </div>
                                            </div>
                                            <div>
                                                <label className={labelClass}>
                                                    Email Address
                                                </label>
                                                <div className="relative">
                                                    <Mail className="h-3.5 w-3.5 text-[color:var(--ink-4)] absolute left-3 top-1/2 -translate-y-1/2" />
                                                    <input
                                                        type="email"
                                                        value={profile.email}
                                                        onChange={(e) =>
                                                            handleProfileChange(
                                                                "email",
                                                                e.target.value,
                                                            )
                                                        }
                                                        className={inputClass}
                                                    />
                                                </div>
                                            </div>
                                            <div>
                                                <label className={labelClass}>
                                                    Phone Number
                                                </label>
                                                <div className="relative">
                                                    <Phone className="h-3.5 w-3.5 text-[color:var(--ink-4)] absolute left-3 top-1/2 -translate-y-1/2" />
                                                    <input
                                                        type="tel"
                                                        value={
                                                            profile.contact_number
                                                        }
                                                        onChange={(e) =>
                                                            handleProfileChange(
                                                                "contact_number",
                                                                e.target.value,
                                                            )
                                                        }
                                                        className={inputClass}
                                                        placeholder="+63 912 345 6789"
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        <div>
                                            <label className={labelClass}>
                                                Address
                                            </label>
                                            <div className="relative">
                                                <MapPin className="h-3.5 w-3.5 text-[color:var(--ink-4)] absolute left-3 top-3" />
                                                <input
                                                    type="text"
                                                    value={profile.address}
                                                    onChange={(e) =>
                                                        handleProfileChange(
                                                            "address",
                                                            e.target.value,
                                                        )
                                                    }
                                                    className={inputClass}
                                                    placeholder="Enter your address"
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* Account Information card */}
                                    <div className={cn(cardClass, "p-5 space-y-4")}>
                                        <div className="flex items-center gap-3">
                                            <div className="h-9 w-9 rounded-full bg-[color:var(--chip-bg)] border border-[color:var(--chip-border)] flex items-center justify-center flex-shrink-0">
                                                <Shield className="h-5 w-5 text-[color:var(--brand-text)]" />
                                            </div>

                                            <div className="leading-tight">
                                                <p className="text-sm font-semibold text-[color:var(--ink)]">
                                                    Account Information
                                                </p>

                                                <p className="text-xs text-[color:var(--ink-4)] mt-0.5">
                                                    View your account details
                                                    and status
                                                </p>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-3 bg-[color:var(--app-bg)] rounded-xl border border-[color:var(--border-strong)] overflow-hidden">
                                            {/* Account Status */}
                                            <div className="p-4">
                                                <p className="text-[11px] font-medium text-[color:var(--ink-4)] mb-2">
                                                    Account Status
                                                </p>

                                                <div className="flex items-center gap-2">
                                                    <CheckCircle2
                                                        className={cn(
                                                            "h-4 w-4",
                                                            isVerified
                                                                ? "text-[color:var(--brand-text)]"
                                                                : "text-[color:var(--warn-ink)]"
                                                        )}
                                                    />

                                                    <span
                                                        className={cn(
                                                            "text-sm font-medium",
                                                            isVerified
                                                                ? "text-[color:var(--brand-text)]"
                                                                : "text-[color:var(--warn-ink)]"
                                                        )}
                                                    >
                                                        {isVerified
                                                            ? "Verified"
                                                            : "Unverified"}
                                                    </span>
                                                </div>

                                                <p className="text-[10px] text-[color:var(--ink-4)] mt-1.5 whitespace-nowrap">
                                                    Your account is verified and
                                                    ready to use
                                                </p>
                                            </div>

                                            {/* Member Since */}
                                            <div className="p-4 border-l border-[color:var(--border-strong)]">
                                                <p className="text-[11px] font-medium text-[color:var(--ink-4)] mb-2">
                                                    Member Since
                                                </p>

                                                <div className="flex items-center gap-2">
                                                    <Calendar className="h-4 w-4 text-[color:var(--ink-4)]" />

                                                    <span className="text-sm font-medium text-[color:var(--ink)]">
                                                        {memberSince}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Account Type */}
                                            <div className="p-4 border-l border-[color:var(--border-strong)]">
                                                <p className="text-[11px] font-medium text-[color:var(--ink-4)] mb-2">
                                                    Account Type
                                                </p>

                                                <div className="flex items-center gap-2">
                                                    <User className="h-4 w-4 text-[color:var(--ink-4)]" />

                                                    <span className="text-sm font-medium text-[color:var(--ink)]">
                                                        {user?.role
                                                            ? user.role
                                                                  .charAt(0)
                                                                  .toUpperCase() +
                                                              user.role.slice(1)
                                                            : "Guest"}
                                                    </span>
                                                </div>

                                                <p className="text-[10px] text-[color:var(--ink-4)] mt-1.5">
                                                    Regular user
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                </>
                            )}

                            {/* Change Password */}
                            {activeSection === "security" && (
                                <div className={cn(cardClass, "p-5 space-y-4")}>
                                    <div>
                                        <label className={labelClass}>
                                            Current Password
                                        </label>
                                        <input
                                            type="password"
                                            value={passwordData.current_password}
                                            onChange={(e) =>
                                                setPasswordData({
                                                    ...passwordData,
                                                    current_password:
                                                        e.target.value,
                                                })
                                            }
                                            className={passwordInputClass}
                                            placeholder="Enter current password"
                                        />
                                    </div>
                                    <div>
                                        <label className={labelClass}>
                                            New Password
                                        </label>
                                        <input
                                            type="password"
                                            value={passwordData.new_password}
                                            onChange={(e) =>
                                                setPasswordData({
                                                    ...passwordData,
                                                    new_password:
                                                        e.target.value,
                                                })
                                            }
                                            className={passwordInputClass}
                                            placeholder="Enter new password"
                                        />
                                    </div>
                                    <div>
                                        <label className={labelClass}>
                                            Confirm New Password
                                        </label>
                                        <input
                                            type="password"
                                            value={passwordData.confirm_password}
                                            onChange={(e) =>
                                                setPasswordData({
                                                    ...passwordData,
                                                    confirm_password:
                                                        e.target.value,
                                                })
                                            }
                                            className={passwordInputClass}
                                            placeholder="Confirm new password"
                                        />
                                    </div>
                                    <Button
                                        onClick={handleChangePassword}
                                        disabled={
                                            !passwordData.current_password ||
                                            !passwordData.new_password ||
                                            !passwordData.confirm_password
                                        }
                                        className="bg-[#3ECF8E] hover:bg-[#2fa876] text-white w-full disabled:opacity-50 transition-colors"
                                    >
                                        Change Password
                                    </Button>
                                </div>
                            )}

                            {/* Notification Settings + Appearance */}
                            {activeSection === "notifications" && (
                                <>
                                    <div className={cn(cardClass, "p-5 space-y-4")}>
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <p className="text-sm font-medium text-[color:var(--ink)]">
                                                    Email Notifications
                                                </p>
                                                <p className="text-xs text-[color:var(--ink-4)]">
                                                    Receive updates via email
                                                </p>
                                            </div>
                                            <Switch
                                                checked={emailNotifications}
                                                onCheckedChange={
                                                    setEmailNotifications
                                                }
                                                className="data-[state=checked]:bg-[#3ECF8E]"
                                            />
                                        </div>
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <p className="text-sm font-medium text-[color:var(--ink)]">
                                                    Push Notifications
                                                </p>
                                                <p className="text-xs text-[color:var(--ink-4)]">
                                                    Get real-time alerts
                                                </p>
                                            </div>
                                            <Switch
                                                checked={pushNotifications}
                                                onCheckedChange={
                                                    setPushNotifications
                                                }
                                                className="data-[state=checked]:bg-[#3ECF8E]"
                                            />
                                        </div>
                                    </div>

                                    {/* Appearance */}
                                    <div className={cn(cardClass, "p-5 space-y-4")}>
                                        <div>
                                            <p className="text-sm font-medium text-[color:var(--ink)]">
                                                Appearance
                                            </p>
                                            <p className="text-xs text-[color:var(--ink-4)]">
                                                {theme === "system"
                                                    ? `Following your device — currently ${resolved}`
                                                    : "Choose light, dark, or match your device"}
                                            </p>
                                        </div>

                                        <div
                                            role="radiogroup"
                                            aria-label="Theme"
                                            className="grid grid-cols-3 gap-2"
                                        >
                                            {themeOptions.map((opt) => {
                                                const OptIcon = opt.icon;
                                                const selected =
                                                    theme === opt.id;

                                                return (
                                                    <button
                                                        key={opt.id}
                                                        role="radio"
                                                        aria-checked={selected}
                                                        onClick={(e) =>
                                                            setTheme(opt.id, {
                                                                x: e.clientX,
                                                                y: e.clientY,
                                                            })
                                                        }
                                                        className={cn(
                                                            "flex flex-col items-center gap-1.5 rounded-xl border px-3 py-3 text-xs font-medium transition-colors",
                                                            selected
                                                                ? "border-[#3ECF8E] bg-[color:var(--chip-bg)] text-[color:var(--brand-text)]"
                                                                : "border-[color:var(--border-strong)] bg-[color:var(--app-bg)] text-[color:var(--ink-3)] hover:bg-[color:var(--panel-hover)]"
                                                        )}
                                                    >
                                                        <OptIcon className="h-4 w-4" />
                                                        {opt.label}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </>
                            )}

                            {/* Privacy & Security */}
                            {activeSection === "privacy" && (
                                <div className={cn(cardClass, "p-5")}>
                                    <p className="text-sm text-[color:var(--ink-3)]">
                                        Your data is protected. Contact support
                                        to request a data export or account
                                        deletion.
                                    </p>
                                </div>
                            )}

                            {/* Help & Support */}
                            {activeSection === "help" && (
                                <div className={cn(cardClass, "p-5 space-y-1")}>
                                    <div className="flex items-center gap-2 p-2 rounded-lg hover:bg-[color:var(--panel-hover)] transition-colors cursor-pointer">
                                        <HelpCircle className="h-4 w-4 text-[color:var(--ink-4)]" />
                                        <div>
                                            <p className="text-sm font-medium text-[color:var(--ink)]">
                                                Support
                                            </p>
                                            <p className="text-xs text-[color:var(--ink-4)]">
                                                Get help from our team
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 p-2 rounded-lg hover:bg-[color:var(--panel-hover)] transition-colors cursor-pointer">
                                        <Shield className="h-4 w-4 text-[color:var(--ink-4)]" />
                                        <div>
                                            <p className="text-sm font-medium text-[color:var(--ink)]">
                                                Privacy Policy
                                            </p>
                                            <p className="text-xs text-[color:var(--ink-4)]">
                                                Read our privacy policy
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Save Button */}
                            <div className="flex justify-end gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={onClose}
                                    disabled={isSaving}
                                    className="inline-flex h-8 items-center rounded-md border border-[color:var(--border-strong)] bg-[color:var(--panel)] px-3 text-sm font-medium text-[color:var(--ink-2)] transition-colors hover:bg-[color:var(--panel-hover)] disabled:opacity-50"
                                >
                                    Cancel
                                </button>
                                <Button
                                    onClick={handleSave}
                                    className="bg-[#146C4B] hover:bg-[#0f543a] text-white dark:bg-[#3ECF8E] dark:hover:bg-[#2fa876] dark:text-[#0b0f0d] transition-colors"
                                    disabled={isSaving}
                                >
                                    {isSaving ? (
                                        <>
                                            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current mr-2"></div>
                                            Saving...
                                        </>
                                    ) : (
                                        <>
                                            <Save className="h-4 w-4 mr-1" />
                                            Save Changes
                                        </>
                                    )}
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}