import { activityInputSchema, weeklyTotals } from "./activities";
import { SessionRow } from "./schema";
jest.mock("../../lib/supabase", () => ({ backend: jest.fn() }));
it("totals actual records separately, retaining unknown distances and timezone boundaries", () => {
  const sessions: SessionRow[] = [
    {
      id: "40000000-0000-4000-8000-000000000004",
      title: "Intervals",
      sport: "swim",
      scheduled_date: "2027-01-04",
      scheduled_time: "07:00",
      time_zone: "America/Chicago",
      status: "planned",
      workout_steps: [
        {
          id: "main",
          label: "Main",
          instruction: "Easy",
          repeats: 4,
          distanceMeters: 50,
          durationMinutes: 2,
          restSeconds: 20,
        },
      ],
    },
  ];
  const activity = {
    id: "50000000-0000-4000-8000-000000000005",
    planned_session_id: sessions[0].id,
    sport: "swim" as const,
    started_at: "2027-01-05T01:00:00Z",
    time_zone: "America/Chicago",
    elapsed_seconds: 900,
    distance_meters: null,
    notes: null,
    source: "manual" as const,
  };
  const swim = weeklyTotals(
    sessions,
    [activity],
    "2027-01-04",
    "America/Chicago",
  )[0];
  expect(swim).toMatchObject({
    plannedMeters: 200,
    plannedSeconds: 480,
    actualMeters: 0,
    actualSeconds: 900,
    missingDistances: 1,
  });
  expect(
    activityInputSchema.safeParse({ ...activity, elapsed_seconds: 0 }).success,
  ).toBe(false);
});
