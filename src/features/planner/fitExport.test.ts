import FitParser from "fit-file-parser";
import { encodeWorkoutFit } from "./fitExport";
import { SessionRow } from "./schema";

const session: SessionRow = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Easy run",
  sport: "run",
  scheduled_date: "2027-01-03",
  scheduled_time: null,
  time_zone: "Etc/UTC",
  status: "planned",
  workout_steps: [
    {
      id: "warmup",
      label: "Warm up",
      instruction: "Keep an easy effort",
      durationMinutes: 12,
    },
    {
      id: "main",
      label: "Steady",
      instruction: "Run comfortably",
      distanceMeters: 5000,
    },
  ],
};

it("round trips a workout through FIT with sport, duration, distance, labels and notes", async () => {
  const createdAt = new Date("2027-01-01T01:02:03Z");
  const bytes = encodeWorkoutFit(session, createdAt);
  const parser = new FitParser({ force: false, strict: true });
  const decoded = await parser.parseAsync(bytes.slice().buffer as ArrayBuffer);
  expect(decoded.file_ids?.[0]).toMatchObject({
    type: "workout",
    manufacturer: "development",
    serial_number: expect.any(Number),
    time_created: createdAt,
  });
  expect(Number(decoded.file_ids?.[0]?.serial_number)).toBeGreaterThan(0);
  expect(decoded.workout).toMatchObject({
    sport: "running",
    wkt_name: "Easy run",
    num_valid_steps: 2,
  });
  expect(decoded.messages?.workout_step).toHaveLength(2);
  expect(decoded.messages?.workout_step?.[0]).toMatchObject({
    wkt_step_name: "Warm up",
    duration_type: "time",
    duration_value: 720000,
    target_type: "open",
    notes: "Keep an easy effort",
  });
  expect(decoded.messages?.workout_step?.[1]).toMatchObject({
    duration_type: "distance",
    duration_value: 500000,
    target_type: "open",
    notes: "Run comfortably",
  });
});

it("accepts roundoff for representable distances and rejects real sub-centimeter data", async () => {
  const precise = {
    ...session,
    workout_steps: [{ ...session.workout_steps[1], distanceMeters: 1.15 }],
  };
  const bytes = encodeWorkoutFit(precise);
  const parser = new FitParser({ force: false, strict: true });
  const decoded = await parser.parseAsync(bytes.slice().buffer as ArrayBuffer);
  expect(decoded.messages?.workout_step?.[0]?.duration_value).toBe(115);
  expect(() =>
    encodeWorkoutFit({
      ...precise,
      workout_steps: [{ ...precise.workout_steps[0], distanceMeters: 1.151 }],
    }),
  ).toThrow("FIT format's safe range");
});

it("rejects unsupported step shapes with an actionable message", () => {
  expect(() =>
    encodeWorkoutFit({
      ...session,
      workout_steps: [
        { ...session.workout_steps[0], repeats: 3, restSeconds: 20 },
      ],
    }),
  ).toThrow("includes recovery time");
  expect(() =>
    encodeWorkoutFit({
      ...session,
      workout_steps: [{ id: "x", label: "x", instruction: "x" }],
    }),
  ).toThrow("exactly one explicit duration or distance");
  expect(() => encodeWorkoutFit({ ...session, sport: "swim" })).toThrow(
    "only run and bike",
  );
});

it("expands rest-free repeats and rejects a workout with too many encoded steps", async () => {
  const repeated = {
    ...session,
    workout_steps: [
      { ...session.workout_steps[1], repeats: 3, restSeconds: 0 },
    ],
  };
  const bytes = encodeWorkoutFit(repeated);
  const parser = new FitParser({ force: false, strict: true });
  const decoded = await parser.parseAsync(bytes.slice().buffer as ArrayBuffer);
  expect(decoded.workout?.num_valid_steps).toBe(3);
  expect(
    decoded.messages?.workout_step?.map(({ duration_value, target_type }) => [
      duration_value,
      target_type,
    ]),
  ).toEqual(Array.from({ length: 3 }, () => [500000, "open"]));
  expect(() =>
    encodeWorkoutFit({
      ...repeated,
      workout_steps: [{ ...repeated.workout_steps[0], repeats: 51 }],
    }),
  ).toThrow("50 encoded steps");
});
