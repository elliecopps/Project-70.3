import { trainingPositionInputSchema, weekNumberAt } from "./trainingPosition";

const anchor = {
  phase: "build" as const,
  anchor_date: "2027-01-04",
  anchor_week_number: 8,
};

it("derives week offsets by local calendar dates across a year boundary", () => {
  expect(weekNumberAt(anchor, "2027-01-10")).toBe(8);
  expect(weekNumberAt(anchor, "2027-01-11")).toBe(9);
  expect(weekNumberAt(anchor, "2026-12-28")).toBe(7);
});

it("requires an explicit valid Monday anchor and positive week number", () => {
  expect(trainingPositionInputSchema.safeParse(anchor).success).toBe(true);
  expect(
    trainingPositionInputSchema.safeParse({
      ...anchor,
      anchor_date: "2027-01-05",
    }).success,
  ).toBe(false);
  expect(
    trainingPositionInputSchema.safeParse({ ...anchor, anchor_week_number: 0 })
      .success,
  ).toBe(false);
});

it("returns no week for a date before week one", () => {
  expect(
    weekNumberAt(
      {
        phase: "base",
        anchor_date: "2027-03-08",
        anchor_week_number: 1,
      },
      "2027-03-07",
    ),
  ).toBeNull();
});
