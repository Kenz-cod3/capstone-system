import { useEffect, useState } from "react";
import { flushSync } from "react-dom";

export type ThemeMode = "light" | "dark" | "system";

/** Where the reveal animation starts (usually the clicked button's position). */
export type ThemeOrigin = { x: number; y: number };

const STORAGE_KEY = "theme";
const CHANGE_EVENT = "app-theme-change";

const systemQuery = () => window.matchMedia("(prefers-color-scheme: dark)");
const prefersReducedMotion = () =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const getStoredTheme = (): ThemeMode => {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved === "light" || saved === "dark" || saved === "system") {
            return saved;
        }
    } catch {
        /* storage blocked */
    }
    // Walang saved choice -> sundin ang system
    return "system";
};

/** Returns the actual look ("light" | "dark") for a given mode. */
export const resolveTheme = (mode: ThemeMode): "light" | "dark" =>
    mode === "system"
        ? systemQuery().matches
            ? "dark"
            : "light"
        : mode;

/** Adds/removes the `dark` class on <html>. Optional soft color fade (fallback). */
export const applyTheme = (mode: ThemeMode, fade = false) => {
    const root = document.documentElement;
    const isDark = resolveTheme(mode) === "dark";

    if (fade && !prefersReducedMotion()) {
        root.classList.add("theme-transition");
        window.setTimeout(() => root.classList.remove("theme-transition"), 400);
    }

    root.classList.toggle("dark", isDark);
    root.style.colorScheme = isDark ? "dark" : "light";
};

const store = (mode: ThemeMode) => {
    try {
        localStorage.setItem(STORAGE_KEY, mode);
    } catch {
        /* ignore */
    }
};

const notify = () => window.dispatchEvent(new Event(CHANGE_EVENT));

type ViewTransitionDoc = Document & {
    startViewTransition?: (cb: () => void) => {
        ready: Promise<void>;
        finished: Promise<void>;
    };
};

/**
 * Change the theme.
 * - Modern browsers: a circular reveal that expands from `origin`
 *   (View Transitions API). The whole page, including React-rendered
 *   components, switches inside one snapshot, so nothing flickers.
 * - Older browsers: soft color fade.
 * - "Reduce motion": instant switch.
 */
export const setTheme = (mode: ThemeMode, origin?: ThemeOrigin) => {
    const root = document.documentElement;
    const willBeDark = resolveTheme(mode) === "dark";
    const isDarkNow = root.classList.contains("dark");

    const commit = () => {
        store(mode);
        applyTheme(mode, false);
        // flushSync => React re-renders (modal etc.) BEFORE the new snapshot is taken
        flushSync(notify);
    };

    // Nothing visible changes (e.g. Dark -> System while the OS is dark)
    if (willBeDark === isDarkNow) {
        commit();
        return;
    }

    if (prefersReducedMotion()) {
        commit();
        return;
    }

    const doc = document as ViewTransitionDoc;

    // Fallback: color fade
    if (!doc.startViewTransition) {
        store(mode);
        applyTheme(mode, true);
        notify();
        return;
    }

    const x = origin?.x ?? window.innerWidth / 2;
    const y = origin?.y ?? window.innerHeight / 2;
    const radius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
    );

    const transition = doc.startViewTransition(commit);

    transition.ready
        .then(() => {
            root.animate(
                {
                    clipPath: [
                        `circle(0px at ${x}px ${y}px)`,
                        `circle(${radius}px at ${x}px ${y}px)`,
                    ],
                },
                {
                    duration: 650,
                    easing: "cubic-bezier(0.65, 0, 0.35, 1)",
                    pseudoElement: "::view-transition-new(root)",
                },
            );
        })
        .catch(() => {
            /* transition was skipped; theme is already applied */
        });
};

/**
 * Call ONCE at app startup (main.tsx), before render.
 * - applies saved theme (or system theme) immediately
 * - keeps following the OS when mode === "system", even while Settings is closed
 */
export const initTheme = () => {
    applyTheme(getStoredTheme(), false);

    const mq = systemQuery();
    const onSystemChange = () => {
        if (getStoredTheme() === "system") {
            applyTheme("system", true);
            notify();
        }
    };
    mq.addEventListener("change", onSystemChange);

    // Sync across browser tabs
    const onStorage = (e: StorageEvent) => {
        if (e.key === STORAGE_KEY) {
            applyTheme(getStoredTheme(), true);
            notify();
        }
    };
    window.addEventListener("storage", onStorage);

    return () => {
        mq.removeEventListener("change", onSystemChange);
        window.removeEventListener("storage", onStorage);
    };
};

/** What the page is really showing right now (single source of truth). */
const readResolved = (): "light" | "dark" =>
    document.documentElement.classList.contains("dark") ? "dark" : "light";

/** React hook: current mode, what the page really shows, and a setter. */
export const useTheme = () => {
    const [mode, setMode] = useState<ThemeMode>(getStoredTheme);
    const [resolved, setResolved] = useState<"light" | "dark">(() => {
        // Self-heal: make sure <html> matches the saved choice before reading it,
        // so Settings and the rest of the page can never disagree.
        applyTheme(getStoredTheme(), false);
        return readResolved();
    });

    useEffect(() => {
        const sync = () => {
            setMode(getStoredTheme());
            setResolved(readResolved());
        };
        window.addEventListener(CHANGE_EVENT, sync);
        return () => window.removeEventListener(CHANGE_EVENT, sync);
    }, []);

    return { mode, resolved, setTheme };
};

// Safety net: apply the saved theme as soon as this module is imported,
// even if initTheme() was forgotten in main.tsx.
if (typeof window !== "undefined") {
    applyTheme(getStoredTheme(), false);
}