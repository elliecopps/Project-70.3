import { z } from "zod";
import { timeZoneSchema } from "../account/model";
export const localDateSchema = z.iso.date();
export const localTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const sportSchema = z.enum(["swim", "bike", "run", "strength"]);
export const stepSchema = z
  .object({
    id: z.string().min(1).max(80),
    label: z.string().trim().min(1).max(160),
    instruction: z.string().trim().min(1).max(2000),
    distanceMeters: z.number().positive().max(1000000).optional(),
    durationMinutes: z.number().positive().max(10080).optional(),
    repeats: z.number().int().positive().max(1000).optional(),
    restSeconds: z.number().int().nonnegative().max(86400).optional(),
  })
  .strict();
export const stepsSchema = z
  .array(stepSchema)
  .min(1)
  .max(100)
  .refine(
    (steps) => new Set(steps.map((s) => s.id)).size === steps.length,
    "Workout step IDs must be unique.",
  );
export const workoutInputSchema = z
  .object({
    title: z.string().trim().min(1).max(160),
    sport: sportSchema,
    date: localDateSchema,
    // Older plan documents included a start time. Keep validating that field
    // while accepting those documents, but planned workouts are date-only.
    time: localTimeSchema.optional(),
    timeZone: timeZoneSchema,
    steps: stepsSchema,
  })
  .strict();
export const planImportSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    workouts: z.array(workoutInputSchema).min(1).max(366),
  })
  .strict();
export type WorkoutInput = z.infer<typeof workoutInputSchema>;
export type PlanImport = z.infer<typeof planImportSchema>;
export const sessionRowSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  sport: sportSchema,
  scheduled_date: localDateSchema,
  // Read old rows while clients roll forward; all current writes canonicalize
  // this retired field to null, and the forward migration clears stored rows.
  scheduled_time: z.string().nullable(),
  time_zone: timeZoneSchema,
  status: z.enum(["planned", "skipped"]),
  workout_steps: stepsSchema,
});
export type SessionRow = z.infer<typeof sessionRowSchema>;
export const goalSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(120),
  race_date: localDateSchema,
  distance_label: z.string().trim().min(1).max(80),
});
export type Goal = z.infer<typeof goalSchema>;
export function todayInZone(zone: string, now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (name: string) => parts.find((p) => p.type === name)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}
export function shiftDate(date: string, days: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + days * 86400000)
    .toISOString()
    .slice(0, 10);
}
export function mondayOf(date: string): string {
  return shiftDate(
    date,
    -((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7),
  );
}
export function parsePlan(text: string): PlanImport {
  if (text.length > 1000000) throw new Error("Plan too large");
  return planImportSchema.parse(JSON.parse(text));
}
