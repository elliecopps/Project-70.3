import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  benchmarkInputSchema,
  BenchmarkInput,
  BenchmarkKind,
  TrainingBenchmark,
} from "./model";
import { localDateSchema } from "../planner/schema";

const historyPerSport = 20;
const definitiveSaveRejectionCodes = new Set(["22023", "23505", "23514"]);

export class BenchmarkSaveRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BenchmarkSaveRejectedError";
  }
}

const rowSchema = z.object({
  id: z.uuid(),
  created_at: z.string().datetime({ offset: true }),
  observed_on: z.iso.date(),
  kind: z.enum(["run", "swim", "bike"]),
  distance_meters: z.number().int().nullable(),
  elapsed_seconds: z.number().int().nullable(),
  pool_length_meters: z.union([z.literal(25), z.literal(50)]).nullable(),
  ftp_watts: z.number().int().nullable(),
});

function toDomain(value: unknown): TrainingBenchmark {
  const row = rowSchema.parse(value);
  let input: BenchmarkInput;
  if (row.kind === "run") {
    input = benchmarkInputSchema.parse({
      kind: row.kind,
      observedOn: row.observed_on,
      distanceMeters: row.distance_meters,
      elapsedSeconds: row.elapsed_seconds,
    });
  } else if (row.kind === "swim") {
    input = benchmarkInputSchema.parse({
      kind: row.kind,
      observedOn: row.observed_on,
      distanceMeters: row.distance_meters,
      elapsedSeconds: row.elapsed_seconds,
      poolLengthMeters: row.pool_length_meters,
    });
  } else {
    input = benchmarkInputSchema.parse({
      kind: row.kind,
      observedOn: row.observed_on,
      ftpWatts: row.ftp_watts,
    });
  }
  return {
    ...input,
    id: row.id,
    createdAt: row.created_at,
  } as TrainingBenchmark;
}

export function createTrainingBenchmarkRepository(
  supabase: SupabaseClient,
  expectedOwnerId: string,
) {
  const validOwnerId = z.uuid().parse(expectedOwnerId);
  return {
    async list(): Promise<TrainingBenchmark[]> {
      const kinds: BenchmarkKind[] = ["run", "swim", "bike"];
      const results = await Promise.all(
        kinds.map((kind) =>
          supabase
            .from("training_benchmarks")
            .select(
              "id,created_at,observed_on,kind,distance_meters,elapsed_seconds,pool_length_meters,ftp_watts",
            )
            .eq("kind", kind)
            .eq("user_id", validOwnerId)
            .order("observed_on", { ascending: false })
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .limit(historyPerSport),
        ),
      );
      if (results.some(({ error }) => error))
        throw new Error("Could not load your benchmark history.");
      return results
        .flatMap(({ data }) => data ?? [])
        .map(toDomain)
        .sort(
          (a, b) =>
            b.observedOn.localeCompare(a.observedOn) ||
            b.createdAt.localeCompare(a.createdAt) ||
            b.id.localeCompare(a.id),
        );
    },

    async latest(
      kind: BenchmarkKind,
      asOfDate: string,
    ): Promise<TrainingBenchmark | null> {
      const date = localDateSchema.parse(asOfDate);
      const { data, error } = await supabase
        .from("training_benchmarks")
        .select(
          "id,created_at,observed_on,kind,distance_meters,elapsed_seconds,pool_length_meters,ftp_watts",
        )
        .eq("kind", kind)
        .eq("user_id", validOwnerId)
        .lte("observed_on", date)
        .order("observed_on", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(1);
      if (error) throw new Error("Could not load your latest benchmark.");
      return data?.[0] ? toDomain(data[0]) : null;
    },

    async save(
      input: BenchmarkInput,
      requestId: string,
    ): Promise<TrainingBenchmark> {
      const parsed = benchmarkInputSchema.parse(input);
      const validRequestId = z.uuid().safeParse(requestId);
      if (!validRequestId.success)
        throw new Error("Benchmark save request ID must be a UUID.");
      const { data, error } = await supabase.rpc("save_training_benchmark", {
        p_request_id: validRequestId.data,
        p_benchmark: parsed,
        p_expected_owner: validOwnerId,
      });
      if (error?.code === "42501")
        throw new BenchmarkSaveRejectedError(
          "Your account changed. Sign in and submit the benchmark again.",
        );
      if (error && definitiveSaveRejectionCodes.has(error.code))
        throw new BenchmarkSaveRejectedError(error.message);
      if (error)
        throw new Error(
          "Could not save your benchmark. Refresh and try again.",
        );
      return toDomain(data);
    },
  };
}
