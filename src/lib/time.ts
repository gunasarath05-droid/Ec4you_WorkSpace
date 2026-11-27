export const TIME_ZONE = "Asia/Kolkata";

/** YYYY-MM-DD for the given instant, in IST. */
export function dateKey(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function shiftDateKey(key: string, days: number): string {
  const d = new Date(`${key}T12:00:00+05:30`);
  d.setUTCDate(d.getUTCDate() + days);
  return dateKey(d);
}

export function formatTime(iso: string | Date): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(typeof iso === "string" ? new Date(iso) : iso);
}

export function formatDate(input: string | Date, withWeekday = false): string {
  const d = typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input) ? new Date(`${input}T12:00:00+05:30`) : new Date(input);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: TIME_ZONE,
    weekday: withWeekday ? "short" : undefined,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}
