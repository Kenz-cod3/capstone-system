import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { setToken, clearToken } from "../services/api";
import api from "../services/api";

type AuthState = {
  user: any;
  token: string | null;
  isLoaded: boolean;
  inactive: boolean;

  setAuth: (user: any, token: string) => Promise<void>;
  loadAuth: () => Promise<void>;
  logout: () => Promise<void>;
  setInactive: (value: boolean) => Promise<void>;
  updateUser: (user: any) => Promise<void>;
};

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: null,
  isLoaded: false,
  inactive: false,

  // =====================================================
  // SET AUTH
  // =====================================================

  setAuth: async (user, token) => {
    await AsyncStorage.setItem("auth", JSON.stringify({ user, token }));

    await AsyncStorage.setItem("inactive", "false");
    await setToken(token);

    set({
      user,
      token,
      inactive: false,
      isLoaded: true,
    });
  },

  // =====================================================
  // LOAD AUTH
  // =====================================================

  loadAuth: async () => {
    try {
      console.log("🚀 loadAuth START");

      const stored = await AsyncStorage.getItem("auth");
      const inactiveStored = await AsyncStorage.getItem("inactive");

      if (!stored) {
        set({
          user: null,
          token: null,
          inactive: false,
          isLoaded: true,
        });
        return;
      }

      const { user: storedUser, token } = JSON.parse(stored);

      if (token) {
        await setToken(token);
      }

      try {
        const res = await api.get("/user/status");

        const isInactive = !res.data.is_active;

        await AsyncStorage.setItem("inactive", String(isInactive));

        const updatedUser = {
          ...storedUser,
          is_active: res.data.is_active,
        };

        await AsyncStorage.setItem(
          "auth",
          JSON.stringify({
            user: updatedUser,
            token,
          }),
        );

        set({
          user: updatedUser,
          token,
          isLoaded: true,
          inactive: isInactive,
        });
      } catch (error: any) {
        console.log(
          "❌ User status fetch error:",
          error?.response?.status,
          error?.message,
        );

        // Clear authentication only if the token is invalid.
        if (error?.response?.status === 401) {
          await AsyncStorage.removeItem("auth");
          await AsyncStorage.removeItem("inactive");
          await clearToken();

          set({
            user: null,
            token: null,
            inactive: false,
            isLoaded: true,
          });

          return;
        }

        // Keep cached authentication if the network is unavailable.
        set({
          user: storedUser,
          token,
          inactive: inactiveStored === "true",
          isLoaded: true,
        });
      }
    } catch (error) {
      console.log("❌ loadAuth error:", error);

      set({
        isLoaded: true,
      });
    }
  },

  // =====================================================
  // UPDATE USER
  // =====================================================

  updateUser: async (updatedUser) => {
    const currentUser = get().user;
    const currentToken = get().token;

    // Merge the new fields instead of replacing the whole user.
    const mergedUser = {
      ...currentUser,
      ...updatedUser,
    };

    // Update Zustand immediately so subscribed screens re-render.
    set({
      user: mergedUser,
    });

    try {
      const stored = await AsyncStorage.getItem("auth");

      const storedAuth = stored ? JSON.parse(stored) : {};

      const token = currentToken ?? storedAuth.token ?? null;

      // Persist the updated user without losing the existing token.
      await AsyncStorage.setItem(
        "auth",
        JSON.stringify({
          ...storedAuth,
          user: mergedUser,
          token,
        }),
      );
    } catch (error) {
      console.log("❌ Failed to persist updated user:", error);
    }
  },

  // =====================================================
  // LOGOUT
  // =====================================================

  logout: async () => {
    await AsyncStorage.removeItem("auth");
    await AsyncStorage.removeItem("inactive");
    await clearToken();

    set({
      user: null,
      token: null,
      inactive: false,
      isLoaded: true,
    });
  },

  // =====================================================
  // INACTIVE
  // =====================================================

  setInactive: async (value) => {
    await AsyncStorage.setItem("inactive", String(value));

    set({
      inactive: value,
    });
  },
}));
