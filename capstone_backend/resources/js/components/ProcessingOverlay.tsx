import React from "react";
import { createPortal } from "react-dom";

const BARS = Array.from({ length: 12 });

/** Fullscreen overlay with a circular bar spinner. Blocks all clicks while open. */
export default function ProcessingOverlay({
    open,
    text = "Processing...",
}: {
    open: boolean;
    text?: string;
}) {
    if (!open) return null;

    return createPortal(
        <div className="processing-overlay">
            <div className="processing-box">
                <div className="bar-spinner">
                    {BARS.map((_, i) => (
                        <span
                            key={i}
                            style={{
                                transform: `rotate(${i * 30}deg) translateY(-16px)`,
                                animationDelay: `${(i - 12) * 0.1}s`,
                            }}
                        />
                    ))}
                </div>
                <div className="processing-text">{text}</div>
            </div>
            <style>{`
                .processing-overlay {
                    position: fixed; inset: 0; z-index: 3000;
                    background: rgba(15, 23, 42, 0.25);
                    display: flex; align-items: center; justify-content: center;
                    cursor: wait;
                }
                .processing-box {
                    background: #fff; border-radius: 12px;
                    padding: 22px 30px; min-width: 150px;
                    display: flex; flex-direction: column; align-items: center; gap: 12px;
                    box-shadow: 0 10px 30px rgba(15, 23, 42, 0.18);
                }
                .bar-spinner { position: relative; width: 44px; height: 44px; }
                .bar-spinner span {
                    position: absolute; left: 50%; top: 50%;
                    width: 3px; height: 10px; margin: -5px 0 0 -1.5px;
                    border-radius: 2px; background: #10b981; opacity: 0.15;
                    animation: barFade 1.2s linear infinite;
                }
                @keyframes barFade { 0% { opacity: 1; } 100% { opacity: 0.15; } }
                .processing-text { font-size: 12px; font-weight: 600; color: #475569; }
            `}</style>
        </div>,
        document.body,
    );
}

/**
 * run(fn): shows the overlay, and IGNORES any new call while one is still running.
 */
export function useProcessing() {
    const [processing, setProcessing] = React.useState(false);
    const lock = React.useRef(false);

    const run = React.useCallback(
        async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
            if (lock.current) return undefined; // spam click ignored
            lock.current = true;
            setProcessing(true);
            try {
                return await fn();
            } finally {
                lock.current = false;
                setProcessing(false);
            }
        },
        [],
    );

    return { processing, run };
}