import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

/**
 * Talks to the website's /api/mobile endpoints with "Authorization: Bearer <token>".
 * The base URL comes from app.json (extra.apiUrl); EXPO_PUBLIC_API_URL overrides it for local testing.
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || (Constants.expoConfig?.extra?.apiUrl as string) || "").replace(/\/$/, "");

const KEY = "ec4u_token";
// SecureStore is native-only; the web build (used for quick checks) falls back to localStorage.
export const tokenStore = {
  get: () => (Platform.OS === "web" ? Promise.resolve(globalThis.localStorage?.getItem(KEY) ?? null) : SecureStore.getItemAsync(KEY)),
  set: (v: string) => (Platform.OS === "web" ? Promise.resolve(globalThis.localStorage?.setItem(KEY, v)) : SecureStore.setItemAsync(KEY, v)),
  clear: () => (Platform.OS === "web" ? Promise.resolve(globalThis.localStorage?.removeItem(KEY)) : SecureStore.deleteItemAsync(KEY)),
};

let token: string | null = null;
let onSignedOut: () => void = () => {};
export const setToken = (t: string | null) => (token = t);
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
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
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
