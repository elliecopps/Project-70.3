import { mondayOf, parsePlan, sessionRowSchema, todayInZone } from "./schema";
const plan = {
  name: "My plan",
  workouts: [
    {
      title: "Easy swim",
      sport: "swim",
      date: "2027-01-05",
      time: "07:00",
      timeZone: "America/Chicago",
      steps: [
        {
          id: "main",
          label: "Easy",
          instruction: "Swim comfortably",
          repeats: 4,
          distanceMeters: 50,
          restSeconds: 20,
        },
      ],
    },
  ],
};
it("validates actual dates, intervals and unique steps before import", () => {
  expect(parsePlan(JSON.stringify(plan)).workouts[0]?.steps[0]?.repeats).toBe(
    4,
  );
  expect(() =>
    parsePlan(
      JSON.stringify({
        ...plan,
        workouts: [{ ...plan.workouts[0], date: "2027-02-30" }],
      }),
    ),
  ).toThrow();
  expect(() =>
    parsePlan(
      JSON.stringify({
        ...plan,
        workouts: [
          {
            ...plan.workouts[0],
            steps: [...plan.workouts[0].steps, ...plan.workouts[0].steps],
          },
        ],
      }),
    ),
  ).toThrow();
});
it("uses civil dates across year and timezone boundaries", () => {
  expect(mondayOf("2027-01-01")).toBe("2026-12-28");
  expect(todayInZone("America/Chicago", new Date("2027-01-01T01:00:00Z"))).toBe(
    "2026-12-31",
  );
});
it("accepts legacy plan times but validates their syntax and reads old rows during rollout", () => {
  expect(parsePlan(JSON.stringify(plan)).workouts[0]?.time).toBe("07:00");
  expect(() =>
    parsePlan(
      JSON.stringify({
        ...plan,
        workouts: [{ ...plan.workouts[0], time: "25:00" }],
      }),
    ),
  ).toThrow();
  expect(
    sessionRowSchema.parse({
      id: "00000000-0000-4000-8000-000000000001",
      title: "Legacy row",
      sport: "run",
      scheduled_date: "2027-01-05",
      scheduled_time: "07:00:00",
      time_zone: "UTC",
      status: "planned",
      workout_steps: [{ id: "main", label: "Easy", instruction: "Run easy" }],
    }).scheduled_time,
  ).toBe("07:00:00");
});
