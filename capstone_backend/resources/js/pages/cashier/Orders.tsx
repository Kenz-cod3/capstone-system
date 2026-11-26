/**
 * Point of Sale — "Ticket Rail" design
 * Fully theme-aware using CSS variables from index.css.
 */

import React, { useEffect, useState } from "react";
import api from "@/services/api";
import {
    Search,
    Plus,
    Minus,
    X,
    Coffee,
    Utensils,
    Cake,
    ShoppingBag,
    QrCode,
    Wallet,
    Loader2,
    Divide,
    ReceiptText,
} from "lucide-react";
import { toast } from "sonner";
import OrderReceiptModal, {
    type OrderReceiptData,
    type OrderReceiptItem,
} from "./OrderReceiptModal";

// ---------------------------------------------------------------------------
// Design tokens
// ---------------------------------------------------------------------------
const DARK_MINT = "#146C4B";
const DARK_MINT_HOVER = "#0F5A3E";

const CATEGORY_META: Record<string, { text: string; bg: string; dot: string }> =
    {
        Drinks: { text: "#2a4f78", bg: "#e7eef7", dot: "#3b6ea5" },
        Meals: { text: "#8a5a0f", bg: "#fbf1de", dot: "#c1861f" },
        Desserts: { text: "#5e3c66", bg: "#f1e9f4", dot: "#845a8f" },
        Uncategorized: { text: "#5c6258", bg: "#f5f6f2", dot: "#8a8f83" },
    };

function categoryMeta(category: string) {
    return CATEGORY_META[category] || CATEGORY_META.Uncategorized;
}

const PAYMENT_META = {
    cash: { accent: "#1f7a5c", accentBg: "#e4f3ec", accentText: "#155c42" },
    qrph: { accent: "#3b6ea5", accentBg: "#e7eef7", accentText: "#2a4f78" },
    split: { accent: "#845a8f", accentBg: "#f1e9f4", accentText: "#5e3c66" },
};

type QrState = {
    orderId: number;
    orderNumber?: string | null;
    items: OrderReceiptItem[];
    imageUrl: string;
    intentId: string;
    clientKey: string;
    amount: number;
    cash: number;
    expiresAt: number;
    testUrl?: string | null;
};

export default function Orders() {
    const [menu, setMenu] = useState<any[]>([]);
    const [cart, setCart] = useState<any[]>([]);
    const [cashAmount, setCashAmount] = useState<number | string>("");
    const [qr, setQr] = useState<QrState | null>(null);
    const [receipt, setReceipt] = useState<OrderReceiptData | null>(null);
    const [searchTerm, setSearchTerm] = useState("");
    const [selectedCategory, setSelectedCategory] = useState("All");
    const [paymentMethod, setPaymentMethod] = useState<
        "cash" | "qrph" | "split"
    >("cash");
    const [isProcessingOrder, setIsProcessingOrder] = useState(false);

    const [isDark, setIsDark] = useState(() =>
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

    useEffect(() => {
        fetchMenu();
    }, []);

    const fetchMenu = async () => {
        try {
            const res = await api.get("/menu-items-available");
            setMenu(res.data);
        } catch (error) {
            toast.error("Failed to load menu");
        }
    };

    // ✅ Helper para malaman kung ilan ang nasa cart para sa isang item
    const getCartQuantity = (id: number) => {
        const item = cart.find((i) => i.id === id);
        return item ? item.quantity : 0;
    };

    const isItemAvailable = (item: any) => {
        // ✅ Ibawas muna ang nasa cart para malaman kung may natitira pa
        const remaining = item.stock_quantity - getCartQuantity(item.id);
        return remaining > 0 && !item.is_disabled;
    };

    const addToCart = (item: any) => {
        if (item.is_disabled) {
            toast.error(`${item.name} is currently unavailable!`);
            return;
        }

        setCart((prev) => {
            const existing = prev.find((i) => i.id === item.id);
            if (existing) {
                if (existing.quantity + 1 > item.stock_quantity) {
                    toast.error(
                        `Only ${item.stock_quantity} ${item.name}(s) available!`,
                    );
                    return prev;
                }
                toast.success(`Added another ${item.name} to cart`);
                return prev.map((i) =>
                    i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i,
                );
            }
            
            if (item.stock_quantity <= 0) {
                toast.error(`${item.name} is out of stock!`);
                return prev;
            }

            toast.success(`${item.name} added to cart`);
            return [...prev, { ...item, quantity: 1 }];
        });
    };

    const increase = (id: number) => {
        const cartItem = cart.find((i) => i.id === id);
        const menuItem = menu.find((m) => m.id === id);

        if (
            cartItem &&
            menuItem &&
            cartItem.quantity + 1 > menuItem.stock_quantity
        ) {
            toast.error(
                `Only ${menuItem.stock_quantity} ${menuItem.name}(s) available!`,
            );
            return;
        }

        setCart(
            cart.map((i) =>
                i.id === id ? { ...i, quantity: i.quantity + 1 } : i,
            ),
        );
    };

    const decrease = (id: number) => {
        setCart(
            cart
                .map((i) =>
                    i.id === id ? { ...i, quantity: i.quantity - 1 } : i,
                )
                .filter((i) => i.quantity > 0),
        );
    };

    const removeFromCart = (id: number) => {
        const item = cart.find((i) => i.id === id);
        setCart(cart.filter((i) => i.id !== id));
        toast.info(`${item?.name} removed from cart`);
    };

    const total = cart.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0,
    );
    const grandTotal = total;

    const cashNum = parseFloat(String(cashAmount)) || 0;
    const qrAmount =
        paymentMethod === "qrph"
            ? grandTotal
            : Math.max(0, grandTotal - cashNum);

    const formatCurrency = (amount: number) =>
        new Intl.NumberFormat("en-PH", {
            style: "currency",
            currency: "PHP",
            minimumFractionDigits: 2,
        }).format(isNaN(amount) ? 0 : amount);

    const cartToReceiptItems = (): OrderReceiptItem[] =>
        cart.map((i: any) => ({
            name: i.name,
            quantity: i.quantity,
            price: Number(i.price),
        }));

    const getQrReference = (order: any, fallback?: string | null) => {
        const qrPayment = (order?.payments || []).find(
            (p: any) =>
                p.payment_method === "qrph" &&
                p.payment_status === "paid" &&
                p.gcash_reference,
        );
        return qrPayment?.gcash_reference ?? fallback ?? null;
    };

    const openQrReceipt = (q: QrState, reference?: string | null) => {
        const orderTotal = q.items.reduce(
            (s, i) => s + i.price * i.quantity,
            0,
        );
        setReceipt({
            orderId: q.orderId,
            orderNumber: q.orderNumber ?? null,
            items: q.items,
            total: orderTotal,
            paymentMethod: q.cash > 0 ? "split" : "qrph",
            cashPaid: q.cash,
            qrPaid: q.amount,
            reference: reference ?? null,
            paidAt: new Date().toISOString(),
        });
    };

    const resetPos = () => {
        setCart([]);
        setCashAmount("");
        setSelectedCategory("All");
        setSearchTerm("");
        setPaymentMethod("cash");
        setQr(null);
        fetchMenu();
    };

    const cancelQr = async (reason = "Payment cancelled") => {
        if (!qr) return;
        try {
            await api.delete(`/orders/${qr.orderId}`);
            toast.info(reason);
        } catch {
            toast.error("Could not cancel order. Check Order Management.");
        }
        setQr(null);
        fetchMenu();
    };

    useEffect(() => {
        if (!qr) return;

        let attempts = 0;
        const MAX_ATTEMPTS = 60;

        const timer = setInterval(async () => {
            attempts++;

            if (Date.now() > qr.expiresAt || attempts > MAX_ATTEMPTS) {
                clearInterval(timer);
                await cancelQr("QR expired");
                return;
            }

            try {
                const { data } = await api.get(
                    `/orders/qr-status/${qr.intentId}`,
                    {
                        params: { client_key: qr.clientKey },
                    },
                );

                if (data.status === "succeeded") {
                    try {
                        const orderRes = await api.get(`/orders/${qr.orderId}`);
                        const order = orderRes.data;

                        const totalPaid = (order.payments || [])
                            .filter((p: any) => p.payment_status === "paid")
                            .reduce(
                                (sum: number, p: any) =>
                                    sum + Number(p.amount || 0),
                                0,
                            );

                        if (order.order_status === "paid") {
                            clearInterval(timer);
                            toast.success(
                                "QR payment received. Order completed!",
                            );
                            openQrReceipt(
                                qr,
                                getQrReference(order, data.payment_id),
                            );
                            resetPos();
                            return;
                        }

                        if (totalPaid < order.total_amount) {
                            const remaining = order.total_amount - totalPaid;

                            await api.post("/order-payments", {
                                order_id: qr.orderId,
                                amount: remaining,
                                payment_method: "qrph",
                                gcash_reference: data.payment_id,
                            });

                            if (qr.cash > 0) {
                                await api.post("/order-payments", {
                                    order_id: qr.orderId,
                                    amount: qr.cash,
                                    payment_method: "cash",
                                });
                            }

                            const finalRes = await api.get(
                                `/orders/${qr.orderId}`,
                            );

                            if (finalRes.data.order_status === "paid") {
                                clearInterval(timer);
                                toast.success(
                                    "QR payment received. Order completed!",
                                );
                                openQrReceipt(
                                    qr,
                                    getQrReference(
                                        finalRes.data,
                                        data.payment_id,
                                    ),
                                );
                                resetPos();
                            } else {
                                console.warn(
                                    "Payment saved but order not marked paid yet. Retrying...",
                                );
                            }
                        } else {
                            await api.put(`/orders/${qr.orderId}`, {
                                order_status: "paid",
                            });
                            clearInterval(timer);
                            toast.success(
                                "QR payment received. Order completed!",
                            );
                            openQrReceipt(
                                qr,
                                getQrReference(order, data.payment_id),
                            );
                            resetPos();
                        }
                    } catch (dbErr: any) {
                        console.error(
                            "Failed to verify/save payment:",
                            dbErr?.response?.data || dbErr,
                        );
                    }
                }
            } catch {
                // ignore transient polling errors
            }
        }, 2000);

        return () => clearInterval(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [qr]);

    const processOrder = async () => {
        if (cart.length === 0) {
            toast.error("Please add items to cart first");
            return;
        }
        if (paymentMethod === "cash" && cashNum < grandTotal) {
            toast.error(
                `Insufficient cash. Need ${formatCurrency(grandTotal)}`,
            );
            return;
        }
        if (
            paymentMethod === "split" &&
            (cashNum <= 0 || cashNum >= grandTotal)
        ) {
            toast.error(
                "Split cash must be more than 0 and less than the total",
            );
            return;
        }

        setIsProcessingOrder(true);
        const loadingToast = toast.loading("Processing order...");
        let newOrderId: number | undefined;

        try {
            const orderResponse = await api.post("/orders", {
                items: cart.map((item: any) => ({
                    menu_item_id: item.id,
                    quantity: item.quantity,
                })),
            });
            newOrderId = orderResponse.data.data.id;
            const orderNumber = orderResponse.data.data.order_number ?? null;

            if (paymentMethod === "cash") {
                const res = await api.post("/order-payments", {
                    order_id: newOrderId,
                    amount: cashNum,
                    payment_method: "cash",
                });
                toast.dismiss(loadingToast);
                toast.success(
                    `Order completed! Change ${formatCurrency(res.data.change)}`,
                );
                setReceipt({
                    orderId: newOrderId!,
                    orderNumber,
                    items: cartToReceiptItems(),
                    total: grandTotal,
                    paymentMethod: "cash",
                    cashPaid: grandTotal,
                    qrPaid: 0,
                    cashTendered: cashNum,
                    change: Number(res.data.change) || 0,
                    paidAt: new Date().toISOString(),
                });
                resetPos();
            } else {
                const { data } = await api.post(`/orders/${newOrderId}/qrph`, {
                    amount: qrAmount,
                });
                toast.dismiss(loadingToast);
                setQr({
                    orderId: newOrderId!,
                    orderNumber,
                    items: cartToReceiptItems(),
                    imageUrl: data.qr_image_url,
                    intentId: data.payment_intent_id,
                    clientKey: data.client_key,
                    amount: data.amount,
                    cash: paymentMethod === "split" ? cashNum : 0,
                    expiresAt: Date.now() + data.expiry_seconds * 1000,
                    testUrl: data.test_url ?? null,
                });
            }
        } catch (error: any) {
            toast.dismiss(loadingToast);
            if (newOrderId !== undefined) {
                await api.delete(`/orders/${newOrderId}`).catch(() => {});
                fetchMenu();
            }
            console.error("ORDER ERROR:", error.response?.data);
            toast.error(
                error.response?.data?.message || "Failed to process order",
            );
        } finally {
            setIsProcessingOrder(false);
        }
    };

    const categories = [
        "All",
        ...new Set(menu.map((item) => item.category).filter(Boolean)),
    ];

    const filteredMenu = menu
        .filter((item) => {
            const matchesSearch = item.name
                .toLowerCase()
                .includes(searchTerm.toLowerCase());
            const matchesCategory =
                selectedCategory === "All" || item.category === selectedCategory;
            return matchesSearch && matchesCategory;
        })
        .sort((a, b) => {
            // ✅ Descending: Pinakamaraming stock ang mauuna
            return b.stock_quantity - a.stock_quantity;
        });

    const getStockStatusText = (item: any) => {
        const remaining = item.stock_quantity - getCartQuantity(item.id);
        if (item.is_disabled) return "Unavailable";
        if (remaining <= 0) return "Out of stock";
        if (remaining <= (item.low_stock_threshold || 5)) {
            return `Only ${remaining} left`;
        }
        return null;
    };

    const getCategoryIcon = (category: string) => {
        switch (category?.toLowerCase()) {
            case "drinks":
                return <Coffee className="w-3.5 h-3.5" />;
            case "meals":
                return <Utensils className="w-3.5 h-3.5" />;
            case "desserts":
                return <Cake className="w-3.5 h-3.5" />;
            default:
                return <ShoppingBag className="w-3.5 h-3.5" />;
        }
    };

    const getPaymentIcon = (method = paymentMethod) => {
        switch (method) {
            case "cash":
                return <Wallet className="w-4 h-4" />;
            case "qrph":
                return <QrCode className="w-4 h-4" />;
            case "split":
                return <Divide className="w-4 h-4" />;
            default:
                return <Wallet className="w-4 h-4" />;
        }
    };

    const handleCashChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        if (value === "") {
            setCashAmount("");
            return;
        }
        const numValue = parseFloat(value);
        if (!isNaN(numValue) && numValue >= 0) {
            setCashAmount(value);
        }
    };

    const isPayButtonDisabled = () => {
        if (cart.length === 0 || isProcessingOrder || qr) return true;
        if (paymentMethod === "cash") return cashNum < grandTotal;
        if (paymentMethod === "split")
            return cashNum <= 0 || cashNum >= grandTotal;
        return false;
    };

    const payMeta = PAYMENT_META[paymentMethod];

    return (
        <div className="h-full flex gap-4 p-4 bg-[color:var(--app-bg)]">
            {/* LEFT — MENU */}
            <div className="w-3/5 flex flex-col h-full">
                <div className="mb-4 flex-shrink-0">
                    <p className="text-[11px] font-semibold tracking-[0.18em] text-[color:var(--brand-text)] uppercase mb-1 font-['IBM_Plex_Mono']">
                        Point of sale
                    </p>
                    <h2 className="font-['Space_Grotesk'] text-xl font-semibold text-[color:var(--ink)]">
                        Menu items{" "}
                        <span className="text-[color:var(--ink-4)] text-sm font-normal font-['IBM_Plex_Mono']">
                            ({filteredMenu.length})
                        </span>
                    </h2>
                </div>

                <div className="mb-3 flex-shrink-0 overflow-x-auto">
                    <div className="inline-flex items-center gap-1 bg-[color:var(--panel)] border border-[color:var(--border-soft)] rounded-lg p-1">
                        {categories.map((category) => {
                            const active = selectedCategory === category;
                            const meta =
                                category === "All"
                                    ? null
                                    : categoryMeta(category);
                            return (
                                <button
                                    key={category}
                                    onClick={() =>
                                        setSelectedCategory(category)
                                    }
                                    style={
                                        active
                                            ? { backgroundColor: DARK_MINT }
                                            : undefined
                                    }
                                    className={`px-3.5 py-1.5 rounded-md text-[13px] font-medium transition-all flex items-center gap-1.5 whitespace-nowrap ${
                                        active
                                            ? "text-white"
                                            : "text-[color:var(--ink-3)] hover:bg-[color:var(--panel-hover)]"
                                    }`}
                                >
                                    {meta && (
                                        <span
                                            className="w-1.5 h-1.5 rounded-full"
                                            style={{
                                                backgroundColor: meta.dot,
                                            }}
                                        />
                                    )}
                                    {category !== "All" &&
                                        getCategoryIcon(category)}
                                    {category}
                                    {category !== "All" && (
                                        <span
                                            className={`font-['IBM_Plex_Mono'] text-[10px] ${active ? "text-white/70" : "text-[color:var(--ink-4)]"}`}
                                        >
                                            {
                                                menu.filter(
                                                    (item) =>
                                                        item.category ===
                                                        category,
                                                ).length
                                            }
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="relative mb-4 flex-shrink-0">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[color:var(--ink-4)]" />
                    <input
                        type="text"
                        placeholder="Search product..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full border border-[color:var(--border-strong)] rounded-md py-2.5 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#3ECF8E]/30 focus:border-[#3ECF8E] bg-[color:var(--panel)] text-[color:var(--ink)] placeholder:text-[color:var(--ink-4)]"
                    />
                </div>

                <div className="grid grid-cols-2 gap-3 overflow-auto pr-1 flex-1">
                    {filteredMenu.map((item) => {
                        // ✅ Kalkulahin ang natitirang stock base sa cart
                        const inCartQty = getCartQuantity(item.id);
                        const remainingStock = Math.max(0, item.stock_quantity - inCartQty);
                        const available = remainingStock > 0 && !item.is_disabled;
                        
                        const stockStatus = getStockStatusText(item);
                        const catMeta = categoryMeta(
                            item.category || "Uncategorized",
                        )!;

                        return (
                            <div
                                key={item.id}
                                className={`bg-[color:var(--panel)] rounded-lg border border-[color:var(--border-soft)] overflow-hidden transition-all ${
                                    available
                                        ? "hover:shadow-[0_10px_24px_-16px_rgba(28,36,32,0.35)] cursor-pointer"
                                        : "opacity-60 cursor-not-allowed"
                                }`}
                            >
                                <div className="flex flex-row h-full min-h-[104px]">
                                    <div className="relative w-24 flex-shrink-0 bg-[color:var(--panel-hover)]">
                                        {item.image_url ? (
                                            <img
                                                src={item.image_url}
                                                alt={item.name}
                                                className="w-full h-full object-cover absolute inset-0"
                                            />
                                        ) : (
                                            <div
                                                className="w-full h-full flex items-center justify-center absolute inset-0"
                                                style={{ color: catMeta.dot }}
                                            >
                                                {React.cloneElement(
                                                    getCategoryIcon(
                                                        item.category,
                                                    ),
                                                    { className: "w-6 h-6" },
                                                )}
                                            </div>
                                        )}
                                        {!available && (
                                            <div
                                                className="absolute inset-0 flex items-center justify-center"
                                                style={{
                                                    backgroundColor: `${DARK_MINT}8c`,
                                                }}
                                            >
                                                <span className="bg-[#a1402f] text-white text-[10px] px-1.5 py-0.5 rounded-full font-semibold">
                                                    {remainingStock <= 0
                                                        ? "Out"
                                                        : "Unavail."}
                                                </span>
                                            </div>
                                        )}
                                    </div>

                                    <div className="flex-1 p-2.5 flex flex-col justify-between min-w-0">
                                        <div>
                                            <h3
                                                className={`font-medium text-[13px] leading-tight truncate ${available ? "text-[color:var(--ink)]" : "text-[color:var(--ink-4)]"}`}
                                            >
                                                {item.name}
                                            </h3>
                                            {stockStatus && available && (
                                                <span className="inline-block mt-1 text-[10px] px-1.5 py-0.5 rounded-full bg-[color:var(--warn-bg)] text-[color:var(--warn-ink)] font-medium border border-[color:var(--warn-border)]">
                                                    {stockStatus}
                                                </span>
                                            )}
                                        </div>

                                        {/* ✅ STOCK DISPLAY */}
                                        <div className="flex flex-col mt-2">
                                            <div className="flex items-center justify-between">
                                                <span
                                                    className={`font-['IBM_Plex_Mono'] font-semibold text-sm tabular-nums ${available ? "text-[color:var(--ink)]" : "text-[color:var(--ink-4)]"}`}
                                                >
                                                    ₱{item.price}
                                                </span>
                                                <button
                                                    onClick={() =>
                                                        addToCart(item)
                                                    }
                                                    disabled={!available}
                                                    style={
                                                        available
                                                            ? {
                                                                  backgroundColor:
                                                                      DARK_MINT,
                                                              }
                                                            : undefined
                                                    }
                                                    onMouseEnter={(e) => {
                                                        if (available)
                                                            e.currentTarget.style.backgroundColor =
                                                                DARK_MINT_HOVER;
                                                    }}
                                                    onMouseLeave={(e) => {
                                                        if (available)
                                                            e.currentTarget.style.backgroundColor =
                                                                DARK_MINT;
                                                    }}
                                                    className={`px-2.5 py-1 text-xs rounded-md font-medium transition-all ${
                                                        available
                                                            ? "text-white active:scale-95"
                                                            : "bg-[color:var(--border-soft)] cursor-not-allowed text-[color:var(--ink-4)]"
                                                    }`}
                                                >
                                                    Add
                                                </button>
                                            </div>
                                            <span
                                                className={`text-[10px] font-medium mt-1 ${available ? "text-[color:var(--ink-3)]" : "text-[#a1402f]"}`}
                                            >
                                                {available
                                                    ? `In stock: ${remainingStock}`
                                                    : "Out of stock"}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}

                    {filteredMenu.length === 0 && (
                        <div className="col-span-2 flex flex-col items-center justify-center py-16 bg-[color:var(--panel)] rounded-lg border border-[color:var(--border-soft)]">
                            <ShoppingBag className="h-10 w-10 text-[color:var(--border-soft)] mb-3" />
                            <p className="text-[color:var(--ink-4)] text-sm">
                                No items found
                            </p>
                        </div>
                    )}
                </div>
            </div>

            {/* RIGHT — CART & PAYMENT */}
            <div className="w-2/5 flex flex-col bg-[color:var(--panel)] rounded-lg border border-[color:var(--border-soft)] h-full overflow-hidden">
                <div className="px-5 py-4 border-b border-[color:var(--border-soft)] flex-shrink-0 flex items-center gap-2">
                    <ReceiptText className="w-4 h-4 text-[color:var(--brand-text)]" />
                    <div>
                        <h2 className="font-['Space_Grotesk'] font-semibold text-[15px] text-[color:var(--ink)]">
                            Current order
                        </h2>
                        {cart.length > 0 && (
                            <p className="text-[11px] text-[color:var(--ink-4)] font-['IBM_Plex_Mono']">
                                {cart.length} item{cart.length > 1 ? "s" : ""}{" "}
                                in cart
                            </p>
                        )}
                    </div>
                </div>

                <div className="flex-1 overflow-auto p-4 space-y-2">
                    {cart.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-16">
                            <ShoppingBag className="h-10 w-10 text-[color:var(--border-soft)] mb-3" />
                            <p className="text-[color:var(--ink-4)] text-sm">
                                No items in cart
                            </p>
                        </div>
                    ) : (
                        cart.map((item) => {
                            const menuItem = menu.find((m) => m.id === item.id);
                            const isStillAvailable =
                                menuItem && !menuItem.is_disabled;
                            const catMeta = categoryMeta(
                                item.category || "Uncategorized",
                            )!;

                            return (
                                <div
                                    key={item.id}
                                    className="flex items-center gap-3 p-2.5 bg-[color:var(--app-bg)] rounded-md border border-[color:var(--border-soft)]"
                                >
                                    <div className="w-9 h-9 rounded-md overflow-hidden bg-[color:var(--panel-hover)] flex-shrink-0">
                                        {item.image_url ? (
                                            <img
                                                src={item.image_url}
                                                alt={item.name}
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <div
                                                className="w-full h-full flex items-center justify-center"
                                                style={{ color: catMeta.dot }}
                                            >
                                                {getCategoryIcon(item.category)}
                                            </div>
                                        )}
                                    </div>

                                    <div className="flex-1 min-w-0">
                                        <h4 className="font-medium text-[color:var(--ink)] text-[13px] truncate">
                                            {item.name}
                                        </h4>
                                        <p className="text-[color:var(--brand-text)] font-['IBM_Plex_Mono'] font-semibold text-xs mt-0.5">
                                            ₱{item.price}
                                        </p>
                                    </div>

                                    <div className="flex items-center gap-1.5 flex-shrink-0">
                                        <button
                                            onClick={() => decrease(item.id)}
                                            className="w-6 h-6 flex items-center justify-center rounded-full border border-[color:var(--border-strong)] hover:bg-[color:var(--panel-hover)] transition-colors"
                                        >
                                            <Minus className="h-3 w-3 text-[color:var(--ink-3)]" />
                                        </button>
                                        <span className="w-5 text-center text-sm font-medium text-[color:var(--ink)] font-['IBM_Plex_Mono']">
                                            {item.quantity}
                                        </span>
                                        <button
                                            onClick={() => increase(item.id)}
                                            disabled={!isStillAvailable}
                                            className={`w-6 h-6 flex items-center justify-center rounded-full border transition-colors ${
                                                isStillAvailable
                                                    ? "border-[color:var(--border-strong)] hover:bg-[color:var(--panel-hover)]"
                                                    : "border-[color:var(--border-soft)] cursor-not-allowed opacity-50"
                                            }`}
                                        >
                                            <Plus className="h-3 w-3 text-[color:var(--ink-3)]" />
                                        </button>
                                        <button
                                            onClick={() =>
                                                removeFromCart(item.id)
                                            }
                                            className="ml-0.5 text-[color:var(--ink-4)] hover:text-[color:var(--danger-ink)] transition-colors"
                                        >
                                            <X className="h-4 w-4" />
                                        </button>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                <div className="flex-shrink-0 border-t border-[color:var(--border-soft)]">
                    <div
                        className="relative px-5 pt-4 pb-3"
                        style={{ backgroundColor: DARK_MINT }}
                    >
                        <div className="flex justify-between text-xs text-white/70 font-['IBM_Plex_Mono'] mb-1.5">
                            <span>Subtotal</span>
                            <span>{formatCurrency(total)}</span>
                        </div>
                        <div className="flex justify-between items-baseline pt-1.5 border-t border-white/10">
                            <span className="text-[10px] font-semibold tracking-[0.16em] text-white/70 uppercase font-['IBM_Plex_Mono']">
                                Total
                            </span>
                            <span className="font-['IBM_Plex_Mono'] text-xl font-semibold text-white tabular-nums">
                                {formatCurrency(grandTotal)}
                            </span>
                        </div>
                        <div
                            className="absolute -bottom-1.5 left-4 right-4 h-3 bg-[color:var(--panel)]"
                            style={{
                                maskImage:
                                    "radial-gradient(circle at 6px 0, transparent 5px, black 5.5px)",
                                maskSize: "12px 12px",
                                maskRepeat: "repeat-x",
                                WebkitMaskImage:
                                    "radial-gradient(circle at 6px 0, transparent 5px, black 5.5px)",
                                WebkitMaskSize: "12px 12px",
                                WebkitMaskRepeat: "repeat-x",
                            }}
                        />
                    </div>

                    <div className="p-4 pt-3 bg-[color:var(--panel)]">
                        <div className="grid grid-cols-3 gap-1.5 mb-3">
                            {(["cash", "qrph", "split"] as const).map(
                                (method) => {
                                    const active = paymentMethod === method;
                                    const meta = PAYMENT_META[method];
                                    return (
                                        <button
                                            key={method}
                                            onClick={() => {
                                                setPaymentMethod(method);
                                                setCashAmount("");
                                            }}
                                            className={`py-2 px-2 rounded-md text-[13px] font-medium transition-all flex items-center justify-center gap-1.5 ${
                                                active
                                                    ? "text-white shadow-sm"
                                                    : "bg-[color:var(--app-bg)] border border-[color:var(--border-soft)] text-[color:var(--ink-3)] hover:bg-[color:var(--panel-hover)]"
                                            }`}
                                            style={
                                                active
                                                    ? {
                                                          backgroundColor:
                                                              meta.accent,
                                                      }
                                                    : undefined
                                            }
                                        >
                                            {getPaymentIcon(method)}
                                            {method === "cash"
                                                ? "Cash"
                                                : method === "qrph"
                                                  ? "QRPH"
                                                  : "Cash + QR"}
                                        </button>
                                    );
                                },
                            )}
                        </div>

                        {paymentMethod === "qrph" ? (
                            <div
                                className="rounded-md p-3 mb-3 border border-[color:var(--border-soft)]"
                                style={{
                                    backgroundColor: isDark
                                        ? "rgba(59,110,165,0.1)"
                                        : payMeta.accentBg,
                                }}
                            >
                                <div className="flex items-center gap-2 mb-1">
                                    <QrCode
                                        className="w-3.5 h-3.5"
                                        style={{
                                            color: isDark
                                                ? "#93c5fd"
                                                : payMeta.accentText,
                                        }}
                                    />
                                    <span
                                        className="font-semibold text-[13px]"
                                        style={{
                                            color: isDark
                                                ? "#93c5fd"
                                                : payMeta.accentText,
                                        }}
                                    >
                                        QRPH payment
                                    </span>
                                </div>
                                <p
                                    className="text-xs font-['IBM_Plex_Mono']"
                                    style={{
                                        color: isDark
                                            ? "#93c5fd"
                                            : payMeta.accentText,
                                    }}
                                >
                                    A QR for {formatCurrency(grandTotal)} will
                                    be generated.
                                </p>
                            </div>
                        ) : (
                            <div
                                className="rounded-md p-3 mb-3 border border-[color:var(--border-soft)]"
                                style={{
                                    backgroundColor: isDark
                                        ? "rgba(62,207,142,0.1)"
                                        : PAYMENT_META.cash.accentBg,
                                }}
                            >
                                <div className="flex items-center gap-2 mb-2">
                                    <Wallet
                                        className="w-3.5 h-3.5"
                                        style={{
                                            color: isDark
                                                ? "#4ade9d"
                                                : PAYMENT_META.cash.accentText,
                                        }}
                                    />
                                    <span
                                        className="font-semibold text-[13px]"
                                        style={{
                                            color: isDark
                                                ? "#4ade9d"
                                                : PAYMENT_META.cash.accentText,
                                        }}
                                    >
                                        Cash amount
                                    </span>
                                </div>
                                <input
                                    type="number"
                                    inputMode="decimal"
                                    placeholder="Enter cash amount"
                                    value={cashAmount}
                                    onChange={handleCashChange}
                                    onWheel={(e) => e.currentTarget.blur()}
                                    className="w-full px-3 py-2 border border-[color:var(--border-strong)] rounded-md focus:ring-1 focus:ring-[#3ECF8E] focus:border-[#3ECF8E] outline-none bg-[color:var(--panel)] text-[color:var(--ink)] placeholder:text-[color:var(--ink-4)] text-sm [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                                />

                                {paymentMethod === "cash" &&
                                    cashNum >= grandTotal &&
                                    grandTotal > 0 && (
                                        <p className="text-xs text-[color:var(--brand-text)] mt-2 font-['IBM_Plex_Mono']">
                                            Change{" "}
                                            {formatCurrency(
                                                cashNum - grandTotal,
                                            )}
                                        </p>
                                    )}
                                {paymentMethod === "cash" &&
                                    cashNum > 0 &&
                                    cashNum < grandTotal && (
                                        <p className="text-xs text-[color:var(--danger-ink)] mt-2 font-['IBM_Plex_Mono']">
                                            Need{" "}
                                            {formatCurrency(
                                                grandTotal - cashNum,
                                            )}{" "}
                                            more
                                        </p>
                                    )}
                                {paymentMethod === "split" &&
                                    cashNum > 0 &&
                                    cashNum < grandTotal && (
                                        <p className="text-xs text-[color:var(--ink-3)] mt-2 font-['IBM_Plex_Mono']">
                                            QR portion{" "}
                                            {formatCurrency(qrAmount)}
                                        </p>
                                    )}
                                {paymentMethod === "split" &&
                                    cashNum >= grandTotal &&
                                    grandTotal > 0 && (
                                        <p className="text-xs text-[color:var(--danger-ink)] mt-2 font-['IBM_Plex_Mono']">
                                            Cash covers the total — use the Cash
                                            method instead
                                        </p>
                                    )}
                            </div>
                        )}

                        <button
                            onClick={processOrder}
                            disabled={isPayButtonDisabled()}
                            className={`w-full py-3 rounded-lg font-semibold transition-all flex items-center justify-center gap-2 text-sm ${
                                isPayButtonDisabled()
                                    ? "bg-[color:var(--app-bg)] border border-[color:var(--border-soft)] cursor-not-allowed text-[color:var(--ink-4)]"
                                    : "text-white active:scale-[0.98] shadow-sm"
                            }`}
                            style={
                                !isPayButtonDisabled()
                                    ? { backgroundColor: payMeta.accent }
                                    : undefined
                            }
                        >
                            {isProcessingOrder && (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            )}
                            {getPaymentIcon()}
                            {isProcessingOrder
                                ? "Processing order..."
                                : paymentMethod === "split"
                                  ? "Generate QR + complete"
                                  : `Pay with ${paymentMethod.toUpperCase()}`}
                        </button>
                    </div>
                </div>
            </div>

            {/* QR MODAL */}
            {qr && (
                <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center backdrop-blur-sm">
                    <div className="bg-[color:var(--panel)] rounded-lg p-6 w-[360px] text-center border border-[color:var(--border-strong)] shadow-2xl">
                        <h3 className="font-['Space_Grotesk'] font-semibold text-lg text-[color:var(--ink)]">
                            Scan to pay
                        </h3>
                        <p className="font-['IBM_Plex_Mono'] text-2xl font-semibold my-2 text-[color:var(--ink)]">
                            {formatCurrency(qr.amount)}
                        </p>
                        {qr.cash > 0 && (
                            <p className="text-xs text-[color:var(--ink-4)] mb-2">
                                + {formatCurrency(qr.cash)} cash to collect
                            </p>
                        )}
                        <div className="bg-white p-2 rounded-lg inline-block">
                            <img
                                src={qr.imageUrl}
                                alt="QRPH"
                                className="mx-auto w-64 h-64 object-contain"
                            />
                        </div>
                        <p className="text-xs text-[color:var(--ink-3)] mt-4 flex items-center justify-center gap-1.5">
                            <Loader2 className="w-3 h-3 animate-spin text-[color:var(--brand-text)]" />{" "}
                            Waiting for payment...
                        </p>
                        {qr.testUrl && (
                            <a
                                href={qr.testUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-3 flex w-full items-center justify-center gap-1.5 py-2.5 rounded-md bg-[color:var(--warn-bg)] border border-[color:var(--warn-border)] text-sm font-medium text-[color:var(--warn-ink)] hover:bg-[color:var(--warn-hover)] transition-colors"
                            >
                                <QrCode className="w-4 h-4" /> Test payment
                                (PayMongo sandbox)
                            </a>
                        )}
                        <button
                            onClick={() => cancelQr()}
                            className="mt-4 w-full py-2.5 rounded-md border border-[color:var(--border-strong)] text-sm text-[color:var(--ink-2)] hover:bg-[color:var(--panel-hover)] transition-colors"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            )}

            {/* RESTAURANT RECEIPT */}
            <OrderReceiptModal
                receipt={receipt}
                onClose={() => setReceipt(null)}
            />
        </div>
    );
}