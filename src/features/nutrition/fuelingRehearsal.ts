import { z } from "zod";
import { fuelingSegmentSchema } from "./fueling";

const numericTextSchema = z
  .string()
  .max(40)
  .refine(
    (value) =>
      value.trim() === "" ||
      (/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim()) &&
        Number.isFinite(Number(value)) &&
        Number(value) >= 0),
    "Enter a non-negative number or leave this field blank.",
  );

export const fuelingItemDraftSchema = z.object({
  id: z.string().min(1).max(100),
  product: z.string().trim().min(1, "Enter a product name.").max(200),
  segment: fuelingSegmentSchema,
  labelGrams: numericTextSchema,
  labelSource: z.string().max(200),
  plannedTime: numericTextSchema,
  plannedServings: numericTextSchema,
  actualTime: numericTextSchema,
  consumedServings: numericTextSchema,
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
