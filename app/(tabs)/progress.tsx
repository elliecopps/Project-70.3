import { PersonalProgress } from "../../src/features/planner/PersonalProgress";
import { supabase } from "../../src/lib/supabase";
import { Body, Card, Screen } from "../../src/components/ui/Screen";

function ProgressDemo() {
  return (
    <Screen title="Progress">
      <Card title="Activity history">
        <Body>
          Completed activity and trends appear when activity logging is
          available. Demo sessions are planned only.
        </Body>
      </Card>
    </Screen>
  );
}

export default function ProgressRoute() {
  return supabase ? <PersonalProgress /> : <ProgressDemo />;
}
