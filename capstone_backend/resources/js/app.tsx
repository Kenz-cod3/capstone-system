import { configureEcho } from "@laravel/echo-react";

configureEcho({
    broadcaster: "reverb",
});
import { useLoadingStore } from "@/stores/useLoadingStore";
import SplashScreen from "@/components/SplashScreen";
import NoInternetScreen from "@/components/NoInternetScreen";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { Wifi } from "lucide-react";
import "pannellum/build/pannellum.css";

import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import AdminLayout from "./layouts/AdminLayout";
// ADMIN
import Dashboard from "./pages/admin/main/Dashboard";
import ReservationMonitor from "./pages/admin/main/ReservationMonitor";
import Bookings from "./pages/admin/management/BookingManagement";
import BookingManagement from "./pages/admin/management/BookingManagement";
import BookingTransaction from "./pages/admin/management/BookingTransaction";
import BookingAddOnTransaction from "./pages/admin/management/Bookingaddontransaction";
import IncidentsRooms from "./pages/admin/management/incidents";
import BookingDetailsPageWrapper from "@/components/AdminComponents/booking/BookingDetailsPageWrapper";

import GuestDetails from "./components/AdminComponents/users/[id]";

import Rooms from "./pages/admin/management/Rooms";
import Expenses from "./pages/admin/management/Expenses";
import PaymentLogs from "./pages/admin/management/PaymentLogs";
import CashManagement from "./pages/admin/management/CashManagement";
import AddOnsPage from "@/components/AdminComponents/room/AddOnsPage";
import PanoramaViewer from "./components/AdminComponents/PanoramaViewer";
import Guests from "./pages/admin/management/Guests";
import WalkInGuest from "./pages/admin/management/WalkInGuests";
import Staff from "./pages/admin/management/Staff";
import HouseKeeper from "./pages/admin/management/HouseKeeper";
import Reports from "./pages/admin/analytics/Reports";
import AdminRemittances from "./pages/admin/management/Remittances";

import AdminMenu from "./pages/admin/restaurant/Menu";
import AdminOrders from "./pages/admin/restaurant/OrdersReport";
import OrdersTransactionReport from "./pages/admin/restaurant/OrdersTransactionReport";

import ChatPage from "./pages/admin/messages/[userId]";
import Message from "./pages/admin/main/Message";

// STAFF
import StaffLayout from "./layouts/StaffLayout";
import BookingStaff from "./pages/admin/management/BookingManagement";
import Receipt from "./pages/admin/operations/ReceiptModal";
import WalkIn from "./pages/admin/operations/WalkIn";
import Transaction from "./pages/staff/Transaction";
import BookingExtend from "./pages/staff/BookingExtend";
import StaffDashboard from "./pages/staff/StaffDashboard";
import Cash from "./pages/staff/Cash";
import HandledSummary from "./pages/staff/Handledsummary";
import Remittance from "./pages/staff/Remittance";

// CASHIER
import CashierLayout from "./layouts/CashierLayout";
import RestaurantDashboard from "./pages/cashier/RestaurantDashboard";
import Orders from "./pages/cashier/Orders";
import Menu from "./pages/cashier/Menu";
import Product from "./pages/cashier/Product";

// GUEST
import GuestLayout from "./layouts/GuestLayout";
import GuestDashboard from "./pages/guest/GuestDashboard";
import GuestBookings from "./pages/guest/GuestBookings";
import GuestBookingDetails from "./pages/guest/GuestBookingDetails";
import GuestProfile from "./pages/guest/GuestProfile";
import GuestReserve from "./pages/guest/GuestReserve";
import GuestConfirmReservation from "./pages/guest/GuestConfirmReservation";
import GuestPayment from "./pages/guest/GuestPayment";
import GuestDamageFees from "./pages/guest/GuestDamageFees";

// AUTH
import Login from "./pages/auth/Login";
import AccountDeactivated from "./pages/auth/Accountdeactivated";
import Register from "./pages/auth/Register";
import ForgotPassword from "./pages/auth/Forgotpassword";
import ResetPassword from "./pages/auth/Resetpassword";
import LandingPage from "./pages/public/LandingPage";

// public auth pages (no splash screen / no "no internet" takeover)
const AUTH_PATHS = [
    "/login",
    "/register",
    "/forgot-password",
    "/reset-password",
    "/account-deactivated",
];

export default function App() {
    const user = JSON.parse(localStorage.getItem("user") || "null");
    const { loading, setLoading } = useLoadingStore();

    const location = useLocation();

    // login, register, forgot-password and reset-password are public auth pages
    const isLoginPage = AUTH_PATHS.includes(location.pathname);

    // check if landing page
    const isLandingPage = location.pathname === "/";

    // track browser online/offline status
    const isOnline = useOnlineStatus();
    const wasOffline = useRef(false);

    // show a toast when internet comes back (skip on first mount)
    useEffect(() => {
        if (!isOnline) {
            wasOffline.current = true;
        } else if (wasOffline.current) {
            toast("Your internet connection was restored.", {
                icon: (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
                        <Wifi className="h-3.5 w-3.5" strokeWidth={2.5} />
                    </span>
                ),
            });
            wasOffline.current = false;
        }
    }, [isOnline]);

    useEffect(() => {
        const timer = setTimeout(() => {
            setLoading(false);
        }, 1200);

        return () => clearTimeout(timer);
    }, [setLoading]);

    // Show loading screen ONLY (Routes not mounted yet), so that once it's
    // gone, the page (Dashboard, etc.) mounts fresh and its entrance
    // animations actually play and are visible to the user.
    const showLoadingScreen =
        loading && !isLoginPage && !isLandingPage && isOnline;

    return (
        <>
            {/* NO INTERNET — takes priority over everything else except login */}
            {!isOnline && !isLoginPage ? (
                <NoInternetScreen />
            ) : showLoadingScreen ? (
                <SplashScreen />
            ) : (
                <Routes>
                    {/*  PUBLIC ROUTE */}
                    <Route path="/login" element={<Login />} />
                    <Route
                        path="/account-deactivated"
                        element={<AccountDeactivated />}
                    />
                    <Route path="/register" element={<Register />} />
                    <Route
                        path="/forgot-password"
                        element={<ForgotPassword />}
                    />
                    <Route path="/reset-password" element={<ResetPassword />} />
                    <Route path="/" element={<LandingPage />} />

                    {/* NOT LOGGED IN */}
                    {!user && (
                        <Route path="*" element={<Navigate to="/login" />} />
                    )}

                    {/* ADMIN ROUTES */}
                    {user?.role === "admin" && (
                        <Route element={<AdminLayout />}>
                            <Route path="/dashboard" element={<Dashboard />} />
                            <Route
                                path="/reservation-monitor"
                                element={<ReservationMonitor />}
                            />
                            <Route path="/bookings" element={<Bookings />} />
                            <Route
                                path="/booking-management"
                                element={<BookingManagement />}
                            />
                            <Route
                                path="/booking-details/:id"
                                element={<BookingDetailsPageWrapper />}
                            />
                            <Route
                                path="/booking-transaction"
                                element={<BookingTransaction />}
                            />
                            <Route
                                path="/booking-addon-transaction"
                                element={<BookingAddOnTransaction />}
                            />
                            <Route
                                path="/incidents"
                                element={<IncidentsRooms />}
                            />
                            <Route path="/add-ons" element={<AddOnsPage />} />
                            {/* <Route path="/walk-in-guests" element={<WalkIn />} /> */}

                            <Route
                                path="/guests/:id"
                                element={<GuestDetails />}
                            />

                            <Route path="/rooms" element={<Rooms />} />
                            <Route path="/expenses" element={<Expenses />} />
                            <Route
                                path="/payment-logs"
                                element={<PaymentLogs />}
                            />
                            <Route
                                path="/cash-management"
                                element={<CashManagement />}
                            />
                            <Route path="/guests" element={<Guests />} />
                            <Route
                                path="/walkin-guest"
                                element={<WalkInGuest />}
                            />
                            <Route path="/staff" element={<Staff />} />
                            <Route
                                path="/housekeepers"
                                element={<HouseKeeper />}
                            />
                            <Route path="/reports" element={<Reports />} />
                            <Route
                                path="/remittances"
                                element={<AdminRemittances />}
                            />
                            <Route
                                path="/panorama"
                                element={<PanoramaViewer />}
                            />
                            <Route path="/admin/menu" element={<AdminMenu />} />
                            <Route
                                path="/admin/orders"
                                element={<AdminOrders />}
                            />
                            <Route
                                path="/admin/orders-transaction-report"
                                element={<OrdersTransactionReport />}
                            />
                            <Route path="/messages" element={<Message />} />
                            <Route
                                path="/messages/:userId"
                                element={<ChatPage />}
                            />

                            {/* DEFAULT */}
                            <Route
                                path="*"
                                element={<Navigate to="/dashboard" />}
                            />
                        </Route>
                    )}

                    {/* STAFF ROUTES */}
                    {user?.role === "staff" && (
                        <Route element={<StaffLayout />}>
                            <Route path="/dashboard" element={<Dashboard />} />
                            <Route
                                path="/reservation-monitor"
                                element={<ReservationMonitor />}
                            />
                            <Route path="/messages" element={<Message />} />
                            <Route
                                path="/messages/:userId"
                                element={<ChatPage />}
                            />
                            <Route
                                path="/booking-management"
                                element={<BookingStaff />}
                            />
                            <Route
                                path="/booking-details/:id"
                                element={<BookingDetailsPageWrapper />}
                            />
                            <Route
                                path="/transactions"
                                element={<Transaction />}
                            />
                            <Route
                                path="/booking-addon-transaction"
                                element={<BookingAddOnTransaction />}
                            />
                            <Route
                                path="/incidents"
                                element={<IncidentsRooms />}
                            />
                            <Route
                                path="/walk-in-guests"
                                element={<WalkIn />}
                            />
                            {/* <Route path="/receipt/:paymentId" element={<Receipt />} /> */}
                            <Route
                                path="/extend-stay"
                                element={<BookingExtend />}
                            />
                            <Route path="/cash" element={<Cash />} />
                            <Route
                                path="/handled-summary"
                                element={<HandledSummary />}
                            />
                            <Route
                                path="/remittance"
                                element={<Remittance />}
                            />

                            <Route
                                path="*"
                                element={<Navigate to="/dashboard" />}
                            />
                        </Route>
                    )}

                    {/* CASHIER ROUTES */}
                    {user?.role === "cashier" && (
                        <Route element={<CashierLayout />}>
                            <Route
                                path="/restaurant"
                                element={<RestaurantDashboard />}
                            />
                            <Route path="/orders" element={<Orders />} />
                            <Route path="/menu" element={<Menu />} />
                            <Route path="/product" element={<Product />} />
                            <Route
                                path="/remittance"
                                element={<Remittance />}
                            />

                            {/* DEFAULT */}
                            <Route
                                path="*"
                                element={<Navigate to="/restaurant" />}
                            />
                        </Route>
                    )}

                    {/* GUEST ROUTES */}
                    {user?.role === "guest" && (
                        <Route element={<GuestLayout />}>
                            <Route
                                path="/"
                                element={<Navigate to="/guest-dashboard" />}
                            />
                            <Route
                                path="/guest-dashboard"
                                element={<GuestDashboard />}
                            />
                            <Route
                                path="/guest/bookings"
                                element={<GuestBookings />}
                            />
                            <Route
                                path="/guest/bookings/:id"
                                element={<GuestBookingDetails />}
                            />
                            <Route
                                path="/guest/rooms/:id"
                                element={<GuestReserve />}
                            />
                            <Route
                                path="/guest/rooms/:id/confirm"
                                element={<GuestConfirmReservation />}
                            />
                            <Route
                                path="/guest/profile"
                                element={<GuestProfile />}
                            />
                            <Route
                                path="/guest/rooms/:id/payment"
                                element={<GuestPayment />}
                            />
                            <Route
                                path="/guest/damage-fees"
                                element={<GuestDamageFees />}
                            />

                            {/* DEFAULT — scoped to /guest/* only so it doesn't compete
            with the more specific /guest/rooms/:id route above. */}
                            <Route
                                path="/guest/*"
                                element={<Navigate to="/guest-dashboard" />}
                            />
                        </Route>
                    )}
                </Routes>
            )}
        </>
    );
}
