import { useEffect, useState } from "react";
import logoL from "../../images/logo.png";
import logoD from "../../images/logoD.png";

const LOGO_SIZE = 180;
const RING_GAP = 16;
const RING_STROKE = 7;
const RING_SPACING = 9;

// Colors (light / dark)
const GREEN_LIGHT = "#166534";
const GREEN_DARK = "#34D399";
const GOLD_LIGHT = "#996515";
const GOLD_DARK = "#D4A24C";

export default function PageLoader() {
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

    // Three-ring geometry
    const innerRadius = LOGO_SIZE / 2 + RING_GAP + RING_STROKE / 2;
    const middleRadius = innerRadius + RING_STROKE + RING_SPACING;
    const outerRadius = middleRadius + RING_STROKE + RING_SPACING;

    const size = Math.ceil(outerRadius * 2 + RING_STROKE);
    const center = size / 2;

    const outerCirc = 2 * Math.PI * outerRadius;
    const middleCirc = 2 * Math.PI * middleRadius;
    const innerCirc = 2 * Math.PI * innerRadius;

    return (
        <div className="flex items-center justify-center min-h-[70vh] w-full bg-transparent">
            {/* LOGO + THREE SPINNER RINGS */}
            <div
                className="relative flex items-center justify-center"
                style={{ width: size, height: size }}
            >
                {/* OUTER RING — green, clockwise */}
                <svg
                    width={size}
                    height={size}
                    viewBox={`0 0 ${size} ${size}`}
                    className="absolute inset-0"
                    style={{ animation: "loaderSpin 1.5s linear infinite" }}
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

                {/* MIDDLE RING — gold, counter-clockwise */}
                <svg
                    width={size}
                    height={size}
                    viewBox={`0 0 ${size} ${size}`}
                    className="absolute inset-0"
                    style={{
                        animation: "loaderSpinReverse 1.1s linear infinite",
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

                {/* INNER RING — green, clockwise */}
                <svg
                    width={size}
                    height={size}
                    viewBox={`0 0 ${size} ${size}`}
                    className="absolute inset-0"
                    style={{ animation: "loaderSpin 0.8s linear infinite" }}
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

                {/* STEADY LOGO */}
                <img
                    src={isDark ? logoD : logoL}
                    alt="Logo"
                    className="object-contain select-none"
                    style={{ width: LOGO_SIZE, height: LOGO_SIZE }}
                    draggable={false}
                />
            </div>

            <style>
                {`
                    @keyframes loaderSpin {
                        from { transform: rotate(0deg); }
                        to   { transform: rotate(360deg); }
                    }

                    @keyframes loaderSpinReverse {
                        from { transform: rotate(0deg); }
                        to   { transform: rotate(-360deg); }
                    }
                `}
            </style>
        </div>
    );
}