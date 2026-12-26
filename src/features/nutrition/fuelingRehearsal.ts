import { z } from "zod";
import { fuelingSegmentSchema } from "./fueling";

export const fuelingItemDraftSchema = z.object({
  id: z.string().min(1).max(100),
  product: z.string().max(200),
  segment: fuelingSegmentSchema,
  labelGrams: z.string().max(40),
  labelSource: z.string().max(200),
  plannedTime: z.string().max(40),
  plannedServings: z.string().max(40),
  actualTime: z.string().max(40),
  consumedServings: z.string().max(40),
});

export const fuelingRehearsalItemsSchema = z
  .array(fuelingItemDraftSchema)
  .max(100);
export type FuelingItemDraft = z.infer<typeof fuelingItemDraftSchema>;

export const savedFuelingRehearsalSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  items: fuelingRehearsalItemsSchema,
  updated_at: z.string().datetime({ offset: true }),
});
export type SavedFuelingRehearsal = z.infer<typeof savedFuelingRehearsalSchema>;
