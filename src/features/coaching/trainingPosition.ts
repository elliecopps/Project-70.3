import { z } from "zod";

export const trainingPhaseSchema = z.enum([
  "base",
  "build",
  "race_specific",
  "taper",
  "recovery",
]);

export const localDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value
    );
  }, "Enter a valid calendar date.");

export const trainingPositionInputSchema = z.object({
  phase: trainingPhaseSchema,
  anchor_date: localDateSchema.refine((value) => {
    const day = new Date(`${value}T00:00:00.000Z`).getUTCDay();
    return day === 1;
  }, "Choose a Monday as the week anchor."),
  anchor_week_number: z.number().int().min(1).max(260),
});

export const trainingPositionSchema = trainingPositionInputSchema.extend({
  training_plan_id: z.uuid(),
  user_id: z.uuid(),
  provenance: z.literal("athlete_confirmed"),
  updated_at: z.iso.datetime({ offset: true }),
});

export type TrainingPhase = z.infer<typeof trainingPhaseSchema>;
export type TrainingPositionInput = z.infer<typeof trainingPositionInputSchema>;
export type TrainingPosition = z.infer<typeof trainingPositionSchema>;

function dateOrdinal(value: string) {
  return (
    Date.parse(`${localDateSchema.parse(value)}T00:00:00.000Z`) / 86_400_000
  );
}

export function weekNumberAt(
  position: TrainingPositionInput,
  localDate: string,
) {
  const dayOffset = dateOrdinal(localDate) - dateOrdinal(position.anchor_date);
  return position.anchor_week_number + Math.floor(dayOffset / 7);
}

export function localToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export const phaseLabels: Record<TrainingPhase, string> = {
  base: "Base",
  build: "Build",
  race_specific: "Race specific",
  taper: "Taper",
  recovery: "Recovery",
};
