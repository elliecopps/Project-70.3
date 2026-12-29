import { baselineInputSchema, sports } from "./model";

const valid = {
  source: "guided" as const,
  planId: null,
  discipline: "running" as const,
  event: "run_10k" as const,
  experience: "returning" as const,
  recentTraining: { run: { sessions: 0, minutes: 0 } },
  authoringSports: ["run" as const],
};

describe("baseline input", () => {
  it("accepts explicit zero values and omitted unknown metrics", () => {
    expect(baselineInputSchema.parse(valid).recentTraining.run).toEqual({
      sessions: 0,
      minutes: 0,
    });
    expect(
      baselineInputSchema.parse({ ...valid, recentTraining: {} })
        .recentTraining,
    ).toEqual({});
    expect(
      baselineInputSchema.parse({
        ...valid,
        recentTraining: { bike: { distanceMeters: 200_000 } },
      }).recentTraining.bike?.distanceMeters,
    ).toBe(200_000);
  });
  it("requires a matching plan reference and compatible event", () => {
    expect(
      baselineInputSchema.safeParse({
        ...valid,
        source: "existing_plan",
        planId: null,
      }).success,
    ).toBe(false);
    expect(
      baselineInputSchema.safeParse({ ...valid, discipline: "triathlon" })
        .success,
    ).toBe(false);
  });
  it("rejects out of range, duplicate, and unknown fields", () => {
    expect(
      baselineInputSchema.safeParse({
        ...valid,
        recentTraining: { run: { minutes: 10_081 } },
      }).success,
    ).toBe(false);
    expect(
      baselineInputSchema.safeParse({
        ...valid,
        authoringSports: ["run", "run"],
      }).success,
    ).toBe(false);
    expect(
      baselineInputSchema.safeParse({ ...valid, extra: true }).success,
    ).toBe(false);
  });
  it("exports the supported sport set", () =>
    expect(sports).toEqual(["swim", "bike", "run", "strength"]));
});
