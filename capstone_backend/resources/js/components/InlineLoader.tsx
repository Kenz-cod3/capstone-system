
import React from "react";
import logoL from "../../images/logo.png";
import logoD from "../../images/logo.png";

interface InlineLoaderProps {
    /** Text sa ilalim ng spinner. Lagyan ng "" kung ayaw mo ng text. */
    label?: string;
    /** Laki ng buong spinner (kasama logo) sa px. */
    size?: number;
    /** Kapag true, tatakpan nito ang buong parent (kailangan na relative ang parent). */
    overlay?: boolean;
    /** Ipakita ang logo sa gitna. */
    showLogo?: boolean;
    /** Dagdag na classes. */
    className?: string;
}

export default function InlineLoader({
    label = "Loading...",
    size = 72,
    overlay = false,
    showLogo = true,
    className = "",
}: InlineLoaderProps) {
    const stroke = Math.max(2, Math.round(size / 28));
    const center = size / 2;

    // Three ring sizes
    const outerRadius = (size - stroke) / 2;
    const middleRadius = outerRadius - stroke * 2.5;
    const innerRadius = outerRadius - stroke * 5;

    const outerCirc = 2 * Math.PI * outerRadius;
    const middleCirc = 2 * Math.PI * middleRadius;
    const innerCirc = 2 * Math.PI * innerRadius;

    const logoGap = Math.max(2, Math.round(size * 0.05));

    const logoSize = Math.max(
        0,
        size - 2 * (stroke * 6 + logoGap),
    );

    const wrapper = overlay
        ? "absolute inset-0 z-10 bg-white/70 backdrop-blur-[1px] dark:bg-black/50"
        : "";

    return (
        <div
            role="status"
            aria-live="polite"
            className={`flex flex-col items-center justify-center gap-2 ${wrapper} ${className}`}
        >
            <div
                className="relative flex items-center justify-center"
                style={{ width: size, height: size }}
            >
                {/* OUTER RING — Emerald, clockwise */}
                <svg
                    width={size}
                    height={size}
                    viewBox={`0 0 ${size} ${size}`}
                    className="absolute inset-0"
                    style={{
                        animation: "inlineSpin 1.5s linear infinite",
                    }}
                >
                    <circle
                        cx={center}
                        cy={center}
                        r={outerRadius}
                        fill="none"
                        strokeWidth={stroke}
                        className="stroke-slate-300/60 dark:stroke-white/10"
                    />
                    <circle
                        cx={center}
                        cy={center}
                        r={outerRadius}
                        fill="none"
                        strokeWidth={stroke}
                        strokeLinecap="round"
                        strokeDasharray={`${outerCirc * 0.3} ${outerCirc}`}
                        className="stroke-emerald-600 dark:stroke-emerald-400"
                    />
                </svg>

                {/* MIDDLE RING — Gold, counter-clockwise */}
                <svg
                    width={size}
                    height={size}
                    viewBox={`0 0 ${size} ${size}`}
                    className="absolute inset-0"
                    style={{
                        animation: "inlineSpinReverse 1.1s linear infinite",
                    }}
                >
                    <circle
                        cx={center}
                        cy={center}
                        r={middleRadius}
                        fill="none"
                        strokeWidth={stroke}
                        className="stroke-slate-300/50 dark:stroke-white/10"
                    />
                    <circle
                        cx={center}
                        cy={center}
                        r={middleRadius}
                        fill="none"
                        strokeWidth={stroke}
                        strokeLinecap="round"
                        strokeDasharray={`${middleCirc * 0.35} ${middleCirc}`}
                        className="stroke-[#996515] dark:stroke-[#D4A24C]"
                    />
                </svg>

                {/* INNER RING — Light emerald, clockwise */}
                <svg
                    width={size}
                    height={size}
                    viewBox={`0 0 ${size} ${size}`}
                    className="absolute inset-0"
                    style={{
                        animation: "inlineSpin 0.8s linear infinite",
                    }}
                >
                    <circle
                        cx={center}
                        cy={center}
                        r={innerRadius}
                        fill="none"
                        strokeWidth={stroke}
                        className="stroke-slate-300/40 dark:stroke-white/10"
                    />
                    <circle
                        cx={center}
                        cy={center}
                        r={innerRadius}
                        fill="none"
                        strokeWidth={stroke}
                        strokeLinecap="round"
                        strokeDasharray={`${innerCirc * 0.4} ${innerCirc}`}
                        className="stroke-emerald-400 dark:stroke-emerald-300"
                    />
                </svg>

                {/* CENTER LOGO — Steady */}
                {showLogo && logoSize > 0 && (
                    <>
                        <img
                            src={logoL}
                            alt="Logo"
                            draggable={false}
                            className="select-none object-contain dark:hidden"
                            style={{
                                width: logoSize,
                                height: logoSize,
                            }}
                        />
                        <img
                            src={logoD}
                            alt="Logo"
                            draggable={false}
                            className="hidden select-none object-contain dark:block"
                            style={{
                                width: logoSize,
                                height: logoSize,
                            }}
                        />
                    </>
                )}
            </div>

            {label && (
                <span className="text-xs text-slate-400 dark:text-slate-500">
                    {label}
                </span>
            )}

            <style>
                {`
                    @keyframes inlineSpin {
                        from {
                            transform: rotate(0deg);
                        }
                        to {
                            transform: rotate(360deg);
                        }
                    }

                    @keyframes inlineSpinReverse {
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
