import { useProfileTrainingSettings } from "../account/ProfileContext";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ActivityForm } from "./ActivityForm";
import { SessionControls } from "./SessionControls";
import { WorkoutExport } from "./WorkoutExport";
import { usePlanner } from "./PlannerProvider";
import { SessionRow } from "./schema";
import { PlannedSession, Sport } from "../training/model";
import { useTrainingSessions } from "../../app-state/useTrainingSessions";
import { Body, Card, Screen } from "../../components/ui/Screen";
import { Action, Notice } from "../../components/ui/Form";
import { palette } from "../../components/ui/palette";
import { supabase } from "../../lib/supabase";

const sports: Record<Sport, string> = {
  swim: "Swim",
  bike: "Bike",
  run: "Run",
  strength: "Strength",
};
type WorkoutView = Pick<
  PlannedSession,
  "title" | "sport" | "steps" | "poolLengthMeters"
> & {
  scheduledAt: { date: string; time: string | null; timeZone: string };
};
function dateLabel(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
function Summary({
  session,
  status,
}: {
  session: WorkoutView;
  status?: string;
}) {
  const meters = session.steps.reduce(
    (sum, step) => sum + (step.distanceMeters ?? 0) * (step.repeats ?? 1),
    0,
  );
  const minutes = session.steps.reduce(
    (sum, step) => sum + (step.durationMinutes ?? 0) * (step.repeats ?? 1),
    0,
  );
  const totalMeters = session.steps.every((step) => step.distanceMeters != null)
    ? meters
    : 0;
  const totalMinutes = session.steps.every(
    (step) => step.durationMinutes != null,
  )
    ? minutes
    : 0;
  return (
    <View style={styles.hero}>
      <Text style={styles.sport}>{sports[session.sport]}</Text>
      <Text accessibilityRole="header" style={styles.title}>
        {session.title}
      </Text>
      <Text style={styles.meta}>{dateLabel(session.scheduledAt.date)}</Text>
      <Text style={styles.meta}>
        {session.scheduledAt.time
          ? `Scheduled ${session.scheduledAt.time}`
          : "Time open"}{" "}
        · {session.scheduledAt.timeZone}
      </Text>
      {status && <Text style={styles.meta}>{status}</Text>}
      {(totalMeters > 0 || totalMinutes > 0) && (
        <Text style={styles.total}>
          {[
            totalMeters > 0 ? `${totalMeters.toLocaleString()} m` : "",
            totalMinutes > 0 ? `${totalMinutes} min of work` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      )}
    </View>
  );
}
function StepList({ session }: { session: WorkoutView }) {
  return (
    <Card title="Workout">
      {session.steps.map((step, index) => {
        const measure = [
          step.distanceMeters != null ? `${step.distanceMeters} m` : "",
          step.durationMinutes != null ? `${step.durationMinutes} min` : "",
        ]
          .filter(Boolean)
          .join(" · ");
        const multipleMeasures =
          step.distanceMeters != null && step.durationMinutes != null;
        const structure =
          step.repeats != null && measure
            ? `${step.repeats} × ${multipleMeasures ? `(${measure})` : measure}`
            : step.repeats != null
              ? `${step.repeats} ${step.repeats === 1 ? "round" : "rounds"}`
              : measure;
        const length =
          session.sport === "swim" ? session.poolLengthMeters : undefined;
        const lengths =
          length && step.distanceMeters ? step.distanceMeters / length : null;
        return (
          <View key={step.id} style={styles.step}>
            <Text accessibilityRole="header" style={styles.stepTitle}>
              {index + 1}. {step.label}
            </Text>
            {structure ? <Text style={styles.detail}>{structure}</Text> : null}
            {lengths && Number.isInteger(lengths) ? (
              <Text style={styles.detail}>
                {lengths} {lengths === 1 ? "length" : "lengths"}
                {step.repeats != null ? " each" : ""} · {length} m pool
              </Text>
            ) : null}
            {step.restSeconds != null ? (
              <Text style={styles.detail}>Rest {step.restSeconds} seconds</Text>
            ) : null}
            <Text style={styles.instruction}>{step.instruction}</Text>
          </View>
        );
      })}
    </Card>
  );
}
function BackAction() {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Go back"
      style={styles.textAction}
      onPress={() =>
        router.canGoBack() ? router.back() : router.replace("/(tabs)" as never)
      }
    >
      <Text style={styles.textActionLabel}>‹ Back</Text>
    </Pressable>
  );
}
function OwnedDetail({ id }: { id: string }) {
  const router = useRouter();
  const { sessions, activities, loading, error, reload } = usePlanner();
  const [recording, setRecording] = useState(false);
  const [editing, setEditing] = useState(false);
  const poolLengthMeters =
    useProfileTrainingSettings()?.pool_length_m ?? undefined;
  const session = sessions.find((row) => row.id === id);
  if (!session && loading)
    return (
      <Screen demo={false}>
        <BackAction />
        <Body>Loading workout…</Body>
      </Screen>
    );
  if (!session && error)
    return (
      <Screen title="Workout unavailable" demo={false}>
        <Notice>{error}</Notice>
        <Action title="Retry" onPress={() => void reload()} />
        <BackAction />
      </Screen>
    );
  if (!session)
    return (
      <Screen title="Workout unavailable" demo={false}>
        <Body>This workout could not be found in your training.</Body>
        <BackAction />
      </Screen>
    );
  const actual = activities.find(
    (item) => item.planned_session_id === session.id,
  );
  const view = toPlanned(session, poolLengthMeters);
  return (
    <Screen demo={false}>
      <BackAction />
      {error ? <Notice>{error}</Notice> : null}
      <Summary
        session={view}
        status={
          actual
            ? session.status === "skipped"
              ? "Activity recorded · workout marked skipped"
              : "Activity recorded"
            : session.status === "skipped"
              ? "Skipped"
              : "Planned"
        }
      />
      <StepList session={view} />
      {editing ? (
        <SessionControls
          key={session.id}
          session={session}
          detailsOnly
          onCloseEditor={() => setEditing(false)}
          disabled={loading || Boolean(error)}
        />
      ) : (
        <Action
          title="Edit workout"
          onPress={() => setEditing(true)}
          disabled={recording || loading || Boolean(error)}
        />
      )}
      {session.status !== "skipped" && !actual && !recording && !editing && (
        <Action
          title="Record activity"
          disabled={loading || Boolean(error)}
          onPress={() => setRecording(true)}
        />
      )}
      {recording && (
        <ActivityForm
          key={session.id}
          session={session}
          onClose={() => setRecording(false)}
        />
      )}
      <WorkoutExport
        session={session}
        disabled={recording || loading || Boolean(error)}
      />
      <Pressable
        accessibilityRole="button"
        style={styles.textAction}
        onPress={() =>
          router.push(actual ? "/(tabs)/progress" : "/(tabs)/calendar")
        }
      >
        <Text style={styles.textActionLabel}>
          {actual ? "View in Progress" : "Open Calendar"}
        </Text>
      </Pressable>
    </Screen>
  );
}
function toPlanned(
  row: SessionRow,
  poolLengthMeters: WorkoutView["poolLengthMeters"],
): WorkoutView {
  return {
    sport: row.sport,
    title: row.title,
    scheduledAt: {
      date: row.scheduled_date,
      time: row.scheduled_time?.slice(0, 5) ?? null,
      timeZone: row.time_zone,
    },
    steps: row.workout_steps,
    poolLengthMeters,
  };
}
function DemoDetail({ id }: { id: string }) {
  const session = useTrainingSessions().find((item) => item.id === id);
  if (!session)
    return (
      <Screen title="Workout unavailable" demo={!supabase}>
        <Body>This demo workout could not be found.</Body>
        <BackAction />
      </Screen>
    );
  return (
    <Screen>
      <BackAction />
      <Summary session={session} />
      <StepList session={session} />
    </Screen>
  );
}
export default function WorkoutDetailRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  if (typeof id !== "string" || !id || id.length > 80)
    return (
      <Screen title="Workout unavailable" demo={!supabase}>
        <Body>No workout was selected.</Body>
        <BackAction />
      </Screen>
    );
  return supabase ? <OwnedDetail key={id} id={id} /> : <DemoDetail id={id} />;
}
const styles = StyleSheet.create({
  textAction: {
    minHeight: 48,
    justifyContent: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 8,
  },
  textActionLabel: { color: palette.forest, fontSize: 16, fontWeight: "700" },
  hero: {
    backgroundColor: palette.forest,
    borderRadius: 20,
    padding: 20,
    gap: 8,
  },
  sport: { color: "#D9E9DC", fontWeight: "700", fontSize: 14 },
  title: { color: "white", fontSize: 27, lineHeight: 34, fontWeight: "700" },
  meta: { color: "#E6EFE8", fontSize: 15, lineHeight: 22 },
  total: { color: "white", fontWeight: "700", fontSize: 19, marginTop: 4 },
  step: {
    borderTopColor: palette.border,
    borderTopWidth: 1,
    paddingTop: 10,
    gap: 5,
  },
  stepTitle: { fontSize: 17, fontWeight: "700", color: palette.ink },
  detail: { fontSize: 15, color: palette.forest, fontWeight: "600" },
  instruction: { fontSize: 16, lineHeight: 24, color: palette.ink },
});
