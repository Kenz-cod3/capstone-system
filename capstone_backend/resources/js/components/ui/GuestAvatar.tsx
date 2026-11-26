import React from "react";
import { User } from "lucide-react";

export interface GuestAvatarProps {
    src?: string;
    size?: number;
}

export const GuestAvatar: React.FC<GuestAvatarProps> = ({ src, size = 44 }) => {
    const [status, setStatus] = React.useState<"loading" | "loaded" | "error">(
        src ? "loading" : "error",
    );
    const imgRef = React.useRef<HTMLImageElement>(null);

    React.useEffect(() => {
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

    if (!src || status === "error") {
        return (
            <div
                className="flex shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-500"
                style={{ width: size, height: size }}
            >
                <User style={{ width: size * 0.4, height: size * 0.4 }} />
            </div>
        );
    }

    return (
        <div
            className="relative shrink-0"
            style={{ width: size, height: size }}
        >
            {status === "loading" && (
                <div className="avatar-skeleton" style={{ width: size, height: size }} />
            )}
            <img
                ref={imgRef}
                src={src}
                alt=""
                onLoad={() => setStatus("loaded")}
                onError={() => setStatus("error")}
                className="rounded-full object-cover"
                style={{
                    width: size,
                    height: size,
                    display: status === "loaded" ? "block" : "none",
                }}
            />
        </div>
    );
};