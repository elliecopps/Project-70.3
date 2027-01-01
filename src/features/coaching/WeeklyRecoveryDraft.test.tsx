import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { mondayOf, shiftDate, todayInZone } from "../planner/schema";
import { WeeklyRecoveryDraft } from "./WeeklyRecoveryDraft";

const mockLoad = jest.fn();
const mockLoadCoachingContext = jest.fn();
const mockDraft = jest.fn();
const mockPlanner = jest.fn();
jest.mock("./planProposals", () => ({
  loadRecoveryReviewContext: () => mockLoad(),
  draftRecoveryProposal: (...args: unknown[]) => mockDraft(...args),
}));
jest.mock("./repository", () => ({
  loadCoachingContext: () => mockLoadCoachingContext(),
}));
jest.mock("../account/AccountProvider", () => ({
  useAccount: () => ({ session: { user: { id: "athlete" } } }),
}));
jest.mock("../planner/PlannerProvider", () => ({
  usePlanner: () => mockPlanner(),
}));

const today = todayInZone("UTC");
const lastWeek = shiftDate(mondayOf(today), -7);
const candidate = {
  id: "session",
  title: "Steady ride",
  sport: "bike",
  time_zone: "UTC",
  scheduled_date: shiftDate(today, 1),
  plan: { name: "Race build" },
};
const activity = (id: string, date: string) => ({
  id,
  sport: "bike",
  planned_session_id: null,
  reported_fatigue: "unusually_tired",
  time_zone: "UTC",
  elapsed_seconds: 3661,
  source: "fit",
  started_at: `${date}T12:00:00Z`,
});

beforeEach(() => {
  jest.resetAllMocks();
  mockLoad.mockResolvedValue({
    timeZone: "UTC",
    candidates: [candidate],
    declinedOptions: [],
  });
  mockLoadCoachingContext.mockResolvedValue({ experience_and_baseline: "" });
  mockDraft.mockResolvedValue(undefined);
});

it("uses past reports and drafts only after the athlete supplies context and picks a workout", async () => {
  mockPlanner.mockReturnValue({
    sessions: [],
    activities: [
      activity("one", lastWeek),
      activity("two", shiftDate(lastWeek, 1)),
    ],
  });
  const onDraft = jest.fn();
  await render(
    <WeeklyRecoveryDraft hasPendingProposal={false} onDraft={onDraft} />,
  );
  const draft = await screen.findByRole("button", {
    name: "Draft recovery change",
  });
  expect(draft).toBeDisabled();
  await fireEvent.changeText(
    screen.getByLabelText("What changed in your recovery or schedule?"),
    "A recent trip disrupted my sleep.",
  );
  await fireEvent.press(screen.getByRole("button", { name: /Steady ride/ }));
  await fireEvent.press(draft);
  expect(mockDraft).toHaveBeenCalledWith(
    "athlete",
    candidate,
    expect.stringContaining("2 distinct reports"),
    "A recent trip disrupted my sleep.",
  );
  expect(onDraft).toHaveBeenCalledTimes(1);
});

it("shows four completed local weeks with activity time, source, unlinked and missing evidence", async () => {
  mockPlanner.mockReturnValue({
    sessions: [{ ...candidate, scheduled_date: lastWeek, status: "planned" }],
    activities: [
      activity("recorded-fit", lastWeek),
      {
        ...activity("future-link", shiftDate(today, 1)),
        planned_session_id: candidate.id,
      },
    ],
  });
  await render(
    <WeeklyRecoveryDraft hasPendingProposal={false} onDraft={jest.fn()} />,
  );
  expect(await screen.findByText("Week of " + lastWeek)).toBeTruthy();
  expect(
    screen.getByText(/bike: 1 recorded activity · FIT elapsed: 1, 61 min/),
  ).toBeTruthy();
  expect(
    screen.getByText(/Planned workouts without a confirmed activity: 1/),
  ).toBeTruthy();
  expect(screen.getByText(/Unlinked recorded activities: 1/)).toBeTruthy();
  expect(screen.getAllByText("No completed activities recorded.")).toHaveLength(
    3,
  );
  expect(
    await screen.findByText(/Current training baseline has not been recorded/),
  ).toBeTruthy();
  mockLoadCoachingContext.mockResolvedValue({
    experience_and_baseline: "Reviewed baseline",
  });
  await fireEvent.press(
    screen.getByRole("button", { name: "Refresh baseline status" }),
  );
  await waitFor(() => {
    expect(
      screen.queryByText(/Current training baseline has not been recorded/),
    ).toBeNull();
  });
  expect(mockLoad).toHaveBeenCalledTimes(1);
});

it("ignores future activity timestamps even when they fall on today's UTC date", async () => {
  const inTheFuture = new Date(Date.now() + 60 * 1000).toISOString();
  mockPlanner.mockReturnValue({
    sessions: [],
    activities: [
      { ...activity("future-one", today), started_at: inTheFuture },
      { ...activity("future-two", today), started_at: inTheFuture },
    ],
  });
  await render(
    <WeeklyRecoveryDraft hasPendingProposal={false} onDraft={jest.fn()} />,
  );
  expect(
    await screen.findByText(/Log optional fatigue and pace feedback/),
  ).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "Draft recovery change" }),
  ).toBeNull();
});

it("does not turn older recorded fatigue into a current recovery draft", async () => {
  const olderWeek = shiftDate(lastWeek, -7);
  mockPlanner.mockReturnValue({
    sessions: [],
    activities: [
      activity("older-one", olderWeek),
      activity("older-two", shiftDate(olderWeek, 1)),
    ],
  });
  await render(
    <WeeklyRecoveryDraft hasPendingProposal={false} onDraft={jest.fn()} />,
  );
  expect(await screen.findByText(`Week of ${olderWeek}`)).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "Draft recovery change" }),
  ).toBeNull();
});

it("offers only matching workouts and cites only their evidence when pace is the sole signal", async () => {
  const swim = { ...candidate, id: "swim", sport: "swim", title: "Pool set" };
  const run = { ...candidate, id: "run", sport: "run", title: "Steady run" };
  mockLoad.mockResolvedValue({
    timeZone: "UTC",
    candidates: [candidate, run, swim],
    declinedOptions: [],
  });
  mockPlanner.mockReturnValue({
    sessions: [],
    activities: [
      ...["run", "swim"].flatMap((sport) =>
        [1, 2].map((index) => ({
          ...activity(`${sport}-${index}`, shiftDate(lastWeek, index)),
          sport,
          reported_fatigue: null,
          reported_pace_target: "missed",
        })),
      ),
    ],
  });

  await render(
    <WeeklyRecoveryDraft hasPendingProposal={false} onDraft={jest.fn()} />,
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: /Pool set/ }),
  );
  expect(screen.queryByRole("button", { name: /Steady ride/ })).toBeNull();
  await fireEvent.changeText(
    screen.getByLabelText("What changed in your recovery or schedule?"),
    "I changed pools and used a different lane length.",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Draft recovery change" }),
  );
  expect(mockDraft).toHaveBeenCalledWith(
    "athlete",
    swim,
    expect.stringContaining("swim pace"),
    expect.any(String),
  );
  expect(mockDraft.mock.calls[0][2]).not.toContain("run pace");
});

it("remembers the declined workout for that week without treating older reasons as standing rules", async () => {
  const declined = { ...candidate, id: "declined", title: "Declined ride" };
  mockLoad.mockResolvedValue({
    timeZone: "UTC",
    candidates: [declined, candidate],
    declinedOptions: [
      {
        sessionId: declined.id,
        weekStart: mondayOf(declined.scheduled_date),
        reason: "This ride is a club commitment.",
      },
      {
        sessionId: candidate.id,
        weekStart: shiftDate(mondayOf(candidate.scheduled_date), -7),
        reason: "Last week only.",
      },
    ],
  });
  mockPlanner.mockReturnValue({
    sessions: [],
    activities: [
      activity("one", lastWeek),
      activity("two", shiftDate(lastWeek, 1)),
    ],
  });

  await render(
    <WeeklyRecoveryDraft hasPendingProposal={false} onDraft={jest.fn()} />,
  );

  expect(
    await screen.findByText(/This ride is a club commitment/),
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Declined ride/ })).toBeNull();
  expect(screen.queryByText(/Last week only/)).toBeNull();
  expect(screen.getByRole("button", { name: /Steady ride/ })).toBeTruthy();
});
