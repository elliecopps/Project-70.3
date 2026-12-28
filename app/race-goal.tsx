import { useRouter } from "expo-router";
import { Action, Notice } from "../src/components/ui/Form";
import { Body, Screen } from "../src/components/ui/Screen";
import { GoalForm } from "../src/features/planner/PlannerForms";
import { usePlanner } from "../src/features/planner/PlannerProvider";
import { supabase } from "../src/lib/supabase";

export default function RaceGoal() {
  const router = useRouter();
  return (
    <Screen title="Race goal" demo={!supabase}>
      <Action
        title="Back to training"
        variant="quiet"
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace("/")
        }
      />
      {supabase ? (
        <ConnectedGoal />
      ) : (
        <Body>Sign in to save a private race goal.</Body>
      )}
    </Screen>
  );
}

function ConnectedGoal() {
  const { goal, loading, error, reload } = usePlanner();
  if (loading) return <Body>Loading your race goal…</Body>;
  if (error)
    return (
      <>
        <Notice>{error}</Notice>
        <Action title="Retry" onPress={() => void reload()} />
      </>
    );
  return <GoalForm key={goal?.id ?? "new"} goal={goal} />;
}
