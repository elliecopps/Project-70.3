import { z } from "zod";
import { availabilitySchema, weekdays } from "../availability/model";
import { baselineInputSchema, Baseline } from "../baseline/model";
import { timeZoneSchema } from "../account/model";
import {
  localDateSchema,
  shiftDate as shift,
  mondayOf as weekMonday,
  sportSchema,
} from "../planner/schema";
import {
  trainingPhaseSchema,
  trainingPositionSchema,
  weekNumberAt,
} from "../coaching/trainingPosition";

export const initialPlanWeekSchema = z.object({
  number: z.number().int().positive().nullable(),
  startDate: localDateSchema,
  endDate: localDateSchema,
});

export const initialPlanWorkoutSchema = z.object({
  id: z.uuid(),
  title: z.string().trim().min(1).max(160),
  sport: sportSchema,
  scheduled_date: localDateSchema,
  status: z.enum(["planned", "skipped"]),
  training_plan_id: z.uuid(),
});
export type InitialPlanWorkout = z.infer<typeof initialPlanWorkoutSchema>;

export const linkedPlanSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1).max(120),
  version: z.number().int().positive(),
  status: z.enum(["active", "archived", "draft"]),
});
export type LinkedPlan = z.infer<typeof linkedPlanSchema>;

export const initialPlanReviewSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("missing_baseline") }),
  z.object({
    kind: z.literal("guided"),
    baseline: baselineInputSchema,
    baselineUpdatedAt: z.iso.datetime({ offset: true }).nullable(),
    goal: z
      .object({
        name: z.string().trim().min(1).max(120),
        race_date: localDateSchema,
        distance_label: z.string().trim().min(1).max(80),
      })
      .nullable(),
    availabilitySummary: z.string().nullable(),
    missingInformation: z.array(z.string()),
  }),
  z.object({
    kind: z.literal("existing_plan"),
    baseline: baselineInputSchema,
    baselineUpdatedAt: z.iso.datetime({ offset: true }).nullable(),
    plan: linkedPlanSchema.nullable(),
    linkState: z.enum(["ready", "missing", "archived", "not_active"]),
    positionState: z.enum(["ready", "missing"]),
    phase: trainingPhaseSchema.nullable(),
    currentWeek: initialPlanWeekSchema.nullable(),
    nextWeek: initialPlanWeekSchema.nullable(),
    workouts: z.object({
      current: z.array(initialPlanWorkoutSchema),
      next: z.array(initialPlanWorkoutSchema),
    }),
    missingInformation: z.array(z.string()),
  }),
]);
export type InitialPlanReview = z.infer<typeof initialPlanReviewSchema>;

export function calendarWeek(
  startDate: string,
  anchor?: {
    phase: z.infer<typeof trainingPhaseSchema>;
    anchor_date: string;
    anchor_week_number: number;
  },
) {
  const start = localDateSchema.parse(startDate);
  const number = anchor ? weekNumberAt(anchor, start) : null;
  return initialPlanWeekSchema.parse({
    number,
    startDate: start,
    endDate: shift(start, 6),
  });
}

export function resolveReviewWeeks(
  today: string,
  position: {
    phase: z.infer<typeof trainingPhaseSchema>;
    anchor_date: string;
    anchor_week_number: number;
  },
) {
  const start = weekMonday(localDateSchema.parse(today));
  const currentWeek = calendarWeek(start, position);
  const nextWeek = calendarWeek(shift(start, 7), position);
  return { phase: position.phase, currentWeek, nextWeek };
}

export function guidedMissingInformation(
  baseline: Baseline,
  goal: { name: string; race_date: string; distance_label: string } | null,
  hasAvailability: boolean,
) {
  const missing: string[] = [];
  if (baseline.event === null) missing.push("training event");
  if (baseline.experience === null) missing.push("training experience");
  if (!goal) missing.push("race goal and date");
  if (!hasAvailability)
    missing.push("recurring training access or travel details");
  const requiredSports =
    baseline.discipline === "running"
      ? (["run"] as const)
      : (["swim", "bike", "run"] as const);
  for (const sport of requiredSports) {
    const measures = baseline.recentTraining[sport];
    if (!measures || Object.keys(measures).length === 0)
      missing.push(`recent ${sport} training measures`);
  }
  return missing;
}

export function summarizeAvailability(
  value: z.infer<typeof availabilitySchema> | null,
) {
  if (!value) return null;
  const parts: string[] = [];
  if (value.pool_weekdays !== null)
    parts.push(
      value.pool_weekdays.length
        ? `Pool access: ${value.pool_weekdays.map((day) => weekdays[day - 1]).join(", ")}`
        : "Pool access: no usual weekdays recorded",
    );
  if (value.work_trip_pool_access !== null)
    parts.push(
      `Pool access during work trips: ${value.work_trip_pool_access ? "yes" : "no"}`,
    );
  if (value.work_trip_bike_access !== null)
    parts.push(
      `Bike access during work trips: ${value.work_trip_bike_access ? "yes" : "no"}`,
    );
  if (value.protected_rest_weekdays !== null)
    parts.push(
      `Protected rest weekdays: ${value.protected_rest_weekdays.map((day) => weekdays[day - 1]).join(", ") || "none"}`,
    );
  if (value.hard_workout_spacing_days !== null)
    parts.push(
      `Hard workout spacing preference: ${value.hard_workout_spacing_days} days`,
    );
  return parts.length ? parts.join(" · ") : null;
}

export function validateReviewInputs(ownerId: string, timeZone: string) {
  return {
    ownerId: z.uuid().parse(ownerId),
    timeZone: timeZoneSchema.parse(timeZone),
  };
}

export function parsePosition(value: unknown) {
  return trainingPositionSchema.safeParse(value);
}
