import { Tabs } from "expo-router";
import { Text } from "react-native";
import { palette } from "../../src/components/ui/palette";

const icons: Record<string, string> = {
  index: "◉",
  calendar: "▦",
  progress: "↗",
  nutrition: "◒",
  coach: "✦",
};
export default function TabLayout() {
  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: true,
        headerStyle: { backgroundColor: palette.background },
        headerTintColor: palette.ink,
        tabBarActiveTintColor: palette.forest,
        tabBarInactiveTintColor: palette.muted,
        tabBarStyle: { height: 64, paddingBottom: 8 },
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
