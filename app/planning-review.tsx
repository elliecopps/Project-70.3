import { useRouter } from "expo-router";
import { PlanningReviewScreen } from "../src/features/planning-review/PlanningReviewScreen";

export default function PlanningReviewRoute() {
  const router = useRouter();
  return (
    <PlanningReviewScreen
      onBack={() =>
        router.canGoBack() ? router.back() : router.replace("/(tabs)/coach")
      }
      onOpenBaseline={() => router.push("/training-baseline")}
      onOpenCalendar={() => router.navigate("/(tabs)/calendar")}
      onOpenRaceGoal={() => router.push("/race-goal")}
      onOpenAccess={() =>
        router.push({
          pathname: "/(tabs)/coach",
          params: { section: "access" },
        })
      }
    />
  );
}
