/** v2 palette: white, orange, black (Figma page "EC4U App v2"). */
export const C = {
  ink: "#2B2D33", // near-black: text, dark cards, dark buttons
  ink2: "#4A4D57",
  muted: "#6B7080",
  faint: "#A9ADB9",
  line: "#E8E9EF",
  hair: "#F0F1F5",
  surface: "#FFFFFF",
  bg: "#F3F4F8",
  soft: "#F6F7FA", // fields inside cards
  orange: "#F26B3A",
  orange2: "#FF9A4D", // gradient start
  orangeInk: "#C4471A", // orange text on white (AA contrast)
  orangeSoft: "#FFF1EA",
  orangeLine: "#FFD2BC",
  green: "#12805C",
  greenSoft: "#E3F6EE",
  danger: "#C62828",
  dangerSoft: "#FDECEC",
  // kept so older code compiles; all map to the new palette
  dark: "#2B2D33",
  blue: "#F26B3A",
  blueInk: "#C4471A",
  blueSoft: "#FFF1EA",
};

/** Orange gradient used on hero cards, primary buttons, FAB. */
export const GRADIENT = [C.orange2, C.orange] as const;

/** Soft card shadow (Figma: 0 8 24 #1F2330 @ 6%). */
export const SHADOW = {
  shadowColor: "#1F2330",
  shadowOpacity: 0.07,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 2,
} as const;

export const STATUS_TONE = {
  Pending: { bg: "#F0F1F5", fg: "#4A4D57", label: "Pending" },
  "In Progress": { bg: "#FFF1EA", fg: "#C4471A", label: "In progress" },
  Completed: { bg: "#E3F6EE", fg: "#12805C", label: "Done" },
} as const;

/** Content calendar: done-ish green, in-between orange, not started grey. */
export function toneOf(v: string) {
  if (["Done", "Approved", "Ready", "Not needed"].includes(v)) return { bg: "#E3F6EE", fg: "#12805C" };
  if (["Not started", "Pending"].includes(v)) return { bg: "#F0F1F5", fg: "#4A4D57" };
  return { bg: "#FFF1EA", fg: "#C4471A" };
}

export const TYPE_TONE: Record<string, { bg: string; fg: string; letter: string }> = {
  Poster: { bg: "#FFF1EA", fg: "#C4471A", letter: "P" },
  Reel: { bg: "#2B2D33", fg: "#FFFFFF", letter: "R" },
  Carousel: { bg: "#F0F1F5", fg: "#2B2D33", letter: "C" },
  Story: { bg: "#FFE3D4", fg: "#9A3412", letter: "S" },
};

export const ATT_TONE: Record<string, { bg: string; fg: string }> = {
  Present: { bg: "#F0F1F5", fg: "#2B2D33" },
  "Half day": { bg: "#FFE3D4", fg: "#9A3412" },
  Leave: { bg: "#FFF1EA", fg: "#C4471A" },
  Absent: { bg: "#FFFFFF", fg: "#C62828" },
  "Not updated": { bg: "#FFFFFF", fg: "#C62828" },
  Holiday: { bg: "#2B2D33", fg: "#FFFFFF" },
  "Week off": { bg: "transparent", fg: "#A9ADB9" },
};
