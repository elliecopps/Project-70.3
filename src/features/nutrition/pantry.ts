import { z } from "zod";

export const storageLocations = ["pantry", "fridge", "freezer"] as const;
export const storageLocationSchema = z.enum(storageLocations);
// PostgREST can serialize PostgreSQL DATE as an offset-bearing midnight timestamp.
const pantryDateSchema = z
  .union([z.iso.date(), z.iso.datetime({ offset: true })])
  .transform((value) => value.slice(0, 10));
export const pantryItemSchema = z.object({
  id: z.uuid(),
  user_id: z.uuid(),
  name: z.string().trim().min(1).max(120),
  quantity_text: z.string().trim().max(80).nullable(),
  storage_location: storageLocationSchema,
  use_by_date: pantryDateSchema.nullable(),
  created_at: z.iso.datetime({ offset: true }),
  updated_at: z.iso.datetime({ offset: true }),
});
export const pantryItemInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter an item name.")
    .max(120, "Use 120 characters or fewer."),
  quantity_text: z
    .string()
    .trim()
    .max(80, "Use 80 characters or fewer.")
    .transform((v) => v || null),
  storage_location: storageLocationSchema,
  use_by_date: z
    .union([z.literal(""), z.iso.date()])
    .transform((v) => v || null),
});
export type PantryItem = z.infer<typeof pantryItemSchema>;
export type PantryItemInput = z.infer<typeof pantryItemInputSchema>;
