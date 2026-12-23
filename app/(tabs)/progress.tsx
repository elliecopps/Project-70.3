import { supabase } from "../../src/lib/supabase";
import { PersonalProgress } from "../../src/features/planner/PlannerScreens";
import { Screen, Card, Body } from "../../src/components/ui/Screen";
function Progress() {
  return (
    <Screen title="Progress">
      <Card title="Coming in a later milestone">
        <Body>
          Completed training and trends will appear when activity logging is
          available. Demo sessions are planned only.
        </Body>
      </Card>
    </Screen>
  );
}

export default function ProgressRoute() {
  return supabase ? <PersonalProgress /> : <Progress />;
}
