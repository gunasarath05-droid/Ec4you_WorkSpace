import * as Updates from "expo-updates";
import { useEffect, useRef } from "react";
import { AppState, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C, SHADOW } from "../lib/theme";
import { Icon } from "./Icon";

const CHECK_EVERY_MS = 30 * 60 * 1000;

/**
 * Over-the-air updates (Expo Update). The app checks on launch by itself; this also checks
 * when the app comes back to the front (at most every 30 min), downloads quietly, then
 * offers a restart. Without a tap, the update applies on the next cold start anyway.
 */
export function UpdateBanner() {
  const insets = useSafeAreaInsets();
  const { isUpdatePending } = Updates.useUpdates();
  const lastCheck = useRef(0);

  useEffect(() => {
    if (!Updates.isEnabled) return; // dev builds and web
    const check = async () => {
      if (Date.now() - lastCheck.current < CHECK_EVERY_MS) return;
      lastCheck.current = Date.now();
      try {
        const r = await Updates.checkForUpdateAsync();
        if (r.isAvailable) await Updates.fetchUpdateAsync();
      } catch {
        /* offline: try again next time */
      }
    };
    lastCheck.current = Date.now(); // the launch check already ran
    const sub = AppState.addEventListener("change", (s) => s === "active" && void check());
    return () => sub.remove();
  }, []);

  if (!isUpdatePending) return null;
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 16, right: 16, bottom: insets.bottom + 88 }}>
      <View style={[{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: C.ink, borderRadius: 18, paddingVertical: 12, paddingLeft: 16, paddingRight: 8 }, SHADOW]}>
        <Icon name="progress" size={20} tone="white" />
        <Text style={{ flex: 1, color: "#FFFFFF", fontSize: 14, fontWeight: "600" }}>A new version is ready</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => void Updates.reloadAsync()}
          style={{ backgroundColor: C.orange, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9 }}
        >
          <Text style={{ color: "#FFFFFF", fontSize: 13.5, fontWeight: "700" }}>Restart</Text>
        </Pressable>
      </View>
    </View>
  );
}
