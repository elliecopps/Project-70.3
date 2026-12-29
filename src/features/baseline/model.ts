import { z } from "zod";

export const sports = ["swim", "bike", "run", "strength"] as const;
const sportSchema = z.enum(sports);
const eventSchema = z.enum([
  "run_5k",
  "run_10k",
  "run_half",
  "run_marathon",
  "tri_sprint",
  "tri_olympic",
  "tri_70_3",
]);
const recentTrainingSchema = z
  .partialRecord(
    sportSchema,
    z
      .object({
        sessions: z.number().int().min(0).max(100).optional(),
        minutes: z.number().int().min(0).max(10_080).optional(),
        distanceMeters: z.number().int().min(0).max(2_000_000).optional(),
        longestMinutes: z.number().int().min(0).max(1_440).optional(),
      })
      .strict(),
  )
  .optional()
  .default({});

export const baselineInputSchema = z
  .object({
    source: z.enum(["existing_plan", "guided"]),
    planId: z.uuid().nullable(),
    discipline: z.enum(["running", "triathlon"]),
    event: eventSchema.nullable(),
    experience: z.enum(["new", "returning", "experienced"]).nullable(),
    recentTraining: recentTrainingSchema,
    authoringSports: z
      .array(sportSchema)
      .max(sports.length)
      .refine(
        (items) => new Set(items).size === items.length,
        "Sports must be unique.",
      )
      .default([]),
  })
  .strict()
  .superRefine((value, ctx) => {
    if ((value.source === "existing_plan") !== (value.planId !== null))
      ctx.addIssue({
        code: "custom",
        path: ["planId"],
        message:
          "Choose a plan for an existing-plan baseline; guided baselines cannot reference a plan.",
      });
    const runEvent = value.event?.startsWith("run_") ?? false;
    if (value.event !== null && runEvent !== (value.discipline === "running"))
      ctx.addIssue({
        code: "custom",
        path: ["event"],
        message: "Choose an event compatible with the selected discipline.",
      });
  });
export type BaselineInput = z.input<typeof baselineInputSchema>;
export type Baseline = z.output<typeof baselineInputSchema> & {
  revision: number;
};
