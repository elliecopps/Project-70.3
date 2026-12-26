import { z } from "zod";
import { fuelingSegmentSchema } from "./fueling";

const storedText = (max: number) =>
  z
    .string()
    .refine(
      (text) => Array.from(text).length <= max,
      `Use at most ${max} characters.`,
    );
const storedNumericTextSchema = storedText(40);

export const numericTextSchema = storedNumericTextSchema.refine(
  (value) =>
    value.trim() === "" ||
    (/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim()) &&
      Number.isFinite(Number(value)) &&
      Number(value) >= 0),
  "Enter a non-negative number or leave this field blank.",
);

export const fuelingItemDraftSchema = z.object({
  id: storedText(100).refine((text) => text.length > 0),
  product: storedText(200).refine((text) => text.length > 0),
  segment: fuelingSegmentSchema,
  labelGrams: storedNumericTextSchema,
  labelSource: storedText(200),
  plannedTime: storedNumericTextSchema,
  plannedServings: storedNumericTextSchema,
  actualTime: storedNumericTextSchema,
  consumedServings: storedNumericTextSchema,
});

export const fuelingRehearsalItemsSchema = z
  .array(fuelingItemDraftSchema)
  .max(100);
export const fuelingRehearsalSaveSchema = z
  .array(
    fuelingItemDraftSchema.extend({
      product: fuelingItemDraftSchema.shape.product.refine(
        (value) => value.trim() !== "",
        "Enter a product name.",
      ),
      labelGrams: numericTextSchema,
      plannedTime: numericTextSchema,
      plannedServings: numericTextSchema,
      actualTime: numericTextSchema,
      consumedServings: numericTextSchema,
    }),
  )
  .max(100);
export type FuelingItemDraft = z.infer<typeof fuelingItemDraftSchema>;

export const savedFuelingRehearsalSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  items: fuelingRehearsalItemsSchema,
  updated_at: z.string().datetime({ offset: true }),
});
export type SavedFuelingRehearsal = z.infer<typeof savedFuelingRehearsalSchema>;
