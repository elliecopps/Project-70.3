import { z } from "zod";
import { localDateSchema } from "../planner/schema";

export const benchmarkFreshnessDays = 42;
export const benchmarkReferenceVersion = 1;

const runBenchmarkSchema = z
  .object({
    kind: z.literal("run"),
    observedOn: localDateSchema,
    distanceMeters: z.number().int().min(400).max(100_000),
    elapsedSeconds: z.number().int().min(60).max(86_400),
  })
  .strict();
const swimBenchmarkSchema = z
  .object({
    kind: z.literal("swim"),
    observedOn: localDateSchema,
    distanceMeters: z.number().int().min(100).max(20_000),
    elapsedSeconds: z.number().int().min(30).max(43_200),
    poolLengthMeters: z.union([z.literal(25), z.literal(50)]),
  })
  .refine((value) => value.distanceMeters % value.poolLengthMeters === 0, {
    path: ["distanceMeters"],
    message: "Continuous swim distance must contain whole pool lengths.",
  })
  .strict();
const bikeBenchmarkSchema = z
  .object({
    kind: z.literal("bike"),
    observedOn: localDateSchema,
    ftpWatts: z.number().int().min(30).max(2_000),
  })
  .strict();

export const benchmarkInputSchema = z.discriminatedUnion("kind", [
  runBenchmarkSchema,
  swimBenchmarkSchema,
  bikeBenchmarkSchema,
]);
export type BenchmarkInput = z.infer<typeof benchmarkInputSchema>;
export type BenchmarkKind = BenchmarkInput["kind"];
export type TrainingBenchmark = BenchmarkInput & {
  id: string;
  createdAt: string;
};

export type BenchmarkReference =
  | {
      status: "reference";
      unit: "seconds-per-km" | "seconds-per-100m" | "watts";
      value: number;
      benchmarkId: string;
      version: typeof benchmarkReferenceVersion;
    }
  | {
      status: "stale";
      benchmarkId: string;
      version: typeof benchmarkReferenceVersion;
    }
  | { status: "unavailable"; version: typeof benchmarkReferenceVersion };

function dateOrdinal(date: string): number {
  const parsed = localDateSchema.parse(date);
  return Date.parse(`${parsed}T00:00:00Z`) / 86_400_000;
}

/** Display heuristic only. It is not a physiological threshold or prescription. */
export function referenceForBenchmark(
  benchmark: TrainingBenchmark | null,
  asOfDate: string,
): BenchmarkReference {
  const today = dateOrdinal(asOfDate);
  if (!benchmark)
    return { status: "unavailable", version: benchmarkReferenceVersion };
  const ageDays = today - dateOrdinal(benchmark.observedOn);
  if (ageDays < 0)
    return { status: "unavailable", version: benchmarkReferenceVersion };
  if (ageDays > benchmarkFreshnessDays)
    return {
      status: "stale",
      benchmarkId: benchmark.id,
      version: benchmarkReferenceVersion,
    };
  if (benchmark.kind === "run")
    return {
      status: "reference",
      unit: "seconds-per-km",
      value: Math.round(
        (benchmark.elapsedSeconds * 1000) / benchmark.distanceMeters,
      ),
      benchmarkId: benchmark.id,
      version: benchmarkReferenceVersion,
    };
  if (benchmark.kind === "swim") {
    const secondsPer100m = Math.round(
      (benchmark.elapsedSeconds * 100) / benchmark.distanceMeters,
    );
    if (secondsPer100m < 1)
      return { status: "unavailable", version: benchmarkReferenceVersion };
    return {
      status: "reference",
      unit: "seconds-per-100m",
      value: secondsPer100m,
      benchmarkId: benchmark.id,
      version: benchmarkReferenceVersion,
    };
  }
  return {
    status: "reference",
    unit: "watts",
    value: benchmark.ftpWatts,
    benchmarkId: benchmark.id,
    version: benchmarkReferenceVersion,
  };
}
