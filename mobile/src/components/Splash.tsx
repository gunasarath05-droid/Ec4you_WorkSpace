import { useEffect, useState } from "react";
import { Animated, Easing, Image, Text, View } from "react-native";
import { C } from "../lib/theme";

const MARK = 96; // same size and spot as the native splash (app.json), so the hand-over doesn't jump

/** Loading screen while the saved sign-in is checked: brand mark, name and three pulsing dots. */
export function Splash() {
  const [t] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1200, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [t]);

  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF" }} accessibilityLabel="Loading Workspace EC4U">
      <Image source={require("../../assets/splash-mark.png")} style={{ width: MARK, height: MARK }} resizeMode="contain" />
      {/* Below the mark without moving it off-centre. */}
      <View style={{ position: "absolute", top: "50%", marginTop: MARK / 2 + 28, alignItems: "center", gap: 18 }}>
        <Text style={{ fontSize: 20, fontWeight: "800", color: C.ink, letterSpacing: 0.2 }}>
          Workspace <Text style={{ color: C.orange }}>EC4U</Text>
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {[0, 1, 2].map((i) => {
            const start = i / 3;
            const opacity = t.interpolate({ inputRange: [0, start, start + 0.2, start + 0.4, 1], outputRange: [0.25, 0.25, 1, 0.25, 0.25], extrapolate: "clamp" });
            const scale = t.interpolate({ inputRange: [0, start, start + 0.2, start + 0.4, 1], outputRange: [1, 1, 1.35, 1, 1], extrapolate: "clamp" });
            return <Animated.View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.orange, opacity, transform: [{ scale }] }} />;
          })}
        </View>
      </View>
      <Text style={{ position: "absolute", bottom: 48, fontSize: 12.5, color: C.faint }}>EC4You · Morning meeting</Text>
    </View>
  );
}
