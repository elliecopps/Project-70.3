import { readBackendConfig } from "./backendConfig";
import { createClient } from "@supabase/supabase-js";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

export const backendConfig = readBackendConfig(
  process.env.EXPO_PUBLIC_SUPABASE_URL,
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);
// Web sessions stay in memory. Native refresh tokens use the OS credential store.
const storage =
  Platform.OS === "web"
    ? undefined
    : {
        getItem: (name: string) => SecureStore.getItemAsync(name),
        setItem: (name: string, value: string) =>
          SecureStore.setItemAsync(name, value),
        removeItem: (name: string) => SecureStore.deleteItemAsync(name),
      };
export const supabase =
  backendConfig.mode === "connected"
    ? createClient(backendConfig.url, backendConfig.key, {
        auth: {
          storage,
          persistSession: Platform.OS !== "web",
          autoRefreshToken: true,
          detectSessionInUrl: false,
        },
      })
    : null;
export function backend() {
  if (!supabase)
    throw new Error(
      "Configure the public Supabase URL and publishable key first.",
    );
  return supabase;
}
