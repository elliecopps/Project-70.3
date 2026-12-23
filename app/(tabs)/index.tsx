import { supabase } from "../../src/lib/supabase";
import { PersonalToday } from "../../src/features/planner/PlannerScreens";
import { StyleSheet, Text, View } from "react-native";
import { useTrainingSessions } from "../../src/app-state/useTrainingSessions";
import { Body, Card, Screen } from "../../src/components/ui/Screen";
import { WorkoutCard } from "../../src/components/ui/WorkoutCard";
import { palette } from "../../src/components/ui/palette";

const raceDate = Date.UTC(2027, 5, 13);
const demoDate = Date.UTC(2026, 11, 30);
const daysUntilRace = Math.ceil((raceDate - demoDate) / 86_400_000);

function DemoToday() {
  const sessions = useTrainingSessions();
  const next = [...sessions].sort((a, b) =>
    `${a.scheduledAt.date}T${a.scheduledAt.time}`.localeCompare(
      `${b.scheduledAt.date}T${b.scheduledAt.time}`,
    ),
  )[0];

  return (
    <Screen title="Today">
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>RACE DAY · JUNE 13, 2027</Text>
        <Text style={styles.days}>{daysUntilRace}</Text>
        <Text style={styles.label}>days to your 70.3</Text>
        <Text style={styles.caption}>
          Training block begins Dec 30 · example timeline
        </Text>
      </View>
      <Card title="This week">
        <Body>Example plan · no workouts completed</Body>
        <Progress
          sport="SWIM"
          amount="600 / 3,000 m planned"
          percent={20}
          color={palette.swim}
        />
        <Progress
          sport="BIKE"
          amount="90 / 135 min planned"
          percent={67}
          color={palette.bike}
        />
      </Card>
      <Text style={styles.section}>Next workout</Text>
      {next ? (
        <WorkoutCard session={next} />
      ) : (
        <Card title="Rest and recover">
          <Body>No more demo sessions this week.</Body>
        </Card>
      )}
      <Text style={styles.fine}>
        Schedule and progress figures are fabricated demo examples. Nothing is
        saved or recorded.
      </Text>
    </Screen>
  );
}

function Progress({
  sport,
  amount,
  percent,
  color,
}: {
  sport: string;
  amount: string;
  percent: number;
  color: string;
}) {
  return (
    <View style={styles.progress}>
      <View style={styles.progressTop}>
        <Text style={styles.progressLabel}>{sport}</Text>
        <Text style={styles.progressLabel}>{amount}</Text>
      </View>
      <View style={styles.track}>
        <View
          style={[
            styles.fill,
            { width: `${percent}%`, backgroundColor: color },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: palette.forest,
    borderRadius: 20,
    padding: 20,
    gap: 2,
  },
  eyebrow: {
    color: "#D9EADD",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  days: { color: "#fff", fontSize: 52, fontWeight: "800", lineHeight: 60 },
  label: { color: "#fff", fontSize: 18, fontWeight: "700" },
  caption: { color: "#D9EADD", fontSize: 13, marginTop: 8 },
  section: {
    color: palette.ink,
    fontSize: 20,
    fontWeight: "700",
    marginTop: 3,
  },
  progress: { gap: 6 },
  progressTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  progressLabel: { color: palette.muted, fontSize: 12, fontWeight: "600" },
  track: {
    height: 8,
    backgroundColor: palette.border,
    borderRadius: 6,
    overflow: "hidden",
  },
  fill: { height: 8, borderRadius: 6 },
  fine: { fontSize: 12, color: palette.muted, lineHeight: 17 },
});

export default function Today() {
  return supabase ? <PersonalToday /> : <DemoToday />;
}
