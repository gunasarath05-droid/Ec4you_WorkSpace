/* Dates are handled as YYYY-MM-DD in India time, like the website. */
const TZ = "Asia/Kolkata";

export function dateKey(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function shiftDateKey(key: string, days: number): string {
  const d = new Date(`${key}T12:00:00+05:30`);
  d.setUTCDate(d.getUTCDate() + days);
  return dateKey(d);
}

export function formatTime(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: true }).format(new Date(iso));
}

export function formatDate(input: string, withWeekday = false): string {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(input) ? new Date(`${input}T12:00:00+05:30`) : new Date(input);
  return new Intl.DateTimeFormat("en-IN", { timeZone: TZ, weekday: withWeekday ? "short" : undefined, day: "numeric", month: "short", year: "numeric" }).format(d);
}

export const monthLabel = (m: string) => new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`));

export function shiftMonth(m: string, by: number): string {
  const [y, mo] = m.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, mo - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** 0 = Sunday … 6 = Saturday for a YYYY-MM-DD. */
export const weekday = (key: string) => new Date(`${key}T12:00:00+05:30`).getUTCDay();

/** WhatsApp-style list time: "11:48 am" today, "Yesterday" before. */
export function listTime(iso: string): string {
  const day = dateKey(new Date(iso));
  const today = dateKey();
  if (day === today) return formatTime(iso);
  return day === shiftDateKey(today, -1) ? "Yesterday" : formatDate(day);
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";

/** "Good morning" / "Good afternoon" / "Good evening" by India time. */
export function greeting(): string {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** "Thu" + "24" for date strips. */
export function dayParts(key: string): { wd: string; d: number; mon: string } {
  const dt = new Date(`${key}T12:00:00+05:30`);
  return {
    wd: new Intl.DateTimeFormat("en-IN", { timeZone: TZ, weekday: "short" }).format(dt),
    d: Number(key.slice(8)),
    mon: new Intl.DateTimeFormat("en-IN", { timeZone: TZ, month: "short" }).format(dt).toUpperCase(),
  };
}

/** "Sun, 27 Dec" (no year) for buttons and chips. */
export const shortDate = (key: string) => formatDate(key, true).replace(/,? \d{4}$/, "");
