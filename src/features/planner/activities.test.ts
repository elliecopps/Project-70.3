import { backend } from "../../lib/supabase";
import {
  activityInputSchema,
  recordImportedActivity,
  weeklyTotals,
  weeklyTrainingRecord,
} from "./activities";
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
  const week = "2027-01-04";
  const zone = "America/Chicago";
  const asOf = new Date("2027-01-06T00:00:00Z");
  const swim = weeklyTotals(sessions, [activity], week, zone, asOf)[0];
  const precedingSunday = {
    ...activity,
    id: "preceding-sunday",
    planned_session_id: null,
    started_at: "2027-01-04T01:00:00Z",
  };
  const unlinked = { ...activity, planned_session_id: null };
  expect(weeklyTrainingRecord(sessions, [activity], week, zone, asOf)).toEqual({
    sessions: [{ session: sessions[0], activity }],
    activities: [activity],
    unlinkedActivities: [],
  });
  expect(
    weeklyTrainingRecord(
      sessions,
      [precedingSunday, unlinked],
      week,
      zone,
      asOf,
    ),
  ).toEqual({
    sessions: [{ session: sessions[0], activity: undefined }],
    activities: [unlinked],
    unlinkedActivities: [unlinked],
  });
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

it("excludes future recordings from weekly evidence and confirmed links as of the shared instant", () => {
  const session: SessionRow = {
    id: "40000000-0000-4000-8000-000000000004",
    title: "Later swim",
    sport: "swim",
    scheduled_date: "2027-01-04",
    scheduled_time: null,
    time_zone: "UTC",
    status: "planned",
    workout_steps: [],
  };
  const futureActivity = {
    id: "50000000-0000-4000-8000-000000000005",
    planned_session_id: session.id,
    sport: "swim" as const,
    started_at: "2027-01-05T12:01:00Z",
    time_zone: "UTC",
    elapsed_seconds: 900,
    distance_meters: 1000,
    notes: null,
    source: "manual" as const,
  };
  const asOf = new Date("2027-01-05T12:00:00Z");
  expect(
    weeklyTotals([session], [futureActivity], "2027-01-04", "UTC", asOf)[0],
  ).toMatchObject({ completedCount: 0, actualSeconds: 0, actualMeters: 0 });
  expect(
    weeklyTrainingRecord(
      [session],
      [futureActivity],
      "2027-01-04",
      "UTC",
      asOf,
    ),
  ).toEqual({
    sessions: [{ session, activity: undefined }],
    activities: [],
    unlinkedActivities: [],
  });
});

it("keeps a confirmed link on its planned session when its activity lands in the next week", () => {
  const session: SessionRow = {
    id: "40000000-0000-4000-8000-000000000004",
    title: "Sunday ride",
    sport: "bike",
    scheduled_date: "2027-01-10",
    scheduled_time: null,
    time_zone: "America/Los_Angeles",
    status: "planned",
    workout_steps: [],
  };
  const mondayActivity = {
    id: "50000000-0000-4000-8000-000000000005",
    planned_session_id: session.id,
    sport: "bike" as const,
    started_at: "2027-01-11T08:00:00Z",
    time_zone: "America/Los_Angeles",
    elapsed_seconds: 900,
    distance_meters: 1000,
    notes: null,
    source: "manual" as const,
  };
  const record = weeklyTrainingRecord(
    [session],
    [mondayActivity],
    "2027-01-04",
    "America/Los_Angeles",
    new Date("2027-01-12T00:00:00Z"),
  );
  expect(record.sessions).toEqual([{ session, activity: mondayActivity }]);
  expect(record.activities).toEqual([]);
});

it.each([
  { elapsed: 600, source: "tcx", outcome: "existing" },
  { elapsed: 601, source: "tcx", outcome: "conflict" },
  { elapsed: 600, source: "manual", outcome: "conflict" },
])(
  "recovers a failed import insert as $outcome using only the signed-in athlete's exact start",
  async ({ elapsed, source, outcome }) => {
    const input = activityInputSchema.parse({
      planned_session_id: null,
      sport: "run",
      started_at: "2027-01-05T09:00:00-06:00",
      time_zone: "UTC",
      elapsed_seconds: 600,
      distance_meters: 1500.125,
      notes: null,
      source: "tcx",
    });
    const existing = {
      ...input,
      id: "50000000-0000-4000-8000-000000000005",
      started_at: "2027-01-05T15:00:00Z",
      elapsed_seconds: elapsed,
      distance_meters: 1500.13,
      source,
    };
    const query = {
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({ data: existing, error: null }),
      insert: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      single: jest
        .fn()
        .mockResolvedValue({ data: null, error: { code: "503" } }),
    };
    jest.mocked(backend).mockReturnValue({
      auth: {
        getUser: jest.fn().mockResolvedValue({
          data: { user: { id: "athlete" } },
          error: null,
        }),
      },
      from: jest.fn().mockReturnValue(query),
    } as unknown as ReturnType<typeof backend>);

    await expect(recordImportedActivity(input)).resolves.toMatchObject({
      activity: existing,
      outcome,
    });
    expect(query.eq.mock.calls).toEqual([
      ["user_id", "athlete"],
      ["sport", "run"],
      ["started_at", input.started_at],
    ]);
  },
);

it("inserts imported actuals unlinked and uses the guarded match RPC", async () => {
  const plannedId = "40000000-0000-4000-8000-000000000004";
  const input = activityInputSchema.parse({
    planned_session_id: plannedId,
    sport: "run",
    started_at: "2027-01-05T09:00:00-06:00",
    time_zone: "UTC",
    elapsed_seconds: 600,
    distance_meters: null,
    notes: null,
    source: "fit",
  });
  const inserted = {
    ...input,
    planned_session_id: null,
    id: "50000000-0000-4000-8000-000000000005",
  };
  const linked = { ...inserted, planned_session_id: plannedId };
  const query = {
    insert: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    single: jest.fn().mockResolvedValue({ data: inserted, error: null }),
  };
  const rpc = jest.fn().mockResolvedValue({ data: linked, error: null });
  jest.mocked(backend).mockReturnValue({
    auth: {
      getUser: jest.fn().mockResolvedValue({
        data: { user: { id: "athlete" } },
        error: null,
      }),
    },
    from: jest.fn().mockReturnValue(query),
    rpc,
  } as unknown as ReturnType<typeof backend>);

  await expect(recordImportedActivity(input)).resolves.toEqual({
    activity: linked,
    outcome: "saved",
  });
  expect(query.insert).toHaveBeenCalledWith({
    ...input,
    planned_session_id: null,
    user_id: "athlete",
  });
  expect(rpc).toHaveBeenCalledWith("link_activity_to_session", {
    p_activity_id: inserted.id,
    p_session_id: plannedId,
  });
});

it("exposes the saved activity when guarded Calendar linking needs a safe retry", async () => {
  const plannedId = "40000000-0000-4000-8000-000000000004";
  const input = activityInputSchema.parse({
    planned_session_id: plannedId,
    sport: "run",
    started_at: "2027-01-05T09:00:00-06:00",
    time_zone: "UTC",
    elapsed_seconds: 600,
    distance_meters: null,
    notes: null,
    source: "fit",
  });
  const inserted = {
    ...input,
    planned_session_id: null,
    id: "50000000-0000-4000-8000-000000000005",
  };
  const query = {
    insert: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    single: jest.fn().mockResolvedValue({ data: inserted, error: null }),
  };
  jest.mocked(backend).mockReturnValue({
    auth: {
      getUser: jest.fn().mockResolvedValue({
        data: { user: { id: "athlete" } },
        error: null,
      }),
    },
    from: jest.fn().mockReturnValue(query),
    rpc: jest.fn().mockResolvedValue({ data: null, error: { code: "40001" } }),
  } as unknown as ReturnType<typeof backend>);

  await expect(recordImportedActivity(input)).rejects.toMatchObject({
    activity: inserted,
    sessionId: plannedId,
    name: "ImportedActivityLinkError",
  });
});
