import { useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { Action, Notice } from "../../components/ui/Form";
import { Body, Card, Screen } from "../../components/ui/Screen";
import { palette } from "../../components/ui/palette";
import { usePlanner } from "./PlannerProvider";
import { WeeklyComparison } from "./WeeklyComparison";
import { ActivityFileImport } from "./ActivityFileImport";
import { ActivityForm } from "./ActivityForm";
import { ActivityRecord } from "./ActivityRecord";

export function PersonalProgress() {
  const { activities, loading, error, reload } = usePlanner();
  const [logging, setLogging] = useState(false);
  return (
    <Screen title="Progress" eyebrow="RECORDED TRAINING" demo={false}>
      {loading ? (
        <Card>
          <ActivityIndicator color={palette.forest} />
          <Body>Loading your activity record…</Body>
        </Card>
      ) : error ? (
        <Card title="Activity record unavailable">
          <Notice>{error}</Notice>
          <Action
            title="Retry loading activity"
            onPress={() => void reload()}
          />
        </Card>
      ) : (
        <>
          <WeeklyComparison
            actions={
              <View style={{ gap: 8 }}>
                <Action
                  title="Record activity"
                  onPress={() => setLogging(true)}
                />
                {logging && (
                  <ActivityForm
                    session={null}
                    onClose={() => setLogging(false)}
                  />
                )}
                <ActivityFileImport />
              </View>
            }
          />
          {activities.length === 0 ? (
            <Card title="Activity history">
              <Body>
                No activities recorded yet. Your history will appear here after
                you record or import an activity.
              </Body>
            </Card>
          ) : (
            <View style={{ gap: 14 }}>
              <Text
                accessibilityRole="header"
                style={{ color: palette.ink, fontSize: 20, fontWeight: "700" }}
              >
                Activity history
              </Text>
              {[...activities]
                .sort((a, b) => b.started_at.localeCompare(a.started_at))
                .map((activity) => (
                  <ActivityRecord key={activity.id} activity={activity} />
                ))}
            </View>
          )}
        </>
      )}
    </Screen>
  );
}
