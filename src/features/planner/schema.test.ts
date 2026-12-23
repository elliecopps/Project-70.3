import { mondayOf, parsePlan, todayInZone } from "./schema";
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
