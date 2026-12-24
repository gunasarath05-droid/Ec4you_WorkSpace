import { router } from "expo-router";
import { useSession } from "../lib/session";
import { RoundButton } from "./ui";

/** Bell in the top bar of the tabs. The bell's orange dot shows only when something is unread. */
export function Bell() {
  const { badges } = useSession();
  const n = badges.notifications;
  return <RoundButton icon="bell" label={n ? `Notifications, ${n} unread` : "Notifications"} onPress={() => router.push("/notifications")} plainIcon={n === 0} />;
}
