import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { Action, Notice } from "../../components/ui/Form";
import { Body, Card } from "../../components/ui/Screen";
import { palette } from "../../components/ui/palette";
import { backend } from "../../lib/supabase";
import type { Baseline } from "../baseline/model";
import {
  benchmarkFreshnessDays,
  referenceForBenchmark,
  type BenchmarkKind,
  type TrainingBenchmark,
} from "../benchmarks/model";
import { formatReference } from "../benchmarks/presentation";
import { createTrainingBenchmarkRepository } from "../benchmarks/repository";
import { todayInZone } from "../planner/schema";

type SnapshotState =
  | { status: "loading" }
  | { status: "error" }
  | {
      status: "ready";
      asOfDate: string;
      results: Partial<Record<BenchmarkKind, TrainingBenchmark | null>>;
    };

const sportsByDiscipline = {
  running: ["run"],
  triathlon: ["swim", "bike", "run"],
} as const satisfies Record<Baseline["discipline"], readonly BenchmarkKind[]>;

export function CoachPlanningSnapshot({
  ownerId,
  timeZone,
  baseline,
}: {
  ownerId: string;
  timeZone: string;
  baseline: Omit<Baseline, "revision">;
}) {
  const router = useRouter();
  const [state, setState] = useState<SnapshotState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const sports = sportsByDiscipline[baseline.discipline];
  useEffect(() => {
    let active = true;
    const run = async () => {
      setState({ status: "loading" });
      try {
        const repository = createTrainingBenchmarkRepository(
          backend(),
          ownerId,
        );
        const asOfDate = todayInZone(timeZone);
        const entries = await Promise.all(
          sports.map(
            async (kind) =>
              [kind, await repository.latest(kind, asOfDate)] as const,
          ),
        );
        if (active)
          setState({
            status: "ready",
            asOfDate,
            results: Object.fromEntries(entries),
          });
      } catch {
        if (active) setState({ status: "error" });
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [ownerId, timeZone, sports, attempt]);

  return (
    <Card title="Coach planning snapshot">
      <Body>
        Compare your reported weekly training and measured tests against your
        race goal.
      </Body>
      {state.status === "loading" ? (
        <Body>Loading dated benchmark references…</Body>
      ) : null}
      {state.status === "error" ? (
        <>
          <Notice>Could not load your dated benchmarks.</Notice>
          <View style={styles.action}>
            <Action
              title="Retry snapshot"
              variant="secondary"
              onPress={() => setAttempt((n) => n + 1)}
            />
          </View>
        </>
      ) : null}
      <Text accessibilityRole="header" style={styles.sectionLabel}>
        Reported training · athlete-entered
      </Text>
      {sports.map((sport) => (
        <View key={`reported-${sport}`} style={styles.row}>
          <Text style={styles.sportLabel}>{sportLabel(sport)}</Text>
          <Body>{reportedVolume(baseline.recentTraining?.[sport])}</Body>
        </View>
      ))}
      {baseline.recentTraining?.strength !== undefined ? (
        <View style={styles.row}>
          <Text style={styles.sportLabel}>Strength</Text>
          <Body>{reportedVolume(baseline.recentTraining.strength)}</Body>
        </View>
      ) : null}
      <Text accessibilityRole="header" style={styles.sectionLabel}>
        Dated benchmarks · manual test entries
      </Text>
      {state.status === "ready" &&
        sports.map((sport) => (
          <View key={`benchmark-${sport}`} style={styles.row}>
            <Text style={styles.sportLabel}>{sportLabel(sport)}</Text>
            <Body>
              {benchmarkText(state.results[sport] ?? null, state.asOfDate)}
            </Body>
          </View>
        ))}
      <View style={styles.action}>
        <Action
          title="Review performance benchmarks"
          variant="quiet"
          compact
          onPress={() => router.push("/training-benchmarks")}
        />
      </View>
    </Card>
  );
}

function sportLabel(sport: BenchmarkKind) {
  return sport === "run" ? "Run" : sport === "bike" ? "Bike" : "Swim";
}

function reportedVolume(value: Record<string, number> | undefined) {
  if (!value || Object.keys(value).length === 0) return "No measures reported";
  const parts: string[] = [];
  if (value.sessions !== undefined)
    parts.push(`${value.sessions} sessions/week`);
  if (value.minutes !== undefined) parts.push(`${value.minutes} min/week`);
  if (value.distanceMeters !== undefined) {
    const distance = value.distanceMeters;
    const label =
      distance >= 1000
        ? `${(distance / 1000).toLocaleString("en-US", { maximumFractionDigits: 3 })} km/week`
        : `${distance} m/week`;
    parts.push(label);
  }
  if (value.longestMinutes !== undefined)
    parts.push(`longest ${value.longestMinutes} min`);
  return parts.join(" · ");
}

const styles = StyleSheet.create({
  row: {
    gap: 2,
    borderTopWidth: 1,
    borderColor: palette.border,
    paddingTop: 8,
  },
  sectionLabel: {
    color: palette.ink,
    fontSize: 13,
    fontWeight: "800",
    marginTop: 4,
  },
  sportLabel: { color: palette.ink, fontSize: 16, fontWeight: "700" },
  action: { alignItems: "flex-start" },
});

function benchmarkText(benchmark: TrainingBenchmark | null, asOfDate: string) {
  const result = referenceForBenchmark(benchmark, asOfDate);
  if (result.status === "reference" && benchmark) {
    const date = new Date(
      `${benchmark.observedOn}T12:00:00Z`,
    ).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
    const pool =
      benchmark.kind === "swim"
        ? ` · ${benchmark.poolLengthMeters} m pool`
        : "";
    return `${formatReference(result)} · tested ${date}${pool}`;
  }
  if (result.status === "stale")
    return `Latest test is older than ${benchmarkFreshnessDays} days; use written effort until refreshed.`;
  return "No eligible dated test; use written effort as your guide.";
}
