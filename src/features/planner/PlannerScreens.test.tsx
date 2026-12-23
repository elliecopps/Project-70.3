import { fireEvent, render, screen } from "@testing-library/react-native";
import { PlannerProvider } from "./PlannerProvider";
import { PersonalCalendar, PersonalToday } from "./PlannerScreens";
import { todayInZone } from "./schema";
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
    id: "40000000-0000-0000-0000-000000000004",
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
  expect(screen.getAllByText(/09:00 · Scheduled workout/)).toHaveLength(2);
});
