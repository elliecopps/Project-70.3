import { z } from "zod";

export const fuelingSegmentSchema = z.enum([
  "bike",
  "transition",
  "run",
  "recovery",
]);

export const fuelingItemSchema = z.object({
  id: z.string().min(1),
  product: z.string().trim().min(1),
  segment: fuelingSegmentSchema,
  plannedTimeMinutes: z.number().finite().nonnegative(),
  plannedServings: z.number().finite().nonnegative().nullable(),
  labelGramsPerServing: z.number().finite().nonnegative().nullable(),
  labelSource: z.string().trim().min(1).nullable(),
  actualTimeMinutes: z.number().finite().nonnegative().nullable(),
  consumedServings: z.number().finite().nonnegative().nullable(),
});
export type FuelingItem = z.infer<typeof fuelingItemSchema>;
export type FuelingSegment = z.infer<typeof fuelingSegmentSchema>;

export type FuelingEstimate = {
  plannedKnownGrams: number;
  consumedKnownGrams: number;
  plannedUnknownItems: number;
  consumedUnknownItems: number;
};

export function calculateFuelingEstimate(
  items: readonly FuelingItem[],
): FuelingEstimate {
  return items.reduce<FuelingEstimate>(
    (total, item) => {
      const grams = item.labelGramsPerServing;
      const hasVerifiedLabel = grams !== null && item.labelSource !== null;
      const plannedUnknown =
        item.plannedServings === null ||
        (!hasVerifiedLabel && item.plannedServings > 0)
          ? 1
          : 0;
      const consumedUnknown =
        item.consumedServings === null ||
        (!hasVerifiedLabel && item.consumedServings > 0)
          ? 1
          : 0;
      return {
        plannedKnownGrams:
          total.plannedKnownGrams +
          (hasVerifiedLabel && grams !== null && item.plannedServings !== null
            ? item.plannedServings * grams
            : 0),
        consumedKnownGrams:
          total.consumedKnownGrams +
          (hasVerifiedLabel && grams !== null && item.consumedServings !== null
            ? item.consumedServings * grams
            : 0),
        plannedUnknownItems: total.plannedUnknownItems + plannedUnknown,
        consumedUnknownItems: total.consumedUnknownItems + consumedUnknown,
      };
    },
    {
      plannedKnownGrams: 0,
      consumedKnownGrams: 0,
      plannedUnknownItems: 0,
      consumedUnknownItems: 0,
    },
  );
}

export const fuelingRehearsalExample: FuelingItem[] = [
  {
    id: "drink-bike",
    product: "Carbohydrate drink",
    segment: "bike",
    plannedTimeMinutes: 30,
    plannedServings: 2,
    labelGramsPerServing: 20,
    labelSource: "Fictional package label: 20 g per serving",
    actualTimeMinutes: 30,
    consumedServings: 1,
  },
  {
    id: "gel-run",
    product: "Gel",
    segment: "run",
    plannedTimeMinutes: 20,
    plannedServings: 1,
    labelGramsPerServing: 25,
    labelSource: "Fictional package label: 25 g per gel",
    actualTimeMinutes: null,
    consumedServings: 0,
  },
];
