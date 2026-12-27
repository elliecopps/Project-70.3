import { fireEvent, render, screen } from "@testing-library/react-native";
import { ManualWeekMoveDraft } from "./ManualWeekMoveDraft";

const mockLoadContext = jest.fn();
const mockDraft = jest.fn();
jest.mock("./planProposals", () => ({
  loadWeeklyReviewContext: () => mockLoadContext(),
  draftManualWeekProposal: (...args: unknown[]) => mockDraft(...args),
}));
jest.mock("../account/AccountProvider", () => ({
  useAccount: () => ({ session: { user: { id: "athlete" } } }),
}));
const mockPlanner = jest.fn();
jest.mock("../planner/PlannerProvider", () => ({
  usePlanner: () => mockPlanner(),
}));

const candidate = {
  id: "workout",
  training_plan_id: "plan",
  title: "Easy ride",
  sport: "bike",
  status: "planned",
  time_zone: "America/Chicago",
  scheduled_date: "2027-03-11",
  scheduled_time: "09:00:00.123456",
  updated_at: "2027-03-01T09:00:00Z",
  plan: { id: "plan", name: "My plan", version: 7 },
};

beforeEach(() => {
  jest.resetAllMocks();
  jest.useFakeTimers().setSystemTime(new Date("2027-03-07T12:00:00Z"));
  mockPlanner.mockReturnValue({ activities: [], loading: false, error: "" });
  mockLoadContext.mockResolvedValue({
    today: "2027-03-07",
    timeZone: "America/Chicago",
    candidates: [candidate],
  });
});

afterEach(() => jest.useRealTimers());

it("previews an athlete-selected move as a pending proposal without changing the calendar", async () => {
  const onDraft = jest.fn();
  const onReconcile = jest.fn().mockResolvedValue(undefined);
  mockDraft.mockResolvedValue(undefined);
  await render(
    <ManualWeekMoveDraft
      hasPendingProposal={false}
      onDraft={onDraft}
      onReconcile={onReconcile}
    />,
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: /Easy ride/ }),
  );
  await fireEvent.changeText(
    screen.getByLabelText("New local date (YYYY-MM-DD)"),
    "2027-03-12",
  );
  await fireEvent.changeText(
    screen.getByLabelText("New local time (HH:MM, optional)"),
    "10:30",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Add move to proposal" }),
  );
  expect(screen.getByText(/Before: 2027-03-11 · 09:00:00.123456/)).toBeTruthy();
  expect(screen.getByText(/After: 2027-03-12 · 10:30/)).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Save proposal for review" }),
  );

  expect(mockDraft).toHaveBeenCalledWith(
    [candidate],
    [
      {
        sessionId: "workout",
        scheduledDate: "2027-03-12",
        scheduledTime: "10:30",
      },
    ],
    expect.any(String),
  );
  expect(onDraft).toHaveBeenCalledTimes(1);
});

it("preserves the exact existing seconds when moving only the date", async () => {
  mockDraft.mockResolvedValue(undefined);
  await render(
    <ManualWeekMoveDraft
      hasPendingProposal={false}
      onDraft={jest.fn()}
      onReconcile={jest.fn().mockResolvedValue(false)}
    />,
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: /Easy ride/ }),
  );
  await fireEvent.changeText(
    screen.getByLabelText("New local date (YYYY-MM-DD)"),
    "2027-03-12",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Add move to proposal" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Save proposal for review" }),
  );
  expect(mockDraft).toHaveBeenCalledWith(
    [candidate],
    [
      {
        sessionId: "workout",
        scheduledDate: "2027-03-12",
        scheduledTime: "09:00:00.123456",
      },
    ],
    expect.any(String),
  );
});

it("stages distinct moves, previews them, and saves one batch", async () => {
  const second = {
    ...candidate,
    id: "workout-2",
    title: "Swim",
    scheduled_date: "2027-03-13",
    scheduled_time: null,
  };
  mockLoadContext.mockResolvedValue({
    today: "2027-03-07",
    timeZone: "America/Chicago",
    candidates: [candidate, second],
  });
  mockDraft.mockResolvedValue(undefined);
  await render(
    <ManualWeekMoveDraft
      hasPendingProposal={false}
      onDraft={jest.fn()}
      onReconcile={jest.fn().mockResolvedValue(false)}
    />,
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: /Easy ride/ }),
  );
  await fireEvent.changeText(
    screen.getByLabelText("New local date (YYYY-MM-DD)"),
    "2027-03-12",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Add move to proposal" }),
  );
  await fireEvent.press(screen.getByRole("button", { name: /Swim/ }));
  await fireEvent.changeText(
    screen.getByLabelText("New local date (YYYY-MM-DD)"),
    "2027-03-14",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Add move to proposal" }),
  );
  expect(screen.getByText(/Proposal preview · 2 moves/)).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Save proposal for review" }),
  );
  expect(mockDraft).toHaveBeenCalledWith(
    [candidate, second],
    [
      {
        sessionId: "workout",
        scheduledDate: "2027-03-12",
        scheduledTime: "09:00:00.123456",
      },
      {
        sessionId: "workout-2",
        scheduledDate: "2027-03-14",
        scheduledTime: null,
      },
    ],
    expect.any(String),
  );
});

it("keeps staged snapshots for submission and lets the athlete remove a newly ineligible row", async () => {
  mockDraft.mockResolvedValue(undefined);
  const rendered = await render(
    <ManualWeekMoveDraft
      hasPendingProposal={false}
      onDraft={jest.fn()}
      onReconcile={jest.fn().mockResolvedValue(false)}
    />,
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: /Easy ride/ }),
  );
  await fireEvent.changeText(
    screen.getByLabelText("New local date (YYYY-MM-DD)"),
    "2027-03-12",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Add move to proposal" }),
  );

  mockPlanner.mockReturnValue({
    activities: [{ planned_session_id: candidate.id }],
    loading: false,
    error: "",
  });
  await rendered.rerender(
    <ManualWeekMoveDraft
      hasPendingProposal={false}
      onDraft={jest.fn()}
      onReconcile={jest.fn().mockResolvedValue(false)}
    />,
  );
  expect(
    screen.getByText(/This staged workout is no longer eligible/),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "Edit move" })).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "Save proposal for review" }),
  ).toBeDisabled();
  await fireEvent.press(screen.getByRole("button", { name: "Remove move" }));
  expect(screen.queryByText(/Proposal preview/)).toBeNull();
});

it("submits the original ReviewCandidate snapshot captured when staged", async () => {
  mockDraft.mockResolvedValue(undefined);
  await render(
    <ManualWeekMoveDraft
      hasPendingProposal={false}
      onDraft={jest.fn()}
      onReconcile={jest.fn().mockResolvedValue(false)}
    />,
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: /Easy ride/ }),
  );
  await fireEvent.changeText(
    screen.getByLabelText("New local date (YYYY-MM-DD)"),
    "2027-03-12",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Add move to proposal" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Save proposal for review" }),
  );
  expect(mockDraft).toHaveBeenCalledWith(
    [candidate],
    [
      {
        sessionId: "workout",
        scheduledDate: "2027-03-12",
        scheduledTime: "09:00:00.123456",
      },
    ],
    expect.any(String),
  );
});

it("rejects a date outside the selected workout week before saving", async () => {
  await render(
    <ManualWeekMoveDraft
      hasPendingProposal={false}
      onDraft={jest.fn()}
      onReconcile={jest.fn().mockResolvedValue(undefined)}
    />,
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: /Easy ride/ }),
  );
  await fireEvent.changeText(
    screen.getByLabelText("New local date (YYYY-MM-DD)"),
    "2027-03-15",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Add move to proposal" }),
  );
  expect(
    await screen.findByText(/future date in the selected workout's week/),
  ).toBeTruthy();
  expect(mockDraft).not.toHaveBeenCalled();
});

it("requires a real date or time change", async () => {
  await render(
    <ManualWeekMoveDraft
      hasPendingProposal={false}
      onDraft={jest.fn()}
      onReconcile={jest.fn().mockResolvedValue(false)}
    />,
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: /Easy ride/ }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Add move to proposal" }),
  );
  expect(
    await screen.findByText(/different date or time before adding/),
  ).toBeTruthy();
  expect(mockDraft).not.toHaveBeenCalled();
});

it("reconciles an uncertain save while retaining the entered move", async () => {
  const onReconcile = jest.fn().mockResolvedValue(false);
  mockDraft.mockRejectedValueOnce(new Error("uncertain network response"));
  await render(
    <ManualWeekMoveDraft
      hasPendingProposal={false}
      onDraft={jest.fn()}
      onReconcile={onReconcile}
    />,
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: /Easy ride/ }),
  );
  await fireEvent.changeText(
    screen.getByLabelText("New local date (YYYY-MM-DD)"),
    "2027-03-12",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Add move to proposal" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Save proposal for review" }),
  );

  expect(screen.getByText(/After: 2027-03-12/)).toBeTruthy();
  expect(onReconcile).toHaveBeenCalledTimes(1);
  expect(
    screen.getByRole("button", { name: "Save proposal for review" }),
  ).toBeEnabled();
  expect(
    screen.getByText(
      /No pending proposal was found. Your staged moves are still here/,
    ),
  ).toBeTruthy();
});

it("reloads activities and candidate sessions when the server says a workout is no longer eligible", async () => {
  const reload = jest.fn().mockResolvedValue(undefined);
  mockPlanner.mockReturnValue({
    activities: [],
    loading: false,
    error: "",
    reload,
  });
  mockDraft.mockRejectedValueOnce({ code: "P0002" });
  const onReconcile = jest.fn();
  await render(
    <ManualWeekMoveDraft
      hasPendingProposal={false}
      onDraft={jest.fn()}
      onReconcile={onReconcile}
    />,
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: /Easy ride/ }),
  );
  await fireEvent.changeText(
    screen.getByLabelText("New local date (YYYY-MM-DD)"),
    "2027-03-12",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Add move to proposal" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Save proposal for review" }),
  );
  expect(await screen.findByText(/The plan or workout changed/)).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Save proposal for review" }),
  ).toBeDisabled();
  expect(onReconcile).not.toHaveBeenCalled();
  await fireEvent.press(
    screen.getByRole("button", { name: "Retry upcoming sessions" }),
  );
  expect(reload).toHaveBeenCalledTimes(1);
  expect(await screen.findByRole("button", { name: /Easy ride/ })).toBeTruthy();
});
