import { CoachScreen } from "../../src/features/coaching/CoachScreen";
import { PlanProposalReview } from "../../src/features/coaching/PlanProposalReview";
import { supabase } from "../../src/lib/supabase";
import { Body, Card, Screen } from "../../src/components/ui/Screen";

export default function Coach() {
  if (!supabase) {
    return (
      <Screen title="Coach">
        <Card title="Private training account required">
          <Body>Sign in with a configured training backend to use Coach.</Body>
        </Card>
      </Screen>
    );
  }
  return (
    <CoachScreen weeklyReview={<PlanProposalReview />} availabilityEnabled />
  );
}
