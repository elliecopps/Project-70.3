import { Tabs } from "expo-router";
import { Text } from "react-native";
import { palette } from "../../src/components/ui/palette";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const icons: Record<string, string> = {
  index: "◉",
  calendar: "▦",
  progress: "↗",
  nutrition: "◒",
  coach: "✦",
};
export default function TabLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        headerTintColor: palette.ink,
        tabBarActiveTintColor: palette.forest,
        tabBarInactiveTintColor: palette.muted,
        tabBarStyle: {
          height: 59 + insets.bottom,
          paddingBottom: Math.max(insets.bottom, 6),
          paddingTop: 3,
          backgroundColor: palette.background,
          borderTopColor: palette.border,
        },
        tabBarItemStyle: { minHeight: 48 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
        sceneStyle: { backgroundColor: palette.background },
        tabBarIcon: ({ color }) => (
          <Text style={{ color, fontSize: 22 }} accessibilityElementsHidden>
            {icons[route.name]}
          </Text>
        ),
      })}
    >
      <Tabs.Screen name="index" options={{ title: "Today" }} />
      <Tabs.Screen name="calendar" options={{ title: "Calendar" }} />
      <Tabs.Screen name="progress" options={{ title: "Progress" }} />
      <Tabs.Screen name="nutrition" options={{ title: "Nutrition" }} />
      <Tabs.Screen name="coach" options={{ title: "Coach" }} />
    </Tabs>
  );
}
