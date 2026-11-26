import { createContext, useCallback, useContext, useRef, useState } from "react";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { Loader2 } from "lucide-react";

export interface ConfirmOptions {
    title: React.ReactNode;
    content?: React.ReactNode;
    okText?: string;
    cancelText?: string;
    danger?: boolean;
    width?: number;
    withReason?: { label: string; placeholder?: string; optional?: boolean };
    onOk: (reason?: string) => void | Promise<void>;
}

interface WarningOptions {
    title: React.ReactNode;
    content?: React.ReactNode;
    okText?: string;
}

interface ConfirmContextValue {
    confirm: (opts: ConfirmOptions) => void;
    warning: (opts: WarningOptions) => void;
}

const ConfirmContext = createContext<ConfirmContextValue | null>(null);

export function useConfirm(): ConfirmContextValue {
    const ctx = useContext(ConfirmContext);
    if (!ctx) throw new Error("useConfirm must be used inside <ConfirmDialogProvider>");
    return ctx;
}

export function ConfirmDialogProvider({ children }: { children: React.ReactNode }) {
    const [open, setOpen] = useState(false);
    const [opts, setOpts] = useState<ConfirmOptions | null>(null);
    const [reason, setReason] = useState("");
    const [busy, setBusy] = useState(false);
    const [warningOpen, setWarningOpen] = useState(false);
    const [warningOpts, setWarningOpts] = useState<WarningOptions | null>(null);

    // refs to avoid stale closures
    const reasonRef = useRef("");
    reasonRef.current = reason;

    const confirm = useCallback((o: ConfirmOptions) => {
        setOpts(o);
        setReason("");
        setOpen(true);
    }, []);

    const warning = useCallback((w: WarningOptions) => {
        setWarningOpts(w);
        setWarningOpen(true);
    }, []);

    const handleOk = async () => {
        if (!opts) return;
        setBusy(true);
        try {
            await opts.onOk(opts.withReason ? reasonRef.current : undefined);
        } finally {
            setBusy(false);
            setOpen(false);
            setOpts(null);
        }
    };

    return (
        <ConfirmContext.Provider value={{ confirm, warning }}>
            {children}

            <AlertDialog open={open} onOpenChange={(v) => !busy && setOpen(v)}>
                <AlertDialogContent style={{ maxWidth: opts?.width ?? 420 }}>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{opts?.title}</AlertDialogTitle>
                        {opts?.content && (
                            <AlertDialogDescription asChild>
                                <div className="text-[11px] text-slate-600">
                                    {opts.content}
                                </div>
                            </AlertDialogDescription>
                        )}
                    </AlertDialogHeader>

                    {opts?.withReason && (
                        <div className="mt-2">
                            <label className="text-[11px] font-medium text-slate-600">
                                {opts.withReason.label}
                                {!opts.withReason.optional && (
                                    <span className="text-red-500"> *</span>
                                )}
                            </label>
                            <Textarea
                                rows={3}
                                value={reason}
                                placeholder={opts.withReason.placeholder}
                                onChange={(e) => setReason(e.target.value)}
                                className="mt-1.5 text-[11px]"
                            />
                        </div>
                    )}

                    <AlertDialogFooter>
                        <AlertDialogCancel
                            disabled={busy}
                            className="text-[11px] h-8"
                        >
                            {opts?.cancelText ?? "Cancel"}
                        </AlertDialogCancel>
                        <AlertDialogAction
                            disabled={busy}
                            onClick={(e) => {
                                e.preventDefault();
                                handleOk();
                            }}
                            className={
                                opts?.danger
                                    ? "bg-red-600 hover:bg-red-700 text-[11px] h-8"
                                    : "bg-emerald-600 hover:bg-emerald-700 text-[11px] h-8"
                            }
                        >
                            {busy && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                            {opts?.okText ?? "Proceed"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={warningOpen} onOpenChange={setWarningOpen}>
                <AlertDialogContent style={{ maxWidth: 420 }}>
                    <AlertDialogHeader>
                        <AlertDialogTitle>{warningOpts?.title}</AlertDialogTitle>
                        {warningOpts?.content && (
                            <AlertDialogDescription asChild>
                                <div className="text-[11px] text-slate-600">
                                    {warningOpts.content}
                                </div>
                            </AlertDialogDescription>
                        )}
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogAction
                            onClick={() => setWarningOpen(false)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-[11px] h-8"
                        >
                            {warningOpts?.okText ?? "OK"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </ConfirmContext.Provider>
    );
}