import { Tabs } from "expo-router";
import { Image, type ImageSourcePropType } from "react-native";
import { palette } from "../../src/components/ui/palette";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const icons: Record<string, ImageSourcePropType> = {
  index: require("../../assets/images/journal-tabs/today.png"),
  calendar: require("../../assets/images/journal-tabs/calendar.png"),
  progress: require("../../assets/images/journal-tabs/progress.png"),
  nutrition: require("../../assets/images/journal-tabs/nutrition.png"),
  coach: require("../../assets/images/journal-tabs/coach.png"),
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
          <Image
            source={icons[route.name]}
            style={{ width: 23, height: 23, tintColor: color }}
            accessible={false}
          />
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
