/** Same palette as the website (src/app/globals.css). */
export const C = {
  ink: "#0f172a",
  ink2: "#334155",
  muted: "#64748b",
  line: "#e2e8f0",
  hair: "#eef2f7",
  surface: "#ffffff",
  bg: "#f6f8fc",
  blue: "#3b6fd8",
  blueInk: "#2f5fc4",
  blueSoft: "#eaf1fd",
  dark: "#1f2937",
  green: "#059669",
  orange: "#f26b3a",
  danger: "#b91c1c",
  dangerSoft: "#fef2f2",
  wa: "#1da851", // chat accents (WhatsApp-like)
  waBubble: "#d9fdd3",
  waBg: "#efeae2",
};

export const STATUS_TONE = {
  Pending: { bg: "#f1f5f9", fg: "#334155" },
  "In Progress": { bg: "#fef3c7", fg: "#92400e" },
  Completed: { bg: "#dcfce7", fg: "#166534" },
} as const;

/** Content calendar: done-ish green, in-between amber, not started grey. */
export function toneOf(v: string) {
  if (["Done", "Approved", "Ready", "Not needed"].includes(v)) return { bg: "#dcfce7", fg: "#166534" };
  if (["Not started", "Pending"].includes(v)) return { bg: "#f1f5f9", fg: "#475569" };
  return { bg: "#fef3c7", fg: "#92400e" };
}

export const TYPE_TONE: Record<string, { bg: string; fg: string; letter: string }> = {
  Poster: { bg: "#e0f2fe", fg: "#075985", letter: "P" },
  Reel: { bg: "#ede9fe", fg: "#5b21b6", letter: "R" },
  Carousel: { bg: "#dcfce7", fg: "#166534", letter: "C" },
  Story: { bg: "#ffedd5", fg: "#c2410c", letter: "S" },
};

export const ATT_TONE: Record<string, { bg: string; fg: string }> = {
  Present: { bg: "#dcfce7", fg: "#166534" },
  "Half day": { bg: "#dbeafe", fg: "#1e40af" },
  Leave: { bg: "#ede9fe", fg: "#5b21b6" },
  Absent: { bg: "#fee2e2", fg: "#991b1b" },
  "Not updated": { bg: "#fef3c7", fg: "#92400e" },
  Holiday: { bg: "#ffedd5", fg: "#c2410c" },
  "Week off": { bg: "#f8fafc", fg: "#94a3b8" },
};
