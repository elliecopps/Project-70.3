import { fireEvent, render, screen } from "@testing-library/react-native";
import { mondayOf, shiftDate, todayInZone } from "../planner/schema";
import { WeeklyRecoveryDraft } from "./WeeklyRecoveryDraft";

const mockLoad = jest.fn();
const mockDraft = jest.fn();
const mockPlanner = jest.fn();
jest.mock("./planProposals", () => ({
  loadWeeklyReviewContext: () => mockLoad(),
  draftRecoveryProposal: (...args: unknown[]) => mockDraft(...args),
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
  time_zone: "UTC",
  scheduled_date: shiftDate(today, 1),
  plan: { name: "Race build" },
};
const activity = (id: string, date: string) => ({
  id,
  sport: "bike",
  planned_session_id: null,
  reported_fatigue: "unusually_tired",
  started_at: `${date}T12:00:00Z`,
});

beforeEach(() => {
  jest.resetAllMocks();
  mockLoad.mockResolvedValue({ timeZone: "UTC", candidates: [candidate] });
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
    <WeeklyRecoveryDraft
      hasPendingProposal={false}
      rejectedSessionIds={[]}
      onDraft={onDraft}
    />,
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
    <WeeklyRecoveryDraft
      hasPendingProposal={false}
      rejectedSessionIds={[]}
      onDraft={jest.fn()}
    />,
  );
  expect(
    await screen.findByText(/Log optional fatigue and pace feedback/),
  ).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "Draft recovery change" }),
  ).toBeNull();
});
