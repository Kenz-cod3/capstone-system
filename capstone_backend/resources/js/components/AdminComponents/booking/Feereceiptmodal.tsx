import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Modal, message } from "antd";
import {
    CheckCircleFilled,
    PrinterOutlined,
    SearchOutlined,
    ReloadOutlined,
    UserOutlined,
    EyeInvisibleOutlined,
} from "@ant-design/icons";
import { QRCodeSVG } from "qrcode.react";
import type {
    FeePaymentPayload,
    FeePaymentRequest,
    FeeType,
    PaymentMethod,
} from "./FeePaymentModal";
import {
    printFeeReceipt,
    searchPrinter,
    refreshPrinter,
    isSerialSupported,
    isPrinterConnected,
    getQrLink,
} from "@/pages/admin/operations/thermalPrinter";

const HOTEL_NAME = "Travelers Inn";
const ANONYMOUS_LABEL = "Anonymous";
const QR_LINK = getQrLink();

const MINT_GREEN = "#10b981";
const MINT_GREEN_STRONG = "#059669";
const MINT_GREEN_HOVER = "#047857";
const MINT_GREEN_BG = "#ecfdf5";
const MINT_GREEN_LIGHT = "#d1fae5";
const SLATE_BORDER = "#e8edf2";
const SLATE_INPUT_BORDER = "#e2e8f0";
const SLATE_MUTED = "#64748b";
const SLATE_DARK = "#0f172a";

const FONT_STACK =
    'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

const ITEM_LABEL: Record<FeeType, string> = {
    early_checkin: "Early Check-in Fee",
    late_checkout: "Late Check-out Fee",
    extension: "Stay Extension Fee",
    addon: "Add-on Charge",
    room: "Room Charge",
};

const METHOD_LABEL: Record<PaymentMethod, string> = {
    cash: "Cash",
    qrph: "QRPH",
};

const STAY_LABEL: Record<"overnight" | "short_stay", string> = {
    overnight: "Overnight",
    short_stay: "Short Stay",
};

type PrinterStatus = "checking" | "connected" | "disconnected" | "unsupported";

export interface FeeReceiptData {
    feeType: FeeType;
    amount: number;
    paymentMethod: PaymentMethod;
    /** QRPH reference number */
    reference?: string;
    /** Cash only */
    amountTendered?: number;
    guestName?: string;
    roomNumber?: string;
    /** e.g. "2 hours" for extensions */
    note?: string;
    /** From the server (booking-payments.receipt_number), if it returns one */
    receiptNumber?: string | null;
    /** ISO timestamp of when the payment was recorded */
    paidAt: string;

    // ---- extra details for a real-world receipt ----
    /** e.g. "Deluxe Room" */
    roomType?: string;
    stayType?: "overnight" | "short_stay";
    bookingReference?: string;
    checkInDate?: string;
    checkOutDate?: string;
    /** Staff/admin who received the payment */
    cashierName?: string;
}

/**
 * Builds receipt data from what the cashier just confirmed.
 * `apiResponse` is the `res.data` returned by POST /booking-payments (optional).
 * It's read for `receipt_number`, either at the top level or under `data`.
 */
export function buildFeeReceipt(
    request: FeePaymentRequest,
    payload: FeePaymentPayload,
    apiResponse?: any,
    cashierName?: string,
): FeeReceiptData {
    const payment = apiResponse?.data ?? apiResponse ?? {};

    return {
        feeType: request.feeType,
        amount: request.amount,
        paymentMethod: payload.payment_method,
        reference: payload.reference,
        amountTendered: payload.amount_tendered,
        guestName: request.guestName,
        roomNumber: request.roomNumber,
        note: request.note,
        receiptNumber: payment?.receipt_number ?? null,
        paidAt: new Date().toISOString(),

        roomType: request.roomType,
        stayType: request.stayType,
        bookingReference: request.bookingReference,
        checkInDate: request.checkInDate,
        checkOutDate: request.checkOutDate,
        cashierName: cashierName || undefined,
    };
}

const peso = (n: number) =>
    `₱${n.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

const formatDateTime = (iso: string) =>
    new Date(iso).toLocaleString("en-PH", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
    });

const formatDate = (d?: string) =>
    d
        ? new Date(d).toLocaleDateString("en-PH", {
              year: "numeric",
              month: "short",
              day: "numeric",
          })
        : "-";

/* ---------- Receipt paper ---------- */

const paperStyle: CSSProperties = {
    width: 300,
    maxWidth: "100%",
    margin: "0 auto",
    padding: "22px 20px",
    background: "#fff",
    border: `1px solid ${SLATE_BORDER}`,
    borderRadius: 10,
    fontFamily: FONT_STACK,
    color: SLATE_DARK,
    boxSizing: "border-box",
};

const dividerStyle: CSSProperties = {
    borderTop: "1px dashed #cbd5e1",
    margin: "14px 0",
};

function Row({
    label,
    value,
    strong,
}: {
    label: string;
    value: ReactNode;
    strong?: boolean;
}) {
    return (
        <div
            style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                gap: 12,
                padding: "3px 0",
                fontSize: 12,
            }}
        >
            <span style={{ color: SLATE_MUTED }}>{label}</span>
            <span
                style={{
                    fontWeight: strong ? 700 : 500,
                    textAlign: "right",
                    wordBreak: "break-word",
                }}
            >
                {value}
            </span>
        </div>
    );
}

function ReceiptPaper({ receipt }: { receipt: FeeReceiptData }) {
    const change =
        receipt.paymentMethod === "cash"
            ? Math.max(
                  0,
                  (receipt.amountTendered ?? receipt.amount) - receipt.amount,
              )
            : 0;

    const roomValue = receipt.roomType
        ? `${receipt.roomNumber ?? "-"} · ${receipt.roomType}`
        : (receipt.roomNumber ?? "-");

    return (
        <div className="fee-receipt-paper" style={paperStyle}>
            <div style={{ textAlign: "center" }}>
                <div style={{ fontSize: 17, fontWeight: 700 }}>
                    {HOTEL_NAME}
                </div>
                <div style={{ fontSize: 11, color: SLATE_MUTED, marginTop: 2 }}>
                    Payment Receipt
                </div>
            </div>

            <div style={dividerStyle} />

            {receipt.receiptNumber && (
                <Row label="Receipt no." value={receipt.receiptNumber} strong />
            )}
            {receipt.bookingReference && (
                <Row label="Booking ref." value={receipt.bookingReference} />
            )}
            <Row label="Date" value={formatDateTime(receipt.paidAt)} />

            <div style={dividerStyle} />

            <Row label="Guest" value={receipt.guestName || ANONYMOUS_LABEL} />
            <Row label="Room" value={roomValue} />
            {receipt.stayType && (
                <Row label="Stay type" value={STAY_LABEL[receipt.stayType]} />
            )}
            {receipt.checkInDate && (
                <Row label="Check-in" value={formatDate(receipt.checkInDate)} />
            )}
            {receipt.checkOutDate && (
                <Row
                    label="Check-out"
                    value={formatDate(receipt.checkOutDate)}
                />
            )}

            <div style={dividerStyle} />

            <div
                style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: 12,
                }}
            >
                <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>
                        {ITEM_LABEL[receipt.feeType]}
                    </div>
                    {receipt.note && (
                        <div
                            style={{
                                fontSize: 11,
                                color: SLATE_MUTED,
                                marginTop: 2,
                            }}
                        >
                            {receipt.note}
                        </div>
                    )}
                </div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>
                    {peso(receipt.amount)}
                </div>
            </div>

            <div style={dividerStyle} />

            <div
                style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "baseline",
                }}
            >
                <span style={{ fontSize: 13, fontWeight: 700 }}>
                    Total paid
                </span>
                <span style={{ fontSize: 20, fontWeight: 700 }}>
                    {peso(receipt.amount)}
                </span>
            </div>

            <div style={{ marginTop: 10 }}>
                <Row
                    label="Payment method"
                    value={METHOD_LABEL[receipt.paymentMethod]}
                />
                {receipt.paymentMethod === "cash" ? (
                    <>
                        <Row
                            label="Amount received"
                            value={peso(
                                receipt.amountTendered ?? receipt.amount,
                            )}
                        />
                        <Row label="Change" value={peso(change)} />
                    </>
                ) : (
                    receipt.reference && (
                        <Row label="Reference no." value={receipt.reference} />
                    )
                )}
            </div>

            <div style={dividerStyle} />

            {receipt.cashierName && (
                <Row label="Received by" value={receipt.cashierName} />
            )}

            <div
                style={{
                    textAlign: "center",
                    fontSize: 11,
                    color: SLATE_MUTED,
                    lineHeight: 1.5,
                    marginTop: 10,
                }}
            >
                Thank you for staying with us!
            </div>

            {QR_LINK && (
                <>
                    <div style={dividerStyle} />
                    <div
                        style={{
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: 6,
                        }}
                    >
                        <QRCodeSVG value={QR_LINK} size={90} level="M" />
                        <div style={{ fontSize: 10, color: SLATE_MUTED }}>
                            Scan to visit us
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}

/* ---------- Modal ---------- */

interface Props {
    receipt: FeeReceiptData | null;
    onClose: () => void;
}

export default function FeeReceiptModal({ receipt, onClose }: Props) {
    const [printing, setPrinting] = useState(false);
    const [anonymous, setAnonymous] = useState(true);
    const [printerStatus, setPrinterStatus] =
        useState<PrinterStatus>("checking");

    const checkPrinter = async () => {
        if (!isSerialSupported()) {
            setPrinterStatus("unsupported");
            return;
        }
        setPrinterStatus("checking");
        const ok = isPrinterConnected() || (await refreshPrinter());
        setPrinterStatus(ok ? "connected" : "disconnected");
    };

    useEffect(() => {
        if (receipt) {
            setAnonymous(true); // default: anonymous for every new receipt
            checkPrinter();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [receipt]);

    if (!receipt) return null;

    const realName = receipt.guestName?.trim() || "";
    const hasName = realName.length > 0;
    const useAnonymous = anonymous || !hasName;

    // What actually gets shown and printed
    const displayReceipt: FeeReceiptData = {
        ...receipt,
        guestName: useAnonymous ? ANONYMOUS_LABEL : realName,
    };

    const handleSearchPrinter = async () => {
        try {
            setPrinterStatus("checking");
            await searchPrinter();
            setPrinterStatus("connected");
            message.success("Printer connected");
        } catch (err: any) {
            setPrinterStatus("disconnected");
            if (err?.name === "NotFoundError") return; // picker closed
            message.error(err?.message || "Could not connect to printer");
        }
    };

    const handleRefresh = async () => {
        await checkPrinter();
        message.info("Refreshed");
    };

    // Thermal printer (ESC/POS over Web Serial)
    const handleThermalPrint = async () => {
        try {
            setPrinting(true);
            await printFeeReceipt(displayReceipt);
            setPrinterStatus("connected");
            message.success("Receipt sent to printer");
        } catch (err: any) {
            if (err?.name === "NotFoundError") return;
            console.error("Fee receipt printing error:", err);
            setPrinterStatus("disconnected");
            message.error(
                err?.message || "Could not print. Is the printer on?",
            );
        } finally {
            setPrinting(false);
        }
    };

    const dotColor =
        printerStatus === "connected"
            ? "#22c55e"
            : printerStatus === "checking"
              ? "#fbbf24"
              : "#ef4444";

    const statusText: Record<PrinterStatus, string> = {
        connected: "Printer connected",
        checking: "Checking printer...",
        disconnected: "Printer not connected",
        unsupported: "Use Chrome or Edge for thermal printing",
    };

    return (
        <Modal
            title={null}
            open
            centered
            width={820}
            footer={null}
            onCancel={onClose}
            className="fee-receipt-modal"
        >
            <style>
                {`
                    .fee-receipt-modal .ant-modal-content {
                        border-radius: 16px !important;
                        padding: 24px !important;
                    }
                    .fee-receipt-modal .ant-modal-close {
                        top: 20px;
                        right: 20px;
                    }

                    /* ---------- Landscape layout ---------- */
                    .fee-receipt-layout {
                        display: grid;
                        grid-template-columns: 340px 1fr;
                        gap: 24px;
                        align-items: stretch;
                    }

                    /* Left: receipt */
                    .fee-receipt-panel {
                        padding: 16px 10px;
                        border-radius: 12px;
                        background: ${MINT_GREEN_BG};
                        border: 1px solid ${MINT_GREEN_LIGHT};
                        max-height: 70vh;
                        overflow-y: auto;
                    }

                    /* Right: info + controls */
                    .fee-receipt-side {
                        display: flex;
                        flex-direction: column;
                        gap: 16px;
                        min-width: 0;
                        padding-right: 28px;
                    }

                    .fee-receipt-head {
                        display: flex;
                        align-items: center;
                        gap: 14px;
                    }
                    .fee-receipt-head-icon {
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        flex-shrink: 0;
                        width: 48px;
                        height: 48px;
                        border-radius: 50%;
                        background: ${MINT_GREEN_LIGHT};
                        color: ${MINT_GREEN_STRONG};
                        font-size: 24px;
                    }
                    .fee-receipt-head-title {
                        font-size: 20px;
                        font-weight: 700;
                        color: ${SLATE_DARK};
                        line-height: 1.3;
                    }
                    .fee-receipt-head-sub {
                        margin-top: 2px;
                        font-size: 13px;
                        color: ${SLATE_MUTED};
                        line-height: 1.4;
                    }

                    /* Summary card */
                    .fee-receipt-summary {
                        padding: 14px 16px;
                        border-radius: 12px;
                        background: ${MINT_GREEN_BG};
                        border: 1px solid ${MINT_GREEN_LIGHT};
                    }
                    .fee-receipt-summary-label {
                        font-size: 12px;
                        color: ${SLATE_MUTED};
                    }
                    .fee-receipt-summary-amount {
                        margin-top: 2px;
                        font-size: 28px;
                        font-weight: 700;
                        color: ${MINT_GREEN_STRONG};
                        line-height: 1.2;
                    }
                    .fee-receipt-summary-meta {
                        margin-top: 6px;
                        font-size: 12px;
                        color: ${SLATE_MUTED};
                        line-height: 1.5;
                    }
                    .fee-receipt-summary-meta strong {
                        color: ${SLATE_DARK};
                        font-weight: 600;
                    }

                    /* Printer / guest cards */
                    .fee-printer-card {
                        padding: 14px 16px;
                        border: 1px solid ${SLATE_BORDER};
                        border-radius: 12px;
                        background: #fff;
                    }
                    .fee-printer-title {
                        font-size: 12px;
                        font-weight: 600;
                        letter-spacing: 0.04em;
                        text-transform: uppercase;
                        color: ${SLATE_MUTED};
                        margin-bottom: 8px;
                    }
                    .fee-printer-status {
                        display: flex;
                        align-items: center;
                        gap: 8px;
                        font-size: 13px;
                        color: ${SLATE_DARK};
                    }
                    .fee-printer-dot {
                        width: 9px;
                        height: 9px;
                        border-radius: 50%;
                        flex-shrink: 0;
                    }
                    .fee-printer-actions {
                        display: grid;
                        grid-template-columns: 1fr 1fr;
                        gap: 10px;
                        margin-top: 12px;
                    }

                    /* Action buttons */
                    .fee-receipt-actions {
                        display: flex;
                        flex-direction: column;
                        gap: 10px;
                        margin-top: auto;
                    }

                    .fee-receipt-btn {
                        display: inline-flex;
                        align-items: center;
                        justify-content: center;
                        gap: 8px;
                        height: 42px;
                        padding: 0 16px;
                        font-family: inherit;
                        font-size: 14px;
                        font-weight: 600;
                        border-radius: 10px;
                        cursor: pointer;
                        transition: background 0.15s ease, border-color 0.15s ease;
                    }
                    .fee-receipt-btn-lg {
                        height: 48px;
                        font-size: 15px;
                    }
                    .fee-receipt-btn:focus-visible {
                        outline: 2px solid ${MINT_GREEN};
                        outline-offset: 2px;
                    }
                    .fee-receipt-btn:disabled {
                        opacity: 0.5;
                        cursor: not-allowed;
                    }
                    .fee-receipt-btn-close {
                        color: #334155;
                        background: #fff;
                        border: 1px solid ${SLATE_INPUT_BORDER};
                    }
                    .fee-receipt-btn-close:hover:not(:disabled) {
                        border-color: ${MINT_GREEN};
                        color: ${MINT_GREEN_STRONG};
                    }
                    .fee-receipt-btn-active,
                    .fee-receipt-btn-active:hover:not(:disabled) {
                        color: ${MINT_GREEN_STRONG};
                        background: ${MINT_GREEN_BG};
                        border-color: ${MINT_GREEN};
                    }
                    .fee-receipt-btn-print {
                        color: #fff;
                        background: ${MINT_GREEN_STRONG};
                        border: 1px solid ${MINT_GREEN_STRONG};
                    }
                    .fee-receipt-btn-print:hover:not(:disabled) {
                        background: ${MINT_GREEN_HOVER};
                        border-color: ${MINT_GREEN_HOVER};
                    }

                    /* ---------- Small screens: stack ---------- */
                    @media (max-width: 760px) {
                        .fee-receipt-layout {
                            grid-template-columns: 1fr;
                        }
                        .fee-receipt-side {
                            padding-right: 0;
                        }
                        .fee-receipt-panel {
                            max-height: 50vh;
                        }
                    }
                `}
            </style>

            <div className="fee-receipt-layout">
                {/* ---------- Left: receipt ---------- */}
                <div className="fee-receipt-panel">
                    <ReceiptPaper receipt={displayReceipt} />
                </div>

                {/* ---------- Right: info + controls ---------- */}
                <div className="fee-receipt-side">
                    <div className="fee-receipt-head">
                        <div className="fee-receipt-head-icon">
                            <CheckCircleFilled />
                        </div>
                        <div>
                            <div className="fee-receipt-head-title">
                                Payment recorded
                            </div>
                            <div className="fee-receipt-head-sub">
                                Print the receipt for the guest or close this
                                window.
                            </div>
                        </div>
                    </div>

                    <div className="fee-receipt-summary">
                        <div className="fee-receipt-summary-label">
                            {ITEM_LABEL[receipt.feeType]}
                        </div>
                        <div className="fee-receipt-summary-amount">
                            {peso(receipt.amount)}
                        </div>
                        <div className="fee-receipt-summary-meta">
                            <strong>{displayReceipt.guestName}</strong>
                            {" · Room "}
                            {receipt.roomNumber ?? "-"}
                            <br />
                            Paid by{" "}
                            <strong>
                                {METHOD_LABEL[receipt.paymentMethod]}
                            </strong>
                        </div>
                    </div>

                    <div className="fee-printer-card">
                        <div className="fee-printer-title">
                            Guest name on receipt
                        </div>
                        <div
                            className="fee-printer-actions"
                            style={{ marginTop: 0 }}
                        >
                            <button
                                type="button"
                                className={`fee-receipt-btn fee-receipt-btn-close${
                                    useAnonymous
                                        ? " fee-receipt-btn-active"
                                        : ""
                                }`}
                                onClick={() => setAnonymous(true)}
                                aria-pressed={useAnonymous}
                            >
                                <EyeInvisibleOutlined />
                                Anonymous
                            </button>
                            <button
                                type="button"
                                className={`fee-receipt-btn fee-receipt-btn-close${
                                    !useAnonymous
                                        ? " fee-receipt-btn-active"
                                        : ""
                                }`}
                                onClick={() => setAnonymous(false)}
                                disabled={!hasName}
                                aria-pressed={!useAnonymous}
                                title={
                                    hasName
                                        ? undefined
                                        : "No guest name on this booking"
                                }
                            >
                                <UserOutlined />
                                Show name
                            </button>
                        </div>
                    </div>

                    <div className="fee-printer-card">
                        <div className="fee-printer-title">Thermal printer</div>
                        <div className="fee-printer-status" aria-live="polite">
                            <span
                                className="fee-printer-dot"
                                style={{ background: dotColor }}
                            />
                            {statusText[printerStatus]}
                        </div>
                        <div className="fee-printer-actions">
                            <button
                                type="button"
                                className="fee-receipt-btn fee-receipt-btn-close"
                                onClick={handleSearchPrinter}
                                disabled={printerStatus === "unsupported"}
                            >
                                <SearchOutlined />
                                Search Printer
                            </button>
                            <button
                                type="button"
                                className="fee-receipt-btn fee-receipt-btn-close"
                                onClick={handleRefresh}
                            >
                                <ReloadOutlined />
                                Refresh
                            </button>
                        </div>
                    </div>

                    <div className="fee-receipt-actions">
                        <button
                            type="button"
                            className="fee-receipt-btn fee-receipt-btn-lg fee-receipt-btn-print"
                            onClick={handleThermalPrint}
                            disabled={
                                printing || printerStatus === "unsupported"
                            }
                        >
                            <PrinterOutlined />
                            {printing ? "Printing..." : "Print Receipt"}
                        </button>

                        <button
                            type="button"
                            className="fee-receipt-btn fee-receipt-btn-close"
                            onClick={onClose}
                        >
                            Close
                        </button>
                    </div>
                </div>
            </div>
        </Modal>
    );
}
