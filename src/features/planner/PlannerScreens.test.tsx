import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { PlannerProvider } from "./PlannerProvider";
import { PersonalCalendar, PersonalToday } from "./PlannerScreens";
import { todayInZone } from "./schema";
import { TodayBrief, TodayItem } from "./TodayBrief";
jest.mock("./activities", () => ({
  ...jest.requireActual("./activities"),
  loadActivities: () => Promise.resolve([]),
}));
const mockLoad = jest.fn();
const mockMove = jest.fn();
jest.mock("./repository", () => ({
  loadPlanner: () => mockLoad(),
  moveWorkout: (...args: unknown[]) => mockMove(...args),
}));
it("shares a confirmed server reschedule with Today and preserves state on failure", async () => {
  const date = todayInZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const workout = {
    id: "40000000-0000-4000-8000-000000000004",
    title: "Personal swim",
    sport: "swim",
    scheduled_date: date,
    scheduled_time: "07:00",
    time_zone: "UTC",
    status: "planned",
    workout_steps: [{ id: "main", label: "Easy", instruction: "Swim easily" }],
  };
  mockLoad.mockResolvedValue({ sessions: [workout], goal: null });
  mockMove.mockRejectedValueOnce(new Error("offline"));
  await render(
    <PlannerProvider>
      <PersonalCalendar />
      <PersonalToday />
    </PlannerProvider>,
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Reschedule workout" }),
  );
  await fireEvent.changeText(
    screen.getByLabelText("New workout time (HH:MM)"),
    "09:00",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Confirm move" }));
  expect(screen.getByText(/request could not be completed/)).toBeTruthy();
  mockMove.mockResolvedValueOnce({ ...workout, scheduled_time: "09:00" });
  await fireEvent.press(screen.getByRole("button", { name: "Confirm move" }));
  expect(screen.getByText("Workout moved and saved.")).toBeTruthy();
  expect(screen.getByText(/09:00 · Planned workout/)).toBeTruthy();
});

it("opens the existing activity form from the personal Today workout", async () => {
  const date = todayInZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  mockLoad.mockResolvedValue({
    sessions: [
      {
        id: "40000000-0000-4000-8000-000000000005",
        title: "Personal swim",
        sport: "swim",
        scheduled_date: date,
        scheduled_time: "07:00",
        time_zone: "UTC",
        status: "planned",
        workout_steps: [
          { id: "main", label: "Easy", instruction: "Swim easily" },
        ],
      },
    ],
    goal: null,
  });
  await render(
    <PlannerProvider>
      <PersonalToday />
    </PlannerProvider>,
  );
  await fireEvent.press(screen.getByRole("button", { name: "View workout" }));
  await fireEvent.press(
    screen.getByRole("button", { name: "Record activity" }),
  );
  expect(screen.getByText("Record Personal swim")).toBeTruthy();
  expect(screen.getByLabelText("Actual elapsed minutes")).toBeTruthy();
});

it("keeps an active recording form mounted when its workout leaves the hero", async () => {
  const workout: TodayItem = {
    id: "40000000-0000-4000-8000-000000000006",
    scheduledAt: {
      date: "2026-12-30" as `${number}-${number}-${number}`,
      time: "07:00" as `${number}:${number}`,
      timeZone: "UTC",
    },
    sport: "swim" as const,
    title: "Recorded swim",
    summary: "200 m",
    steps: [{ id: "main", label: "Easy", instruction: "Swim easily" }],
    dateLabel: "December 30, 2026",
    timeLabel: "07:00",
  };
  const props = {
    dateLabel: "Wednesday, December 30",
    next: workout,
    later: [],
    goal: null,
    plannedCount: 1,
    recordedCount: 0,
    recordingId: workout.id,
    recordForm: <Text>Draft cleanup recovery form</Text>,
  };
  const { rerender } = await render(<TodayBrief {...props} />);
  expect(screen.getByText("Draft cleanup recovery form")).toBeTruthy();
  rerender(<TodayBrief {...props} next={undefined} />);
  expect(screen.getByText("Draft cleanup recovery form")).toBeTruthy();
});
