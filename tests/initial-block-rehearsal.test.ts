import { emptyAvailability } from "../src/features/availability/model";
import { rehearseInitialBlock } from "./support/rehearseInitialBlock";

type Fixture = Parameters<typeof rehearseInitialBlock>[0];
type Sample = Fixture["template"]["workouts"][number];

const run: Sample = {
  id: "sample-run",
  sport: "run",
  purpose: "Demonstrate a structured run in the review.",
  steps: [
    {
      id: "sample-step",
      label: "Example easy run",
      instruction: "Example effort cue: comfortable and conversational.",
      durationMinutes: 20,
    },
  ],
  totalMinutes: 20,
  priority: 1,
  hard: false,
};
const swim: Sample = {
  id: "sample-swim",
  sport: "swim",
  purpose: "Demonstrate pool access and a repeat with rest.",
  steps: [
    {
      id: "sample-set",
      label: "Example repeat",
      instruction: "In a 25 m pool, swim two lengths and rest at the wall.",
      distanceMeters: 50,
      repeats: 4,
      restSeconds: 20,
    },
  ],
  totalMinutes: 20,
  priority: 2,
  hard: false,
};
const bike: Sample = {
  id: "sample-bike",
  sport: "bike",
  purpose: "Demonstrate bike access while traveling.",
  steps: [
    {
      id: "sample-ride",
      label: "Example ride",
      instruction: "Example effort cue: steady pedaling.",
      durationMinutes: 30,
    },
  ],
  totalMinutes: 30,
  priority: 1,
  hard: false,
};
const runner: Fixture = {
  template: { id: "fictional-5k", version: 1, phase: "base", workouts: [run] },
  asOfDate: "2027-03-07",
  weekStart: "2027-03-08",
  goalDate: "2027-05-23",
  timeZone: "America/Chicago",
  safety: "clear",
  authoringSports: ["run"],
  days: [
    { date: "2027-03-08", minutes: 45, sports: ["run"] },
    { date: "2027-03-09", minutes: 15, sports: ["run"] },
    { date: "2027-03-10", minutes: 30, sports: ["run"] },
  ],
  commitments: [],
  availability: { ...emptyAvailability, protected_rest_weekdays: [1] },
  trips: [],
};

it("rehearses a runner's date-only block around rest days and confirmed time budgets", () => {
  expect(rehearseInitialBlock(runner)).toEqual({
    status: "review",
    source: { id: "fictional-5k", version: 1, phase: "base" },
    workouts: [{ ...run, date: "2027-03-10" }],
  });
});

it("honors swim and bike access around a trip while keeping a self-directed run day occupied", () => {
  const result = rehearseInitialBlock({
    ...runner,
    template: {
      id: "fictional-70.3",
      version: 2,
      phase: "base",
      workouts: [swim, bike],
    },
    authoringSports: ["swim", "bike"],
    availability: { ...emptyAvailability, pool_weekdays: [1, 6] },
    days: [
      { date: "2027-03-09", minutes: 45, sports: ["swim", "bike"] },
      { date: "2027-03-12", minutes: 45, sports: ["swim", "bike"] },
      { date: "2027-03-13", minutes: 45, sports: ["swim", "bike"] },
      { date: "2027-03-14", minutes: 45, sports: ["swim", "bike"] },
    ],
    commitments: [{ date: "2027-03-14", hard: false }],
    trips: [
      {
        id: "8f000000-0000-4000-8000-000000000001",
        starts_on: "2027-03-09",
        ends_on: "2027-03-11",
        pool_access: false,
        bike_access: false,
      },
    ],
  });
  expect(result).toEqual({
    status: "review",
    source: { id: "fictional-70.3", version: 2, phase: "base" },
    workouts: [
      { ...bike, date: "2027-03-12" },
      { ...swim, date: "2027-03-13" },
    ],
  });
});

it.each([
  { ...runner, safety: "hold" as const },
  { ...runner, safety: "unknown" as const },
  { ...runner, authoringSports: [] },
  { ...runner, goalDate: "2027-03-12" },
  { ...runner, days: [] },
])(
  "defers when essential release, feasibility, or permission inputs are missing",
  (fixture) => {
    const result = rehearseInitialBlock(fixture);
    expect(result.status).toBe("defer");
    expect(result).not.toHaveProperty("workouts");
  },
);

it("respects adjacent hard commitments before placing an example hard workout", () => {
  const fixture: Fixture = {
    ...runner,
    template: { ...runner.template, workouts: [{ ...run, hard: true }] },
    days: [
      { date: "2027-03-08", minutes: 30, sports: ["run"] },
      { date: "2027-03-09", minutes: 30, sports: ["run"] },
    ],
    commitments: [
      { date: "2027-03-07", hard: true },
      { date: "2027-03-10", hard: true },
    ],
    availability: { ...emptyAvailability, hard_workout_spacing_days: 1 },
  };
  const result = rehearseInitialBlock(fixture);
  expect(result.status).toBe("defer");
  expect(result).not.toHaveProperty("workouts");
});

it("backtracks past a greedy dead end and uses same-day capacity only when it fits", () => {
  const fixture: Fixture = {
    ...runner,
    template: {
      ...runner.template,
      workouts: [
        { ...run, id: "wide-run", priority: 10 },
        { ...bike, id: "only-tuesday-bike", totalMinutes: 20 },
      ],
    },
    authoringSports: ["run", "bike"],
    days: [
      { date: "2027-03-09", minutes: 30, sports: ["run", "bike"] },
      { date: "2027-03-10", minutes: 20, sports: ["run"] },
    ],
    availability: { ...emptyAvailability },
  };
  expect(rehearseInitialBlock(fixture)).toMatchObject({
    status: "review",
    workouts: [
      { id: "only-tuesday-bike", date: "2027-03-09" },
      { id: "wide-run", date: "2027-03-10" },
    ],
  });

  const paired = rehearseInitialBlock({
    ...fixture,
    template: {
      ...fixture.template,
      workouts: [run, { ...bike, totalMinutes: 20 }],
    },
    days: [{ date: "2027-03-09", minutes: 40, sports: ["run", "bike"] }],
  });
  expect(paired.status).toBe("review");
  const overCapacity = rehearseInitialBlock({
    ...fixture,
    template: {
      ...fixture.template,
      workouts: [run, { ...bike, totalMinutes: 30 }],
    },
    days: [{ date: "2027-03-09", minutes: 40, sports: ["run", "bike"] }],
  });
  expect(overCapacity.status).toBe("defer");
});

it("distinguishes zero capacity from unknown capacity", () => {
  const zero = rehearseInitialBlock({
    ...runner,
    days: Array.from({ length: 7 }, (_, index) => ({
      date: `2027-03-${String(8 + index).padStart(2, "0")}`,
      minutes: index === 1 ? 0 : 0,
      sports: ["run"],
    })),
  });
  expect(zero.status).toBe("defer");
  if (zero.status === "defer") expect(zero.reasons[0]).toContain("infeasible");

  const unknown = rehearseInitialBlock({
    ...runner,
    days: [
      {
        date: "2027-03-09",
        minutes: null,
        sports: ["run"],
      },
    ],
  });
  expect(unknown.status).toBe("defer");
  if (unknown.status === "defer")
    expect(unknown.reasons[0]).toContain("confirmation");
});

it("keeps protected commitments, trips and confirmed hard spacing across block boundaries", () => {
  const template = { ...runner.template, workouts: [{ ...run, hard: true }] };
  const blocked = rehearseInitialBlock({
    ...runner,
    template,
    days: [
      { date: "2027-03-09", minutes: 30, sports: ["run"] },
      { date: "2027-03-10", minutes: 30, sports: ["run"] },
    ],
    commitments: [{ date: "2027-03-09", hard: false }],
    trips: [
      {
        id: "8f000000-0000-4000-8000-000000000001",
        starts_on: "2027-03-10",
        ends_on: "2027-03-10",
        pool_access: false,
        bike_access: false,
      },
    ],
    availability: { ...emptyAvailability, hard_workout_spacing_days: 2 },
  });
  expect(blocked.status).toBe("review");
  if (blocked.status === "review")
    expect(blocked.workouts[0].date).toBe("2027-03-10");

  const spacing = rehearseInitialBlock({
    ...runner,
    template,
    days: Array.from({ length: 7 }, (_, index) => ({
      date: `2027-03-${String(8 + index).padStart(2, "0")}`,
      minutes: 0,
      sports: ["run"],
    })),
    commitments: [{ date: "2027-03-07", hard: true }],
    availability: { ...emptyAvailability, hard_workout_spacing_days: 2 },
  });
  expect(spacing.status).toBe("defer");
  if (spacing.status === "defer")
    expect(spacing.reasons[0]).toContain("infeasible");
});

it("counts confirmed commitment minutes and allows same-day hard pairing at zero spacing", () => {
  const pair: Sample[] = [
    { ...run, hard: true },
    { ...bike, id: "hard-bike", totalMinutes: 20, hard: true },
  ];
  const days = Array.from({ length: 7 }, (_, index) => ({
    date: `2027-03-${String(8 + index).padStart(2, "0")}`,
    minutes: index === 1 ? 60 : 0,
    sports: ["run", "bike"] as const,
  }));
  const paired = rehearseInitialBlock({
    ...runner,
    template: { ...runner.template, workouts: pair },
    authoringSports: ["run", "bike"],
    days,
    commitments: [{ date: "2027-03-09", hard: true, totalMinutes: 20 }],
    availability: { ...emptyAvailability, hard_workout_spacing_days: 0 },
  });
  expect(paired.status).toBe("review");
  if (paired.status === "review")
    expect(paired.workouts.every(({ date }) => date === "2027-03-09")).toBe(
      true,
    );

  const over = rehearseInitialBlock({
    ...runner,
    template: { ...runner.template, workouts: pair },
    authoringSports: ["run", "bike"],
    days: days.map((day) => ({
      ...day,
      minutes: day.date === "2027-03-09" ? 60 : 0,
    })),
    commitments: [{ date: "2027-03-09", hard: false, totalMinutes: 30 }],
    availability: { ...emptyAvailability, hard_workout_spacing_days: 0 },
  });
  expect(over.status).toBe("defer");
  if (over.status === "defer") expect(over.reasons[0]).toContain("infeasible");
});
