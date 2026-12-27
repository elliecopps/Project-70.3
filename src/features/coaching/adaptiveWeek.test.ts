import { emptyAvailability } from "../availability/model";
import { draftAdaptiveWeek, type AdaptiveWeekInput } from "./adaptiveWeek";
import type { TrainingPosition } from "./trainingPosition";

const zone = "America/Los_Angeles";
const position: TrainingPosition = {
  training_plan_id: "00000000-0000-4000-8000-000000000001",
  user_id: "00000000-0000-4000-8000-000000000002",
  phase: "build",
  anchor_date: "2027-01-04",
  anchor_week_number: 8,
  provenance: "athlete_confirmed",
  updated_at: "2027-03-01T12:00:00Z",
};
const workout = (
  id: string,
  sport: "run" | "swim" | "bike",
  date: string,
  extra: Partial<ReturnType<typeof workoutBase>> = {},
) => ({ ...workoutBase(id, sport, date), ...extra });
function workoutBase(id: string, sport: "run" | "swim" | "bike", date: string) {
  return {
    id,
    sport,
    scheduled_date: date,
    scheduled_time: "07:00:00",
    time_zone: zone,
    outcome: "planned" as const,
    priority: 1,
    hard: false,
    fixed: false,
  };
}
const slot = (date: string) => ({ date, time: "07:00" });
const snapshot: AdaptiveWeekInput["simulation"] = {
  sourcePlanId: position.training_plan_id,
  sourceVersion: 3,
  workouts: [
    workout("run", "run", "2027-03-10"),
    workout("swim", "swim", "2027-03-13"),
    workout("bike", "bike", "2027-03-09", { priority: 10 }),
  ],
  eligible: {
    run: [slot("2027-03-10"), slot("2027-03-12")],
    swim: [slot("2027-03-13")],
    bike: [slot("2027-03-09"), slot("2027-03-08")],
  },
  availability: { ...emptyAvailability, pool_weekdays: [6] },
  trips: [
    {
      id: "00000000-0000-4000-8000-000000000003",
      starts_on: "2027-03-09",
      ends_on: "2027-03-11",
      pool_access: false,
      bike_access: false,
    },
  ],
  recoveryHardDaySpacing: 1,
};
const evidence = {
  weekStart: "2027-03-01",
  asOfDate: "2027-03-07",
  plannedSessions: [
    { id: "prior-run", sport: "run", scheduledDate: "2027-03-03" },
  ],
  fatigueReports: [{ id: "fatigue-usual", status: "usual" as const }],
};
const base: AdaptiveWeekInput = {
  asOfDate: "2027-03-07",
  timeZone: zone,
  activePlanId: position.training_plan_id,
  activeVersion: 3,
  position,
  expectedPositionUpdatedAt: position.updated_at,
  priorWeekEvidence: evidence,
  safety: "clear",
  simulation: snapshot,
};

it.each([
  ["runner", [workout("run", "run", "2027-03-10")]],
  ["triathlete", snapshot.workouts],
])(
  "drafts existing %s sessions for the next Monday and keeps run placement fixed",
  (_kind, workouts) => {
    const result = draftAdaptiveWeek({
      ...base,
      simulation: { ...snapshot, workouts },
    });
    expect(result).toMatchObject({
      status: "ready",
      targetWeekStart: "2027-03-08",
      targetWeekNumber: 17,
      phase: "build",
    });
    if (result.status === "ready") {
      expect(
        result.simulation?.placements.find((item) => item.workoutId === "run"),
      ).toMatchObject({
        date: "2027-03-10",
        reason: "fixed",
      });
      if (_kind === "triathlete") {
        expect(
          result.simulation?.placements.find(
            (item) => item.workoutId === "bike",
          ),
        ).toMatchObject({
          date: "2027-03-08",
          reason: "moved",
        });
      }
    }
  },
);

it.each([
  ["stale plan version", { activeVersion: 4 }],
  [
    "stale position revision",
    { expectedPositionUpdatedAt: "2027-03-02T12:00:00Z" },
  ],
])("blocks a %s with no placements", (_label, override) => {
  const result = draftAdaptiveWeek({
    ...base,
    ...override,
  } as AdaptiveWeekInput);
  expect(result.status).toBe("blocked");
  expect(result.simulation).toBeNull();
});

it.each(["unknown", "hold"] as const)(
  "blocks safety state %s with no placements",
  (safety) => {
    expect(draftAdaptiveWeek({ ...base, safety })).toMatchObject({
      status: "blocked",
      review: null,
      simulation: null,
      issues: [{ reason: expect.stringMatching(/[Ss]afety/) }],
    });
  },
);

it("asks about repeated fatigue and cites the reports without changing dose", () => {
  const result = draftAdaptiveWeek({
    ...base,
    priorWeekEvidence: {
      ...evidence,
      fatigueReports: [
        { id: "fatigue-a", status: "unusually_tired" },
        { id: "fatigue-b", status: "unusually_tired" },
      ],
    },
  });
  expect(result).toMatchObject({
    status: "blocked",
    simulation: null,
    issues: [
      {
        question: expect.stringMatching(/recovery felt/),
        evidenceIds: ["fatigue-a", "fatigue-b"],
      },
    ],
  });
});

it("does not clone a missing future week and blocks stale evidence", () => {
  const missing = draftAdaptiveWeek({
    ...base,
    simulation: { ...snapshot, workouts: [] },
  });
  expect(missing).toMatchObject({
    status: "blocked",
    issues: [{ reason: expect.stringMatching(/cannot be cloned/) }],
  });
  const staleEvidence = draftAdaptiveWeek({
    ...base,
    priorWeekEvidence: { ...evidence, weekStart: "2027-02-22" },
  });
  expect(staleEvidence.status).toBe("blocked");
});

it("uses the following Monday from an early-week planning date and rejects future-only evidence", () => {
  const nextWeek = draftAdaptiveWeek({
    ...base,
    asOfDate: "2027-03-09",
    priorWeekEvidence: {
      weekStart: "2027-03-08",
      asOfDate: "2027-03-09",
      plannedSessions: [
        { id: "past-session", sport: "bike", scheduledDate: "2027-03-08" },
      ],
      fatigueReports: [{ id: "fatigue-usual", status: "usual" }],
    },
    simulation: {
      ...snapshot,
      workouts: [workout("run", "run", "2027-03-15")],
      eligible: { run: [slot("2027-03-15")] },
    },
  });
  expect(nextWeek).toMatchObject({
    status: "ready",
    targetWeekStart: "2027-03-15",
    targetWeekNumber: 18,
  });

  const futureOnly = draftAdaptiveWeek({
    ...base,
    asOfDate: "2027-03-09",
    priorWeekEvidence: {
      weekStart: "2027-03-08",
      asOfDate: "2027-03-09",
      plannedSessions: [
        { id: "future-only", sport: "bike", scheduledDate: "2027-03-12" },
      ],
    },
    simulation: {
      ...snapshot,
      workouts: [workout("run", "run", "2027-03-15")],
      eligible: { run: [slot("2027-03-15")] },
    },
  });
  expect(futureOnly).toMatchObject({
    status: "blocked",
    targetWeekStart: null,
    review: null,
    simulation: null,
    issues: [{ reason: expect.stringMatching(/future planned rows alone/) }],
  });
});

it("strips diagnostic partial placements when simulation defers", () => {
  const result = draftAdaptiveWeek({
    ...base,
    simulation: {
      ...snapshot,
      workouts: [
        workout("run", "run", "2027-03-10"),
        workout("swim", "swim", "2027-03-11"),
      ],
      eligible: { run: [slot("2027-03-10")], swim: [] },
    },
  });
  expect(result.status).toBe("blocked");
  expect(result.simulation?.placements).toEqual([]);
  expect(result.issues[0]?.reason).toMatch(/priority pass/);
});

it("requires an evidence snapshot and excludes feedback with no evidence ID", () => {
  const missing = draftAdaptiveWeek({ ...base, priorWeekEvidence: null });
  const unidentified = draftAdaptiveWeek({
    ...base,
    priorWeekEvidence: {
      ...evidence,
      fatigueReports: [{ id: " ", status: "usual" }],
    },
  });
  for (const result of [missing, unidentified]) {
    expect(result).toMatchObject({
      status: "blocked",
      review: null,
      simulation: null,
    });
  }
});

it.each(["0000-01-01", "9999-12-31"])(
  "blocks a planning date whose derived week falls outside the calendar range (%s)",
  (asOfDate) => {
    expect(draftAdaptiveWeek({ ...base, asOfDate })).toMatchObject({
      status: "blocked",
      simulation: null,
      issues: [{ reason: expect.stringMatching(/calendar range/) }],
    });
  },
);
