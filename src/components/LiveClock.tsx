"use client";

import { useEffect, useState } from "react";
import { formatDate, formatTime } from "@/lib/time";

/** Renders after mount so server and browser clocks never disagree during hydration. */
export function useNow(intervalMs = 15_000) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function LiveClock() {
  const now = useNow();
  return (
    <>
      <span>{now ? formatDate(now, true) : "\u00a0"}</span>
      <span className="clock">
        <span className="dot" aria-hidden="true" />
        <time dateTime={now?.toISOString()}>{now ? formatTime(now) : "--:--"}</time>
      </span>
    </>
  );
}
