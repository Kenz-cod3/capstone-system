import { useEffect, useState, useCallback } from "react";
import { WifiOff } from "lucide-react";
import logoL from "../../images/logoL.png";
import logoD from "../../images/logoD.png";

interface NoInternetScreenProps {
    /** Called when the user taps "Try Again" and the browser reports it's back online. */
    onRetry?: () => void;
}

export default function NoInternetScreen({ onRetry }: NoInternetScreenProps) {
    const [isChecking, setIsChecking] = useState(false);
    const [dots, setDots] = useState("");
    
    // Theme tracking for the logo swap
    const [isDark, setIsDark] = useState(
        () => typeof document !== "undefined" && document.documentElement.classList.contains("dark")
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

    // Animated "..." dots, same feel as LoadingScreen
    useEffect(() => {
        const interval = setInterval(() => {
            setDots((prev) => (prev.length >= 3 ? "" : prev + "."));
        }, 500);

        return () => clearInterval(interval);
    }, []);

    const handleRetry = useCallback(() => {
        setIsChecking(true);

        // Small delay so the button feedback is actually visible
        setTimeout(() => {
            if (navigator.onLine) {
                onRetry ? onRetry() : window.location.reload();
            } else {
                setIsChecking(false);
            }
        }, 800);
    }, [onRetry]);

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-[color:var(--panel)] transition-opacity duration-500">
            <div className="flex flex-col items-center gap-4 px-6 text-center">
                {/* Animated Logo + Offline Badge */}
                <div className="relative">
                    <div className="absolute inset-0 rounded-full bg-red-400 opacity-20 animate-ping"></div>

                    <img
                        src={isDark ? logoD : logoL}
                        alt="Logo"
                        className="relative w-24 h-24 object-contain opacity-60 grayscale transition-opacity duration-300"
                    />

                    <div className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-red-500 shadow-md ring-4 ring-[color:var(--panel)]">
                        <WifiOff className="h-4 w-4 text-white" />
                    </div>
                </div>

                {/* Title */}
                <div className="space-y-1">
                    <p className="text-base font-semibold text-[color:var(--ink)]">
                        No Internet Connection
                    </p>
                    <p className="text-sm text-[color:var(--ink-4)]">
                        Please check your connection and try again.
                    </p>
                </div>

                {/* Checking indicator */}
                {isChecking && (
                    <p className="text-xs font-medium text-[color:var(--ink-4)]">
                        Checking connection{dots}
                    </p>
                )}

                {/* Retry Button */}
                <button
                    onClick={handleRetry}
                    disabled={isChecking}
                    className="mt-2 rounded-full bg-[#3ECF8E] px-6 py-2.5 text-sm font-medium text-white shadow-sm transition-all duration-200 hover:bg-[#2fa876] active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
                >
                    {isChecking ? "Checking..." : "Try Again"}
                </button>
            </div>
        </div>
    );
}