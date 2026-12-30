import { z } from "zod";

const dailyMinutesSchema = z.number().int().min(0).max(1440).nullable();

export const weeklyTrainingMinutesSchema = z
  .tuple([
    dailyMinutesSchema,
    dailyMinutesSchema,
    dailyMinutesSchema,
    dailyMinutesSchema,
    dailyMinutesSchema,
    dailyMinutesSchema,
    dailyMinutesSchema,
  ])
  .readonly();

export type WeeklyTrainingMinutes = z.infer<typeof weeklyTrainingMinutesSchema>;
