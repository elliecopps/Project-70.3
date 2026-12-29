import { BenchmarkReference, TrainingBenchmark } from "./model";

export function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

export function formatReference(
  reference: Extract<BenchmarkReference, { status: "reference" }>,
): string {
  if (reference.unit === "watts") return `${reference.value} W FTP reference`;
  return `${formatDuration(reference.value)} ${reference.unit === "seconds-per-km" ? "/km" : "/100 m"} reference`;
}

export function benchmarkLabel(benchmark: TrainingBenchmark): string {
  if (benchmark.kind === "bike") return `Tested FTP · ${benchmark.ftpWatts} W`;
  return `${benchmark.kind === "run" ? "Run" : "Swim"} · ${benchmark.distanceMeters} m in ${formatDuration(benchmark.elapsedSeconds)}`;
}

export function referenceLabel(reference: BenchmarkReference): string {
  if (reference.status === "unavailable") return "No benchmark recorded";
  if (reference.status === "stale")
    return "Older than 42 days · refresh to use as a current reference";
  return formatReference(reference);
}
