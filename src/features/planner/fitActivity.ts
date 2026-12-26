import FitParser from "fit-file-parser";
import { z } from "zod";

const summarySchema = z.object({
  sport: z.enum(["run", "bike", "swim"]),
  startedAt: z.iso.datetime(),
  elapsedSeconds: z.number().int().positive().max(604800),
  distanceMeters: z.number().positive().max(1000000).nullable(),
});

export const maxFitActivityBytes = 10 * 1024 * 1024;

export async function parseFitActivity(bytes: ArrayBuffer) {
  if (bytes.byteLength === 0 || bytes.byteLength > maxFitActivityBytes) {
    throw new Error("Choose a FIT activity file up to 10 MB.");
  }

  const parser = new FitParser({ force: false, strict: true });
  let decoded: Awaited<ReturnType<typeof parser.parseAsync>>;
  try {
    decoded = await parser.parseAsync(bytes);
  } catch {
    throw new Error("This FIT file is damaged or cannot be read.");
  }

  if (
    decoded.file_ids?.length !== 1 ||
    decoded.file_ids[0].type !== "activity"
  ) {
    throw new Error(
      "Choose a recorded FIT activity. Workout and course files are separate.",
    );
  }

  const sessions = decoded.messages?.session;
  if (sessions?.length !== 1) {
    throw new Error("The FIT file must contain exactly one activity session.");
  }
  const session = sessions[0];
  const sport =
    session.sport === "running"
      ? "run"
      : session.sport === "cycling"
        ? "bike"
        : session.sport === "swimming"
          ? "swim"
          : null;
  if (!sport) throw new Error("This FIT activity sport is unsupported.");
  if (
    !(session.start_time instanceof Date) ||
    !Number.isFinite(session.start_time.getTime())
  ) {
    throw new Error("The FIT activity has no valid recorded start time.");
  }
  const duration = session.total_elapsed_time;
  if (
    typeof duration !== "number" ||
    !Number.isFinite(duration) ||
    duration <= 0 ||
    duration > 604800
  ) {
    throw new Error("The FIT activity has no valid recorded elapsed time.");
  }
  const distance = session.total_distance;
  const summary = summarySchema.safeParse({
    sport,
    startedAt: session.start_time.toISOString(),
    elapsedSeconds: Math.round(duration),
    distanceMeters: distance === undefined || distance === 0 ? null : distance,
  });
  if (!summary.success)
    throw new Error("The FIT activity summary is outside the supported range.");
  return summary.data;
}
