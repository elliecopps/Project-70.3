import { useLocalSearchParams, useRouter } from "expo-router";
import { CoachScreen } from "../../src/features/coaching/CoachScreen";
import { backendConfig, supabase } from "../../src/lib/supabase";
import { Body, Card, Screen } from "../../src/components/ui/Screen";
import { SyntheticAdaptiveReview } from "../../src/features/coaching/SyntheticAdaptiveReview";

export default function Coach() {
  const { section } = useLocalSearchParams<{ section?: string }>();
  const router = useRouter();
  if (!supabase && backendConfig.mode === "demo" && __DEV__) {
    return (
      <Screen title="Coach">
        <Card title="Private training account required">
          <Body>Sign in with a configured training backend to use Coach.</Body>
        </Card>
        <SyntheticAdaptiveReview />
      </Screen>
    );
  }
  if (!supabase) {
    return (
      <Screen title="Coach">
        <Card title="Backend configuration needs attention">
          <Body>
            Check the Supabase URL and publishable key configuration before
            using Coach.
          </Body>
        </Card>
      </Screen>
    );
  }
  return (
    <CoachScreen
      weeklyReviewEnabled
      availabilityEnabled
      openPlanningReview={() => router.push("/planning-review")}
      panel={
        section === "settings" || section === "access" ? section : undefined
      }
      closePanel={() => router.setParams({ section: "" })}
    />
  );
}
