import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * Talks to the website's /api/mobile endpoints with "Authorization: Bearer <token>".
 * The base URL comes from app.json (extra.apiUrl); EXPO_PUBLIC_API_URL overrides it for local testing.
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || (Constants.expoConfig?.extra?.apiUrl as string) || "").replace(/\/$/, "");

// SecureStore is native-only; the web build (used for quick checks) falls back to localStorage.
const store = (key: string) => ({
  get: () => (Platform.OS === "web" ? Promise.resolve(globalThis.localStorage?.getItem(key) ?? null) : SecureStore.getItemAsync(key)),
  set: (v: string) => (Platform.OS === "web" ? Promise.resolve(globalThis.localStorage?.setItem(key, v)) : SecureStore.setItemAsync(key, v)),
  clear: () => (Platform.OS === "web" ? Promise.resolve(globalThis.localStorage?.removeItem(key)) : SecureStore.deleteItemAsync(key)),
});
export const tokenStore = store("ec4u_token");
/** Admin unlock (from /admin/unlock, valid 12 h), saved as "<token>|<expiresAt>". */
export const adminStore = store("ec4u_admin");

let token: string | null = null;
let adminToken: string | null = null;
let onSignedOut: () => void = () => {};
export const setToken = (t: string | null) => (token = t);
export const setAdminToken = (t: string | null) => (adminToken = t);
export const setSignedOutHandler = (fn: () => void) => (onSignedOut = fn);

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public data?: Record<string, unknown>,
  ) {
    super(message);
  }
}

const OFFLINE = "Can’t reach Workspace EC4U. Check your internet and try again.";

/** JSON request. Throws ApiError with the server's message on failure; a 401 signs the app out. */
export async function api<T = Record<string, unknown>>(path: string, opts: { method?: string; body?: unknown; base?: "mobile" | "root" } = {}): Promise<T> {
  const url = `${API_URL}${opts.base === "root" ? "" : "/api/mobile"}${path}`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: opts.method ?? (opts.body ? "POST" : "GET"),
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(adminToken ? { "X-EC4U-Admin": adminToken } : {}) },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
  } catch {
    throw new ApiError(OFFLINE, 0);
  }
  let data: Record<string, unknown> = {};
  try {
    data = await res.json();
  } catch {
    /* empty or HTML body */
  }
  if (res.status === 401 && token) {
    onSignedOut();
    throw new ApiError("Your session ended. Sign in again.", 401, data);
  }
  if (!res.ok || data.ok === false) throw new ApiError(String(data.error ?? `Something went wrong (${res.status}).`), res.status, data);
  return data as T;
}
