import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { router } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";
import { api } from "./api";

/**
 * Phone notifications (Android, Firebase Cloud Messaging).
 * The server sends them for bell notifications and chat messages; see src/lib/push.ts on the website.
 */

const android = Platform.OS === "android";
let deviceToken: string | null = null;
let openRoom: string | null = null;

/** The chat screen tells us which room is open, so its own messages don't pop up on top of it. */
export function setOpenRoom(room: string | null) {
  openRoom = room;
}

if (android) {
  Notifications.setNotificationHandler({
    handleNotification: async (n) => {
      const href = String(n.request.content.data?.href ?? "");
      const inThisChat = openRoom !== null && href.startsWith(`/chat/${encodeURIComponent(openRoom)}`);
      return { shouldShowBanner: !inThisChat, shouldShowList: !inThisChat, shouldPlaySound: !inThisChat, shouldSetBadge: false };
    },
  });
}

async function register(): Promise<void> {
  // Android 13+ only asks for permission once a channel exists.
  await Notifications.setNotificationChannelAsync("default", {
    name: "Notifications",
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 120, 200],
    lightColor: "#F26B3A",
  });
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== "granted") return;
  const { data } = await Notifications.getDevicePushTokenAsync();
  await sendToken(String(data));
}

async function sendToken(token: string) {
  deviceToken = token;
  await api("/push/register", { body: { token } });
}

/** Call before the sign-in token is cleared, so this phone stops getting that person's notifications. */
export async function unregisterPush() {
  if (!android || !deviceToken) return;
  const token = deviceToken;
  deviceToken = null;
  await api("/push/unregister", { body: { token } }).catch(() => {});
}

/** Website links from the server → app screens. */
export function openHref(href: string) {
  const [path = "", query = ""] = href.split("?");
  const params = Object.fromEntries(new URLSearchParams(query));
  if (path.startsWith("/chat/")) {
    const room = decodeURIComponent(path.slice(6));
    router.push({ pathname: "/chat/[room]", params: { ...params, room } });
  } else if (path.startsWith("/attendance")) router.push("/attendance");
  else if (path.startsWith("/self-report")) router.push("/self");
  else if (path.startsWith("/meeting")) router.push("/");
  else router.push("/notifications");
}

/** While signed in: register this phone and open the right screen when a notification is tapped. */
export function usePushNotifications(signedIn: boolean, onReceived: () => void) {
  useEffect(() => {
    if (!android || !signedIn) return;
    register().catch(() => {}); // no permission or offline: the app still works, just no pop-ups

    const open = (r: Notifications.NotificationResponse | null) => {
      const href = r?.notification.request.content.data?.href;
      if (typeof href !== "string" || !href) return;
      Notifications.clearLastNotificationResponse();
      setTimeout(() => openHref(href), 0); // let the navigator mount first on a cold start
    };
    open(Notifications.getLastNotificationResponse());

    const subs = [
      Notifications.addNotificationResponseReceivedListener(open),
      Notifications.addNotificationReceivedListener(onReceived),
      Notifications.addPushTokenListener((t) => void sendToken(String(t.data)).catch(() => {})),
    ];
    return () => subs.forEach((s) => s.remove());
  }, [signedIn]); // eslint-disable-line react-hooks/exhaustive-deps
}
