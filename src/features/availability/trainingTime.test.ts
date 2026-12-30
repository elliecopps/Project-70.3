import { weeklyTrainingMinutesSchema } from "./trainingTime";

describe("weeklyTrainingMinutesSchema", () => {
  it("accepts seven Monday through Sunday values including zero and unknown", () => {
    expect(
      weeklyTrainingMinutesSchema.parse([0, 7, null, 30, 60, 120, 1440]),
    ).toEqual([0, 7, null, 30, 60, 120, 1440]);
  });

  it("accepts null to represent no weekly value", () => {
    expect(weeklyTrainingMinutesSchema.nullable().parse(null)).toBeNull();
  });

  it.each(["", "7", -1, 1441, 7.5, NaN])(
    "rejects invalid daily value %p",
    (value) => {
      expect(
        weeklyTrainingMinutesSchema.safeParse([
          value,
          null,
          null,
          null,
          null,
          null,
          null,
        ]).success,
      ).toBe(false);
    },
  );

  it("requires exactly seven ordered weekday slots", () => {
    expect(
      weeklyTrainingMinutesSchema.safeParse([0, 1, 2, 3, 4, 5]).success,
    ).toBe(false);
    expect(
      weeklyTrainingMinutesSchema.safeParse([0, 1, 2, 3, 4, 5, 6, 7]).success,
    ).toBe(false);
  });
});
