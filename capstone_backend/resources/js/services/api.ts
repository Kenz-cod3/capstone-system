import axios from "axios";

export const API_BASE = import.meta.env.VITE_API_URL as string;

const api = axios.create({
    baseURL: `${API_BASE}/api`,
});

api.interceptors.request.use((config) => {
    const token = localStorage.getItem("token");
    if (token) {
        config.headers = config.headers || {};
        (config.headers as any).Authorization = `Bearer ${token}`;
        (config.headers as any).Accept = "application/json";
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    (error) => {
        const requestUrl = String(error.config?.url ?? "");

        const isLoginRequest =
            requestUrl.includes("/auth/login");

        if (
            error.response?.status === 401 &&
            !isLoginRequest
        ) {
            console.log("🔒 Unauthorized → Logging out");

            localStorage.removeItem("token");
            localStorage.removeItem("user");
            localStorage.removeItem("role");

            window.location.replace("/login");
        }

        return Promise.reject(error);
    },
);

export default api;