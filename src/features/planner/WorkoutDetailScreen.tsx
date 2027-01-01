import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAccount } from "../account/AccountProvider";
import { useProfileTrainingSettings } from "../account/ProfileContext";
import { WorkoutBenchmarkReference } from "../benchmarks/WorkoutBenchmarkReference";
import { ActivityForm } from "./ActivityForm";
import { SessionControls } from "./SessionControls";
import { WorkoutExport } from "./WorkoutExport";
import { usePlanner } from "./PlannerProvider";
import { SessionRow } from "./schema";
import { PlannedSession, Sport } from "../training/model";
import { useTrainingSessions } from "../../app-state/useTrainingSessions";
import { Body, Screen } from "../../components/ui/Screen";
import { Action, Notice } from "../../components/ui/Form";
import { palette } from "../../components/ui/palette";
import { supabase } from "../../lib/supabase";

const sports: Record<Sport, string> = {
  swim: "Swim",
  bike: "Bike",
  run: "Run",
  strength: "Strength",
};
const sportColor: Record<Sport, string> = {
  swim: "#176C8C",
  bike: "#79521D",
  run: "#2B6A4B",
  strength: "#655086",
};
type WorkoutView = Pick<
  PlannedSession,
  "title" | "sport" | "steps" | "poolLengthMeters"
> & {
  scheduledAt: { date: string };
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
  const totalDistance =
    totalMeters > 0 ? `${totalMeters.toLocaleString()} m` : null;
  const totalDuration = totalMinutes > 0 ? `${totalMinutes} min` : null;
  return (
    <View style={styles.summary}>
      <Text style={styles.date}>
        {dateLabel(session.scheduledAt.date).toUpperCase()}
      </Text>
      <Text accessibilityRole="header" style={styles.title}>
        {session.title}
      </Text>
      <View
        style={[
          styles.sportPill,
          { backgroundColor: sportColor[session.sport] },
        ]}
      >
        <Text style={styles.sport}>{sports[session.sport]}</Text>
      </View>
      <View style={styles.facts}>
        {totalDistance && (
          <View style={styles.fact}>
            <Text style={styles.factValue}>{totalDistance}</Text>
            <Text style={styles.factLabel}>Distance</Text>
          </View>
        )}
        {totalDuration && (
          <View style={styles.fact}>
            <Text style={styles.factValue}>{totalDuration}</Text>
            <Text style={styles.factLabel}>Planned</Text>
          </View>
        )}
        {session.poolLengthMeters && session.sport === "swim" && (
          <View style={styles.fact}>
            <Text style={styles.factValue}>{session.poolLengthMeters} m</Text>
            <Text style={styles.factLabel}>Pool</Text>
          </View>
        )}
      </View>
      {status && <Text style={styles.status}>{status}</Text>}
    </View>
  );
}
function StepList({ session }: { session: WorkoutView }) {
  return (
    <View style={styles.stepList}>
      <Text accessibilityRole="header" style={styles.stepHeading}>
        Workout steps
      </Text>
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
        const displayedStructure = [
          structure,
          lengths && Number.isInteger(lengths)
            ? `${lengths} ${lengths === 1 ? "length" : "lengths"}${step.repeats != null ? " each" : ""}`
            : "",
        ]
          .filter(Boolean)
          .join(" · ");
        return (
          <View key={step.id} style={styles.step}>
            <View style={styles.stepIndex}>
              <Text style={styles.stepIndexText}>{index + 1}</Text>
            </View>
            <View style={styles.stepCopy}>
              <Text accessibilityRole="header" style={styles.stepTitle}>
                {step.label}
              </Text>
              {displayedStructure ? (
                <Text style={styles.detail}>{displayedStructure}</Text>
              ) : null}
              {step.restSeconds != null ? (
                <Text style={styles.rest}>{step.restSeconds} sec rest</Text>
              ) : null}
              <Text style={styles.instruction}>{step.instruction}</Text>
            </View>
          </View>
        );
      })}
    </View>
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
  const ownerId = useAccount().session?.user.id;
  const { sessions, activities, loading, error, reload } = usePlanner();
  const [recording, setRecording] = useState(false);
  const [editing, setEditing] = useState(false);
  const profile = useProfileTrainingSettings();
  const poolLengthMeters = profile?.pool_length_m ?? undefined;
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
      {session.status !== "skipped" && !actual && !recording && !editing && (
        <Action
          title="Record activity"
          variant="primary"
          compact
          disabled={loading || Boolean(error)}
          onPress={() => setRecording(true)}
        />
      )}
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
          variant="secondary"
          compact
          onPress={() => setEditing(true)}
          disabled={recording || loading || Boolean(error)}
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
      {ownerId &&
        session.status === "planned" &&
        session.sport !== "strength" &&
        !actual &&
        !editing &&
        !recording && (
          <WorkoutBenchmarkReference
            key={`${ownerId}:${session.sport}`}
            ownerId={ownerId}
            sport={session.sport}
            timeZone={profile?.time_zone ?? session.time_zone}
          />
        )}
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
  summary: { gap: 9, paddingBottom: 12 },
  textAction: {
    minHeight: 48,
    justifyContent: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 8,
  },
  textActionLabel: { color: palette.forest, fontSize: 16, fontWeight: "700" },
  date: {
    color: palette.muted,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1,
    fontWeight: "700",
  },
  title: {
    color: palette.ink,
    fontFamily: "Georgia",
    fontSize: 34,
    lineHeight: 39,
    fontWeight: "400",
    letterSpacing: -0.6,
  },
  sportPill: {
    alignSelf: "flex-start",
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  sport: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  facts: { flexDirection: "row", marginTop: 8, marginBottom: 4 },
  fact: {
    flex: 1,
    gap: 2,
    borderRightWidth: 1,
    borderRightColor: palette.border,
    paddingHorizontal: 10,
  },
  factValue: {
    color: palette.ink,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  factLabel: { color: palette.muted, fontSize: 12, lineHeight: 16 },
  status: { color: palette.muted, fontSize: 14, lineHeight: 20 },
  stepList: { gap: 0 },
  stepHeading: {
    color: palette.ink,
    fontSize: 21,
    lineHeight: 27,
    fontWeight: "700",
    paddingBottom: 9,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  step: {
    borderTopColor: palette.border,
    borderTopWidth: 1,
    paddingTop: 12,
    paddingBottom: 12,
    gap: 5,
    flexDirection: "row",
    alignItems: "flex-start",
  },
  stepIndex: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#E8EADF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  stepIndexText: { color: palette.ink, fontSize: 14, fontWeight: "700" },
  stepCopy: { flex: 1, gap: 5 },
  stepTitle: { fontSize: 17, fontWeight: "700", color: palette.ink },
  detail: {
    fontSize: 14,
    lineHeight: 20,
    color: palette.forest,
    fontWeight: "700",
  },
  rest: {
    fontSize: 14,
    lineHeight: 20,
    color: palette.forest,
    fontWeight: "700",
  },
  instruction: { fontSize: 16, lineHeight: 24, color: palette.ink },
});
