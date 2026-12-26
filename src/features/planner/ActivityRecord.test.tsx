import { fireEvent, render, screen } from "@testing-library/react-native";
import { Body } from "../../components/ui/Screen";
import { ActivityRecord } from "./ActivityRecord";
import { PlannerProvider, usePlanner } from "./PlannerProvider";
import {
  Activity,
  loadActivities,
  linkActivityToSession,
  unlinkActivityFromSession,
  updateActivityFeedback,
} from "./activities";
import { loadPlanner } from "./repository";
import { todayInZone } from "./schema";

jest.mock("./activities", () => ({
  ...jest.requireActual("./activities"),
  loadActivities: jest.fn(),
  linkActivityToSession: jest.fn(),
  unlinkActivityFromSession: jest.fn(),
  updateActivityFeedback: jest.fn(),
  deleteActivity: jest.fn(),
}));
jest.mock("./repository", () => ({ loadPlanner: jest.fn() }));
const activityId = "41000000-0000-4000-8000-000000000001";
const sessionId = "42000000-0000-4000-8000-000000000001";
const date = todayInZone("UTC");
const activity: Activity = {
  id: activityId,
  planned_session_id: null,
  sport: "run",
  started_at: `${date}T12:00:00Z`,
  time_zone: "UTC",
  elapsed_seconds: 1800,
  distance_meters: 5000,
  notes: null,
  source: "manual",
  reported_fatigue: null,
  reported_pace_target: null,
};
const session = {
  id: sessionId,
  title: "Easy run",
  sport: "run" as const,
  scheduled_date: date,
  scheduled_time: "09:15",
  time_zone: "UTC",
  status: "planned" as const,
  workout_steps: [{ id: "easy", label: "Easy", instruction: "Run easily" }],
};
function Harness({ activityOverride }: { activityOverride?: Activity } = {}) {
  const planner = usePlanner();
  return (
    <>
      {planner.activities.map((item) => (
        <ActivityRecord key={item.id} activity={activityOverride ?? item} />
      ))}
      <Body>
        {planner.activities[0]?.distance_meters ?? "No activity"} m retained
      </Body>
    </>
  );
}
async function renderReview(activityOverride?: Activity) {
  jest.mocked(loadActivities).mockResolvedValue([activity]);
  jest
    .mocked(loadPlanner)
    .mockResolvedValue({ sessions: [session], goal: null });
  return render(
    <PlannerProvider>
      <Harness activityOverride={activityOverride} />
    </PlannerProvider>,
  );
}

it("does not write before explicit link confirmation and applies the saved row", async () => {
  const saved = { ...activity, planned_session_id: sessionId };
  jest.mocked(linkActivityToSession).mockResolvedValue(saved);
  await renderReview();
  await fireEvent.press(
    screen.getByRole("button", { name: "Review workout match" }),
  );
  await fireEvent.press(screen.getByRole("button", { name: /Easy run/ }));
  await fireEvent.press(
    screen.getByRole("button", { name: /Review: Easy run/ }),
  );
  expect(linkActivityToSession).not.toHaveBeenCalled();
  expect(screen.getByText(/Confirm linking to Easy run/)).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: /Confirm: Easy run/ }),
  );
  expect(linkActivityToSession).toHaveBeenCalledWith(activityId, sessionId);
  expect(await screen.findByText(/Linked to Easy run/)).toBeTruthy();
  expect(screen.getByText("5000 m retained")).toBeTruthy();
});

it("unlinks only after confirmation and keeps actual metrics", async () => {
  const linked = { ...activity, planned_session_id: sessionId };
  jest.mocked(loadActivities).mockResolvedValue([linked]);
  jest
    .mocked(loadPlanner)
    .mockResolvedValue({ sessions: [session], goal: null });
  jest
    .mocked(unlinkActivityFromSession)
    .mockResolvedValue({ ...linked, planned_session_id: null });
  await render(
    <PlannerProvider>
      <Harness />
    </PlannerProvider>,
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Fix mistaken workout link" }),
  );
  expect(unlinkActivityFromSession).not.toHaveBeenCalled();
  await fireEvent.press(
    screen.getByRole("button", {
      name: "Confirm unlink and keep actual activity",
    }),
  );
  expect(unlinkActivityFromSession).toHaveBeenCalledWith(activityId, sessionId);
  expect(
    await screen.findByRole("button", { name: "Review workout match" }),
  ).toBeTruthy();
  expect(screen.getByText("5000 m retained")).toBeTruthy();
});

it("clears delete confirmation when opening workout review", async () => {
  await renderReview();
  await fireEvent.press(
    screen.getByRole("button", { name: "Delete incorrect activity" }),
  );
  expect(
    screen.getByText(/Delete this actual record permanently/),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Review workout match" }),
  );
  expect(
    screen.queryByText(/Delete this actual record permanently/),
  ).toBeNull();
});

it("retains editable feedback after a failed save and retries without changing metrics or link", async () => {
  jest
    .mocked(updateActivityFeedback)
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({
      ...activity,
      reported_fatigue: "unusually_tired",
      reported_pace_target: "missed",
      reported_effort: "harder",
      reported_discomfort: "mild",
    });
  await renderReview();
  await fireEvent.press(
    screen.getByRole("button", { name: "Add or edit workout feedback" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Unusually tired" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Missed pace target" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Harder than expected" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Mild discomfort" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Save workout feedback" }),
  );
  expect(await screen.findByText(/Your answers are retained/)).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Unusually tired" }).props
      .accessibilityState,
  ).toEqual(expect.objectContaining({ selected: true }));
  await fireEvent.press(
    screen.getByRole("button", { name: "Save workout feedback" }),
  );
  expect(updateActivityFeedback).toHaveBeenCalledTimes(2);
  expect(updateActivityFeedback).toHaveBeenLastCalledWith(
    activityId,
    {
      reported_fatigue: "unusually_tired",
      reported_pace_target: "missed",
      reported_effort: "harder",
      reported_discomfort: "mild",
    },
    {
      reported_fatigue: null,
      reported_pace_target: null,
      reported_effort: null,
      reported_discomfort: null,
    },
  );
  expect(await screen.findByText("5000 m retained")).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Review workout match" }),
  ).toBeTruthy();
});

it("keeps the edit baseline from opening while link and remote feedback update", async () => {
  jest.mocked(loadActivities).mockResolvedValue([activity]);
  jest
    .mocked(loadPlanner)
    .mockResolvedValue({ sessions: [session], goal: null });
  jest.mocked(updateActivityFeedback).mockResolvedValue({
    ...activity,
    planned_session_id: sessionId,
    reported_fatigue: "unusually_tired",
  });
  const view = await renderReview();
  await fireEvent.press(
    view.getByRole("button", { name: "Add or edit workout feedback" }),
  );
  await fireEvent.press(view.getByRole("button", { name: "Unusually tired" }));
  view.rerender(
    <PlannerProvider>
      <Harness
        activityOverride={{
          ...activity,
          planned_session_id: sessionId,
          reported_fatigue: "usual",
        }}
      />
    </PlannerProvider>,
  );
  await fireEvent.press(
    view.getByRole("button", { name: "Save workout feedback" }),
  );
  expect(updateActivityFeedback).toHaveBeenCalledWith(
    activityId,
    expect.objectContaining({ reported_fatigue: "unusually_tired" }),
    {
      reported_fatigue: null,
      reported_pace_target: null,
      reported_effort: null,
      reported_discomfort: null,
    },
  );
});
