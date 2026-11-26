import { useEffect, useState } from "react";
import logoL from "../../images/logo.png";
import logoD from "../../images/logoD.png";

const LOGO_SIZE = 200;
const RING_GAP = 16;
const RING_STROKE = 7;
const RING_SPACING = 9;

// Colors (light / dark)
const GREEN_LIGHT = "#166534";
const GREEN_DARK = "#34D399";
const GOLD_LIGHT = "#996515";
const GOLD_DARK = "#D4A24C";

export default function SplashScreen() {
    // Track dark mode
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

    const ringGreen = isDark ? GREEN_DARK : GREEN_LIGHT;
    const ringGold = isDark ? GOLD_DARK : GOLD_LIGHT;
    const trackColor = isDark ? "#FFFFFF" : "#000000";

    // Three ring geometry
    const innerRadius = LOGO_SIZE / 2 + RING_GAP + RING_STROKE / 2;

    const middleRadius = innerRadius + RING_STROKE + RING_SPACING;

    const outerRadius = middleRadius + RING_STROKE + RING_SPACING;

    const size = Math.ceil(outerRadius * 2 + RING_STROKE);
    const center = size / 2;

    const outerCirc = 2 * Math.PI * outerRadius;
    const middleCirc = 2 * Math.PI * middleRadius;
    const innerCirc = 2 * Math.PI * innerRadius;

    return (
        <div className="fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[color:var(--panel)] transition-colors duration-300">
            {/* LOGO + THREE SPINNER RINGS */}
            <div
                className="relative flex items-center justify-center"
                style={{
                    width: size,
                    height: size,
                }}
            >
                {/* OUTER RING — Green, clockwise */}
                <svg
                    width={size}
                    height={size}
                    viewBox={`0 0 ${size} ${size}`}
                    className="absolute inset-0"
                    style={{
                        animation: "splashSpin 1.5s linear infinite",
                    }}
                >
                    <circle
                        cx={center}
                        cy={center}
                        r={outerRadius}
                        fill="none"
                        stroke={trackColor}
                        strokeWidth={RING_STROKE}
                        opacity={0.12}
                    />

                    <circle
                        cx={center}
                        cy={center}
                        r={outerRadius}
                        fill="none"
                        stroke={ringGreen}
                        strokeWidth={RING_STROKE}
                        strokeLinecap="round"
                        strokeDasharray={`${outerCirc * 0.3} ${outerCirc}`}
                    />
                </svg>

                {/* MIDDLE RING — Gold, counter-clockwise */}
                <svg
                    width={size}
                    height={size}
                    viewBox={`0 0 ${size} ${size}`}
                    className="absolute inset-0"
                    style={{
                        animation: "splashSpinReverse 1.1s linear infinite",
                    }}
                >
                    <circle
                        cx={center}
                        cy={center}
                        r={middleRadius}
                        fill="none"
                        stroke={trackColor}
                        strokeWidth={RING_STROKE}
                        opacity={0.12}
                    />

                    <circle
                        cx={center}
                        cy={center}
                        r={middleRadius}
                        fill="none"
                        stroke={ringGold}
                        strokeWidth={RING_STROKE}
                        strokeLinecap="round"
                        strokeDasharray={`${middleCirc * 0.35} ${middleCirc}`}
                    />
                </svg>

                {/* INNER RING — Green, clockwise */}
                <svg
                    width={size}
                    height={size}
                    viewBox={`0 0 ${size} ${size}`}
                    className="absolute inset-0"
                    style={{
                        animation: "splashSpin 0.8s linear infinite",
                    }}
                >
                    <circle
                        cx={center}
                        cy={center}
                        r={innerRadius}
                        fill="none"
                        stroke={trackColor}
                        strokeWidth={RING_STROKE}
                        opacity={0.12}
                    />

                    <circle
                        cx={center}
                        cy={center}
                        r={innerRadius}
                        fill="none"
                        stroke={ringGreen}
                        strokeWidth={RING_STROKE}
                        strokeLinecap="round"
                        strokeDasharray={`${innerCirc * 0.4} ${innerCirc}`}
                    />
                </svg>

                {/* CENTER LOGO — Stationary */}
                <img
                    src={isDark ? logoD : logoL}
                    alt="Logo"
                    className="object-contain select-none transition-opacity duration-300"
                    style={{
                        width: LOGO_SIZE,
                        height: LOGO_SIZE,
                    }}
                    draggable={false}
                />
            </div>

            {/* FOOTER */}
            <div className="absolute bottom-10 flex flex-col items-center">
                <p className="text-sm font-medium text-[color:var(--ink-4)]">
                    From
                </p>

                <p
                    className="text-xl tracking-wide text-[color:var(--brand-text)]"
                    style={{
                        fontFamily: "'Playfair Display', serif",
                    }}
                >
                    Lyn Enia Travelers Inn
                </p>
            </div>

            {/* ANIMATIONS */}
            <style>
                {`
                    @keyframes splashSpin {
                        from {
                            transform: rotate(0deg);
                        }
                        to {
                            transform: rotate(360deg);
                        }
                    }

                    @keyframes splashSpinReverse {
                        from {
                            transform: rotate(0deg);
                        }
                        to {
                            transform: rotate(-360deg);
                        }
                    }
                `}
            </style>
        </div>
    );
}
