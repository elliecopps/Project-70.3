import { mondayOf, shiftDate, todayInZone } from "../planner/schema";
import { loadRecoveryReviewContext } from "./planProposals";

const mockFrom = jest.fn();
jest.mock("../../lib/supabase", () => ({
  backend: () => ({ from: mockFrom }),
}));

function query(data: unknown) {
  const result = {
    select: jest.fn(),
    single: jest.fn(),
    eq: jest.fn(),
    in: jest.fn(),
    not: jest.fn(),
    gte: jest.fn(),
    lte: jest.fn(),
    order: jest.fn(),
    limit: jest.fn(),
    range: jest.fn(),
    then: (resolve: (value: unknown) => void) => resolve({ data, error: null }),
  };
  for (const method of Object.values(result)) {
    if (jest.isMockFunction(method)) method.mockReturnValue(result);
  }
  return result;
}

it("loads matching recovery rejections beyond the history display limit", async () => {
  const id = "ad969196-3bc3-4059-9509-33d21c6a9884";
  const planId = "997fbda9-5a1e-4fa2-b8a7-3eccddf98245";
  const date = shiftDate(todayInZone("UTC"), 1);
  const weekStart = mondayOf(date);
  const snapshot = {
    title: "Steady ride",
    sport: "bike",
    status: "planned",
    time_zone: "UTC",
    scheduled_date: date,
    scheduled_time: null,
  };
  const unrelated = {
    week_start: weekStart,
    rejection_reason: "A different workout.",
    changes: [
      {
        session_id: "9bcb7bdf-bc8a-4185-a472-5a7d830a120d",
        expected_updated_at: "2027-01-01T12:00:00Z",
        source_snapshot: snapshot,
        patch: { status: "skipped" },
      },
    ],
  };
  const matching = {
    ...unrelated,
    rejection_reason: "Club commitment.",
    changes: [{ ...unrelated.changes[0], session_id: id }],
  };
  const rejected = query(null);
  rejected.range
    .mockResolvedValueOnce({ data: Array(100).fill(unrelated), error: null })
    .mockResolvedValueOnce({ data: [matching], error: null });
  mockFrom.mockImplementation((table: string) => {
    switch (table) {
      case "athlete_profiles":
        return query({ time_zone: "UTC" });
      case "training_plans":
        return query([{ id: planId, name: "Race build", version: 3 }]);
      case "planned_sessions":
        return query([
          {
            ...snapshot,
            id,
            training_plan_id: planId,
            updated_at: "2027-01-01T12:00:00Z",
          },
        ]);
      case "plan_proposals":
        return rejected;
      default:
        throw new Error(`Unexpected table: ${table}`);
    }
  });

  const review = await loadRecoveryReviewContext();

  expect(rejected.eq).toHaveBeenCalledWith("status", "rejected");
  expect(rejected.in).toHaveBeenCalledWith("training_plan_id", [planId]);
  expect(rejected.in).toHaveBeenCalledWith("week_start", [weekStart]);
  expect(rejected.range.mock.calls).toEqual([
    [0, 99],
    [100, 199],
  ]);
  expect(review.declinedOptions).toEqual([
    { sessionId: id, weekStart, reason: "Club commitment." },
  ]);
});
