import { useState } from "react";
import { useRouter } from "expo-router";
import { Action, Notice } from "../../components/ui/Form";
import { Body, Card } from "../../components/ui/Screen";
import { backend } from "../../lib/supabase";
import { todayInZone } from "../planner/schema";
import {
  type BenchmarkKind,
  type TrainingBenchmark,
  benchmarkFreshnessDays,
  referenceForBenchmark,
} from "./model";
import { formatReference } from "./presentation";
import { createTrainingBenchmarkRepository } from "./repository";

type Lookup =
  | { status: "closed" | "loading" | "failed" }
  | { status: "open"; benchmark: TrainingBenchmark | null };

export function WorkoutBenchmarkReference({
  ownerId,
  sport,
  timeZone,
}: {
  ownerId: string;
  sport: BenchmarkKind;
  timeZone: string;
}) {
  const router = useRouter();
  const [lookup, setLookup] = useState<Lookup>({ status: "closed" });

  async function openReference() {
    setLookup({ status: "loading" });
    try {
      const repository = createTrainingBenchmarkRepository(backend(), ownerId);
      setLookup({
        status: "open",
        benchmark: await repository.latest(sport, todayInZone(timeZone)),
      });
    } catch {
      setLookup({ status: "failed" });
    }
  }

  return (
    <Card title="Benchmark reference">
      <Body>Follow the effort or target written in the workout steps.</Body>
      {lookup.status === "closed" && (
        <Action
          title="Show benchmark reference"
          variant="quiet"
          onPress={() => void openReference()}
        />
      )}
      {lookup.status === "loading" && <Body>Loading benchmark…</Body>}
      {lookup.status === "failed" && (
        <>
          <Notice>Could not load your benchmarks.</Notice>
          <Action
            title="Retry benchmark lookup"
            variant="secondary"
            onPress={() => void openReference()}
          />
        </>
      )}
      {lookup.status === "open" && (
        <>
          <ReferenceResult benchmark={lookup.benchmark} timeZone={timeZone} />
          <Action
            title="Manage benchmarks"
            variant="secondary"
            onPress={() => {
              setLookup({ status: "closed" });
              router.push("/training-benchmarks");
            }}
          />
          <Action
            title="Hide benchmark reference"
            variant="quiet"
            onPress={() => setLookup({ status: "closed" })}
          />
        </>
      )}
    </Card>
  );
}

function ReferenceResult({
  benchmark,
  timeZone,
}: {
  benchmark: TrainingBenchmark | null;
  timeZone: string;
}) {
  if (!benchmark)
    return <Body>No benchmark recorded for this sport as of today.</Body>;

  const reference = referenceForBenchmark(benchmark, todayInZone(timeZone));
  if (reference.status === "reference") {
    const pool =
      benchmark.kind === "swim"
        ? ` · ${benchmark.poolLengthMeters} m pool`
        : "";
    const observedDate = new Date(
      `${benchmark.observedOn}T12:00:00Z`,
    ).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
    return (
      <>
        <Body>
          {formatReference(reference)} · {observedDate}
          {pool}
        </Body>
        <Body>Recorded test result for context.</Body>
      </>
    );
  }

  return (
    <Body>
      {reference.status === "stale"
        ? `Your latest benchmark is older than ${benchmarkFreshnessDays} days. See your history in Benchmarks.`
        : "A reference is unavailable for your latest recorded benchmark."}
    </Body>
  );
}
