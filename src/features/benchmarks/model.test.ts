import {
  benchmarkInputSchema,
  referenceForBenchmark,
  TrainingBenchmark,
} from "./model";

const run = (
  overrides: Partial<Extract<TrainingBenchmark, { kind: "run" }>> = {},
): TrainingBenchmark => ({
  id: "93000000-0000-4000-8000-000000000001",
  createdAt: "2027-01-05T10:00:00Z",
  kind: "run",
  observedOn: "2027-01-05",
  distanceMeters: 5000,
  elapsedSeconds: 1500,
  ...overrides,
});
const swim = (): Extract<TrainingBenchmark, { kind: "swim" }> => ({
  id: "93000000-0000-4000-8000-000000000002",
  createdAt: "2027-01-05T10:00:00Z",
  kind: "swim",
  observedOn: "2027-01-05",
  distanceMeters: 1500,
  elapsedSeconds: 1800,
  poolLengthMeters: 25,
});
const bike = (): Extract<TrainingBenchmark, { kind: "bike" }> => ({
  id: "93000000-0000-4000-8000-000000000003",
  createdAt: "2027-01-05T10:00:00Z",
  kind: "bike",
  observedOn: "2027-01-05",
  ftpWatts: 220,
});
const runInput = {
  kind: "run" as const,
  observedOn: "2027-01-05",
  distanceMeters: 5000,
  elapsedSeconds: 1500,
};

describe("benchmark inputs", () => {
  it("accepts measured run/swim results and athlete-entered tested FTP", () => {
    expect(benchmarkInputSchema.safeParse(runInput).success).toBe(true);
    expect(
      benchmarkInputSchema.safeParse({
        kind: "swim",
        observedOn: "2027-01-05",
        distanceMeters: 1500,
        elapsedSeconds: 1800,
        poolLengthMeters: 25,
      }).success,
    ).toBe(true);
    expect(
      benchmarkInputSchema.safeParse({
        kind: "bike",
        observedOn: "2027-01-05",
        ftpWatts: 220,
      }).success,
    ).toBe(true);
  });

  it("rejects invalid or unsupported benchmark values", () => {
    expect(
      benchmarkInputSchema.safeParse({ ...runInput, distanceMeters: 0 })
        .success,
    ).toBe(false);
    expect(
      benchmarkInputSchema.safeParse({ ...runInput, elapsedSeconds: 1.5 })
        .success,
    ).toBe(false);
    expect(
      benchmarkInputSchema.safeParse({
        kind: "swim",
        observedOn: "2027-01-05",
        distanceMeters: 1510,
        elapsedSeconds: 1800,
        poolLengthMeters: 25,
      }).success,
    ).toBe(false);
    expect(
      benchmarkInputSchema.safeParse({
        kind: "bike",
        observedOn: "2027-01-05",
        ftpWatts: 0,
      }).success,
    ).toBe(false);
  });
});

describe("referenceForBenchmark", () => {
  it("converts run pace to nearest whole seconds per km", () => {
    expect(referenceForBenchmark(run(), "2027-01-05")).toEqual({
      status: "reference",
      unit: "seconds-per-km",
      value: 300,
      benchmarkId: run().id,
      version: 1,
    });
  });

  it("converts swim pace to seconds per 100 meters and keeps FTP in watts", () => {
    expect(referenceForBenchmark(swim(), "2027-01-05")).toMatchObject({
      unit: "seconds-per-100m",
      value: 120,
    });
    expect(referenceForBenchmark(bike(), "2027-01-05")).toMatchObject({
      unit: "watts",
      value: 220,
    });
  });

  it("does not manufacture a one-second swim pace when rounding would yield zero", () => {
    expect(
      referenceForBenchmark(
        { ...swim(), distanceMeters: 20_000, elapsedSeconds: 30 },
        "2027-01-05",
      ),
    ).toEqual({ status: "unavailable", version: 1 });
  });

  it("treats the 42nd local calendar day as fresh and older entries as stale", () => {
    expect(
      referenceForBenchmark(run({ observedOn: "2026-11-24" }), "2027-01-05")
        .status,
    ).toBe("reference");
    expect(
      referenceForBenchmark(run({ observedOn: "2026-11-23" }), "2027-01-05"),
    ).toMatchObject({
      status: "stale",
      benchmarkId: run().id,
      version: 1,
    });
  });

  it("returns unavailable when no benchmark exists or the saved date is future in the current zone", () => {
    expect(referenceForBenchmark(null, "2027-01-05")).toEqual({
      status: "unavailable",
      version: 1,
    });
    expect(
      referenceForBenchmark(run({ observedOn: "2027-01-06" }), "2027-01-05"),
    ).toEqual({
      status: "unavailable",
      version: 1,
    });
  });
});
