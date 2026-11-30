"use client";

import { useEffect } from "react";
import { markNotificationsRead } from "@/app/actions";

/** Marks everything read once the page has been shown, then refreshes the sidebar badge. */
export function MarkRead({ any }: { any: boolean }) {
  useEffect(() => {
    if (!any) return;
    markNotificationsRead()
      .then(() => window.dispatchEvent(new Event("ec4u:badges")))
      .catch(() => {});
  }, [any]);
  return null;
}
