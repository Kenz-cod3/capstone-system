import { Toaster as Sonner, type ToasterProps } from "sonner";
import {
    CircleCheckIcon,
    InfoIcon,
    TriangleAlertIcon,
    OctagonXIcon,
    Loader2Icon,
} from "lucide-react";

const iconWrap =
    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full";

const Toaster = ({ ...props }: ToasterProps) => {
    return (
        <Sonner
            theme="light"
            position="top-center"
            className="toaster group"
            expand={false}
            visibleToasts={3}
            gap={10}
            offset={16}
            mobileOffset={12}
            icons={{
                success: (
                    <span className={`${iconWrap} bg-emerald-500 text-white`}>
                        <CircleCheckIcon className="size-4" strokeWidth={2.5} />
                    </span>
                ),
                info: (
                    <span className={`${iconWrap} bg-sky-500 text-white`}>
                        <InfoIcon className="size-4" strokeWidth={2.5} />
                    </span>
                ),
                warning: (
                    <span className={`${iconWrap} bg-amber-500 text-white`}>
                        <TriangleAlertIcon
                            className="size-4"
                            strokeWidth={2.5}
                        />
                    </span>
                ),
                error: (
                    <span className={`${iconWrap} bg-rose-500 text-white`}>
                        <OctagonXIcon className="size-4" strokeWidth={2.5} />
                    </span>
                ),
                loading: (
                    <span className={`${iconWrap} bg-slate-200 text-slate-600`}>
                        <Loader2Icon
                            className="size-4 animate-spin"
                            strokeWidth={2.5}
                        />
                    </span>
                ),
            }}
            style={
                {
                    "--normal-bg": "var(--popover)",
                    "--normal-text": "var(--popover-foreground)",
                    "--normal-border": "var(--border)",
                    "--border-radius": "12px",
                    // Fixed max width; Sonner makes it full-width on mobile.
                    "--width": "360px",
                } as React.CSSProperties
            }
            toastOptions={{
                classNames: {
                    toast: "cn-toast !items-start !gap-3 !rounded-xl !border !border-gray-200 !bg-white !px-4 !py-3.5 !text-sm !text-gray-800 !shadow-xl",
                    title: "!text-sm !font-semibold !leading-snug",
                    description: "!text-[13px] !leading-snug !text-gray-500",
                    icon: "!m-0 !h-6 !w-6",
                    closeButton:
                        "!bg-gray-100 !border-none !text-gray-500 hover:!bg-gray-200 !left-auto !right-2 !top-1/2 !-translate-y-1/2 !translate-x-0",
                },
            }}
            {...props}
        />
    );
};

export { Toaster };
