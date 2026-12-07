"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { getBadges, type Badges } from "@/app/actions";

/**
 * One shared copy of the unread counts (bell + chat) for every component that shows them
 * (desktop sidebar, phone tab bar, phone top bar). A single 30 s poll runs while any of them is
 * mounted and the tab is visible; pages can ask for a refresh with window "ec4u:badges".
 */

const POLL_MS = 30_000;
let state: Badges = { notifications: 0, chat: 0 };
let seeded = false;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;

function set(next: Badges) {
  if (next.notifications === state.notifications && next.chat === state.chat) return;
  state = next;
  listeners.forEach((l) => l());
}

function refresh() {
  if (document.visibilityState !== "visible") return;
  getBadges()
    .then(set)
    .catch(() => {});
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    timer = setInterval(refresh, POLL_MS);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("ec4u:badges", refresh);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("ec4u:badges", refresh);
    }
  };
}

/** Current counts. `initial` comes from the server render of the layout. */
export function useBadges(initial: Badges): Badges {
  const pathname = usePathname();
  // Seed the store with the server's counts on first use, so hydration doesn't flash "0".
  if (!seeded) {
    state = initial;
    seeded = true;
  }
  // Fresh server counts arrive with each navigation; adopt them.
  useEffect(() => set(initial), [initial, pathname]);
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => initial,
  );
}
