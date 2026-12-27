import { emptyAvailability, type WorkTrip } from "../availability/model";
import {
  simulateWeek,
  type WeekSimulationInput,
  type WeekSimulationWorkout,
} from "./weekSimulation";

const timeZone = "America/Los_Angeles";
const monday = "2027-03-08";
const tuesday = "2027-03-09";
const wednesday = "2027-03-10";
const friday = "2027-03-12";
const saturday = "2027-03-13";

const trip: WorkTrip = {
  id: "00000000-0000-4000-8000-000000000001",
  starts_on: tuesday,
  ends_on: "2027-03-11",
  pool_access: false,
  bike_access: false,
};
const slot = (date: string, time = "07:00") => ({ date, time });

function workout(
  id: string,
  sport: WeekSimulationWorkout["sport"],
  date: string,
  extra: Partial<WeekSimulationWorkout> = {},
): WeekSimulationWorkout {
  return {
    id,
    sport,
    scheduled_date: date,
    scheduled_time: "07:00:00",
    time_zone: timeZone,
    outcome: "planned",
    priority: 1,
    hard: false,
    fixed: false,
    ...extra,
  };
}

const base: WeekSimulationInput = {
  sourcePlanId: "plan-a",
  sourceVersion: 3,
  activePlanId: "plan-a",
  activeVersion: 3,
  weekStart: monday,
  weekNumber: 8,
  asOfDate: "2027-03-07",
  timeZone,
  phase: "build",
  availability: { ...emptyAvailability, pool_weekdays: [1, 6] },
  trips: [trip],
  recoveryHardDaySpacing: 1,
  safetyHold: false,
  eligible: {
    bike: [slot(tuesday), slot(monday)],
    run: [slot(friday, "08:00:15.123456")],
    swim: [slot(saturday)],
  },
  workouts: [
    workout("bike", "bike", tuesday, { priority: 10 }),
    workout("run", "run", friday, {
      fixed: true,
      hard: true,
      scheduled_time: "08:00:15.123456",
    }),
    workout("swim", "swim", saturday),
    workout("missed-swim", "swim", "2027-03-06", { outcome: "missed" }),
  ],
};

it("rehearses week eight, avoids travel, and preserves the fixed athlete-authored run", () => {
  const result = simulateWeek(base);
  expect(result).toMatchObject({
    status: "ready",
    sourcePlanId: "plan-a",
    sourceVersion: 3,
    phase: "build",
    weekStart: monday,
    weekNumber: 8,
    historicalIds: ["missed-swim"],
    issues: [],
  });
  expect(result.placements).toEqual([
    {
      workoutId: "run",
      date: friday,
      time: "08:00:15.123456",
      reason: "fixed",
    },
    { workoutId: "bike", date: monday, time: "07:00", reason: "moved" },
    { workoutId: "swim", date: saturday, time: "07:00:00", reason: "kept" },
  ]);
});

it("requests an outcome for an earlier unlogged workout without rescheduling it", () => {
  const result = simulateWeek({
    ...base,
    workouts: [workout("unknown", "swim", "2027-03-06"), ...base.workouts],
  });
  expect(result).toMatchObject({
    status: "defer",
    issues: [
      {
        workoutId: "unknown",
        question: expect.stringMatching(/completed, missed, or skipped/),
      },
    ],
  });
  expect(result.placements.some((item) => item.workoutId === "unknown")).toBe(
    false,
  );
});

it("pauses with no placements on a safety hold or stale version", () => {
  expect(simulateWeek({ ...base, activeVersion: 4 })).toMatchObject({
    status: "defer",
    placements: [],
    issues: [{ reason: expect.stringMatching(/active plan/) }],
  });
  expect(simulateWeek({ ...base, safetyHold: true })).toMatchObject({
    status: "defer",
    placements: [],
    issues: [{ reason: expect.stringMatching(/safety hold/) }],
  });
});

it("flags fixed travel and colliding starts without moving protected sessions", () => {
  const result = simulateWeek({
    ...base,
    workouts: [
      workout("bike", "bike", tuesday, { fixed: true }),
      workout("run", "run", tuesday, { fixed: true, scheduled_time: "07:00" }),
    ],
    eligible: { bike: [slot(tuesday)], run: [slot(tuesday)] },
  });
  expect(result.status).toBe("defer");
  expect(result.issues.map(({ reason }) => reason)).toEqual([
    expect.stringMatching(/equipment access/),
    expect.stringMatching(/share a start time/),
  ]);
  expect(result.placements.map(({ reason }) => reason)).toEqual([
    "fixed",
    "fixed",
  ]);
});

it("checks recovery against fixed workouts, actual dates, and moved workouts", () => {
  const previous = workout("previous", "run", "2027-03-06", {
    hard: true,
    outcome: "completed",
    completedDate: "2027-03-07",
  });
  const hard = [
    workout("bike", "bike", tuesday, { hard: true, priority: 3 }),
    workout("run", "run", friday, { hard: true }),
  ];
  const result = simulateWeek({
    ...base,
    workouts: [previous, ...hard],
    eligible: {
      bike: [slot(monday), slot(friday)],
      run: [slot(saturday), slot(monday)],
    },
  });
  expect(result.placements).toEqual([
    { workoutId: "bike", date: friday, time: "07:00", reason: "moved" },
  ]);
  expect(result.issues[0]?.workoutId).toBe("run");

  const fixed = simulateWeek({
    ...base,
    workouts: [
      previous,
      workout("run", "run", monday, { hard: true, fixed: true }),
    ],
    eligible: { run: [slot(monday)] },
  });
  expect(fixed.issues[0]?.reason).toMatch(/recovery spacing/);
});

it("uses saved recovery spacing and preserves protected rest weekdays", () => {
  const hardWorkouts = [
    workout("hard-a", "bike", tuesday, { hard: true }),
    workout("hard-b", "run", "2027-03-11", { hard: true }),
  ];
  const spacing = simulateWeek({
    ...base,
    recoveryHardDaySpacing: null,
    availability: {
      ...emptyAvailability,
      hard_workout_spacing_days: 2,
    },
    workouts: hardWorkouts,
    eligible: {
      "hard-a": [slot(tuesday), slot(monday)],
      "hard-b": [slot("2027-03-10"), slot(friday)],
    },
  });
  expect(spacing.placements.map(({ date }) => date)).toEqual([monday, friday]);

  const restDay = simulateWeek({
    ...base,
    availability: {
      ...emptyAvailability,
      protected_rest_weekdays: [1],
    },
    workouts: [workout("run", "run", monday)],
    eligible: { run: [slot(monday), slot(tuesday)] },
  });
  expect(restDay.placements).toEqual([
    { workoutId: "run", date: tuesday, time: "07:00", reason: "moved" },
  ]);

  const protectedOnly = simulateWeek({
    ...base,
    availability: {
      ...emptyAvailability,
      protected_rest_weekdays: [1],
    },
    workouts: [workout("run", "run", monday)],
    eligible: { run: [slot(monday)] },
  });
  expect(protectedOnly.issues[0]?.reason).toMatch(/protected rest weekdays/);
});

it("treats zero spacing as no required full day between hard workouts", () => {
  const date = "2027-03-09";
  const result = simulateWeek({
    ...base,
    recoveryHardDaySpacing: null,
    availability: {
      ...emptyAvailability,
      hard_workout_spacing_days: 0,
    },
    workouts: [
      workout("hard-a", "run", date, { hard: true, fixed: true }),
      workout("hard-b", "run", date, {
        hard: true,
        fixed: true,
        scheduled_time: "08:00:00",
      }),
    ],
    eligible: {
      "hard-a": [slot(date)],
      "hard-b": [slot(date, "08:00")],
    },
  });
  expect(result.status).toBe("ready");
  expect(result.placements).toHaveLength(2);
});

it("distinguishes missing pool access from a priority choice occupying the pool day", () => {
  const workouts = [
    workout("bike", "bike", monday, { priority: 10 }),
    workout("swim", "swim", monday),
  ];
  const crowded = simulateWeek({
    ...base,
    workouts,
    eligible: { bike: [slot(monday), slot(friday)], swim: [slot(monday)] },
  });
  expect(crowded.issues[0]?.reason).toMatch(/priority pass/);
  const noPool = simulateWeek({
    ...base,
    workouts: [workouts[1]],
    eligible: { swim: [slot(wednesday)] },
  });
  expect(noPool.issues[0]?.question).toMatch(/pool access/);
});

it.each([
  { week: "2027-03-08", asOf: "2027-03-07", date: "2027-03-14", time: "02:30" },
  { week: "2027-11-01", asOf: "2027-10-31", date: "2027-11-07", time: "01:30" },
])(
  "asks for another slot when $date $time is skipped or repeated",
  ({ week, asOf, date, time }) => {
    const input = {
      ...base,
      weekStart: week,
      asOfDate: asOf,
      workouts: [workout("run", "run", date)],
      eligible: { run: [slot(date, time)] },
    };
    expect(simulateWeek(input)).toMatchObject({
      status: "defer",
      placements: [],
      issues: [
        { workoutId: "run", reason: expect.stringMatching(/clock change/) },
      ],
    });
    expect(
      simulateWeek({ ...input, eligible: { run: [slot(date, "03:30")] } })
        .status,
    ).toBe("ready");
  },
);

it("accepts an exact fit inside an athlete-confirmed latest-finish window", () => {
  const result = simulateWeek({
    ...base,
    workouts: [
      workout("run", "run", friday, { confirmedDurationSeconds: 3600 }),
    ],
    eligible: {
      run: [
        {
          date: friday,
          time: "08:00:00.000011",
          latestFinishTime: "09:00:00.000011",
        },
      ],
    },
  });
  expect(result).toMatchObject({
    status: "ready",
    placements: [{ workoutId: "run" }],
  });
});

it("defers when a candidate window lacks duration or has an uncheckable clock time", () => {
  const missingDuration = simulateWeek({
    ...base,
    workouts: [workout("run", "run", friday)],
    eligible: {
      run: [{ date: friday, time: "08:00", latestFinishTime: "09:00" }],
    },
  });
  expect(missingDuration.issues[0]?.reason).toMatch(/cannot be checked/);

  const skippedFinish = simulateWeek({
    ...base,
    workouts: [
      workout("run", "run", friday, { confirmedDurationSeconds: 7200 }),
    ],
    eligible: {
      run: [{ date: "2027-03-14", time: "00:30", latestFinishTime: "02:30" }],
    },
  });
  expect(skippedFinish.issues[0]?.reason).toMatch(/cannot be checked/);
});

it("defers overlapping same-day fixed commitments with confirmed durations", () => {
  const date = friday;
  const result = simulateWeek({
    ...base,
    workouts: [
      workout("fixed-a", "run", date, {
        fixed: true,
        scheduled_time: "08:00",
        confirmedDurationSeconds: 3600,
      }),
      workout("fixed-b", "bike", date, {
        fixed: true,
        scheduled_time: "08:30",
        confirmedDurationSeconds: 1800,
      }),
    ],
    eligible: {
      "fixed-a": [slot(date, "08:00")],
      "fixed-b": [slot(date, "08:30")],
    },
  });
  expect(result.issues.some(({ reason }) => reason.includes("overlap"))).toBe(
    true,
  );
});

it("catches a half-hour clock repeat in the workout's planning timezone", () => {
  const timeZone = "Australia/Lord_Howe";
  const date = "2027-04-04";
  const input = {
    ...base,
    timeZone,
    weekStart: "2027-03-29",
    asOfDate: "2027-03-28",
    workouts: [workout("run", "run", date, { time_zone: timeZone })],
    eligible: { run: [slot(date, "01:45")] },
  };
  expect(simulateWeek(input).issues[0]?.reason).toMatch(/clock change/);
  expect(
    simulateWeek({ ...input, eligible: { run: [slot(date, "02:10")] } }).status,
  ).toBe("ready");
});

it("skips a short spring-forward window when another candidate fits", () => {
  const sunday = "2027-03-14";
  const result = simulateWeek({
    ...base,
    workouts: [
      workout("run", "run", sunday, {
        scheduled_time: "01:30",
        confirmedDurationSeconds: 7200,
      }),
    ],
    eligible: {
      run: [
        { date: sunday, time: "01:30", latestFinishTime: "03:30" },
        { date: sunday, time: "04:00", latestFinishTime: "06:00" },
      ],
    },
  });
  expect(result.status).toBe("ready");
  expect(result.placements).toEqual([
    { workoutId: "run", date: sunday, time: "04:00", reason: "moved" },
  ]);
});

it("detects overlapping elapsed intervals across a spring-forward gap", () => {
  const sunday = "2027-03-14";
  const result = simulateWeek({
    ...base,
    workouts: [
      workout("run", "run", sunday, {
        fixed: true,
        scheduled_time: "01:30",
        confirmedDurationSeconds: 7200,
      }),
      workout("bike", "bike", sunday, {
        fixed: true,
        scheduled_time: "04:00",
        confirmedDurationSeconds: 1800,
      }),
    ],
    eligible: { run: [slot(sunday, "01:30")], bike: [slot(sunday, "04:00")] },
  });
  expect(result.issues.some(({ reason }) => reason.includes("overlap"))).toBe(
    true,
  );
});
