import type { DayStatus } from "./attendance";

/* Pure helpers shared by the member page and the admin grid (safe in client components). */

/** CSS modifier for a status chip. */
export function statusClass(s: DayStatus | null): string {
  switch (s) {
    case "Present":
      return "att-present";
    case "Half day":
      return "att-half";
    case "Leave":
      return "att-leave";
    case "Absent":
      return "att-absent";
    case "Not updated":
      return "att-missing";
    case "Holiday":
      return "att-holiday";
    case "Week off":
      return "att-off";
    default:
      return "att-none";
  }
}


/** One or two letters for the compact admin grid. */
export function statusShort(s: DayStatus | null): string {
  switch (s) {
    case "Present":
      return "P";
    case "Half day":
      return "½";
    case "Leave":
      return "L";
    case "Absent":
      return "A";
    case "Not updated":
      return "–";
    case "Holiday":
      return "H";
    case "Week off":
      return "";
    default:
      return "";
  }
}
