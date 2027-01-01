import { fireEvent, render, screen } from "@testing-library/react-native";
import { PlannerProvider } from "./PlannerProvider";
import { PersonalCalendar, PersonalToday } from "./PlannerScreens";
import { shiftDate, todayInZone } from "./schema";
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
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
beforeEach(() => {
  mockLoad.mockReset();
  mockMove.mockReset();
  mockPush.mockClear();
});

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
    screen.getByRole("button", { name: /^Move workout: Personal swim,/ }),
  );
  await fireEvent.changeText(
    screen.getByLabelText("Destination date (YYYY-MM-DD)"),
    shiftDate(date, 1),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Confirm move" }));
  expect(
    await screen.findByText(/request could not be completed/),
  ).toBeTruthy();
  expect(
    screen.getByLabelText("Destination date (YYYY-MM-DD)").props.value,
  ).toBe(shiftDate(date, 1));
  mockMove.mockResolvedValueOnce({
    ...workout,
    scheduled_date: shiftDate(date, 1),
    scheduled_time: null,
  });
  await fireEvent.press(screen.getByRole("button", { name: "Confirm move" }));
  expect(await screen.findByText("Workout moved and saved.")).toBeTruthy();
  expect(mockMove).toHaveBeenLastCalledWith(workout, shiftDate(date, 1));
});

it("opens the dedicated workout detail for the personal Today workout", async () => {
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
  expect(mockPush).toHaveBeenCalledWith({
    pathname: "/workout",
    params: { id: "40000000-0000-4000-8000-000000000005" },
  });
});

it("explains stale schedule conflicts and keeps the move sheet open for review", async () => {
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
  mockMove.mockRejectedValueOnce(
    Object.assign(new Error("stale"), { code: "40001" }),
  );
  await render(
    <PlannerProvider>
      <PersonalCalendar />
    </PlannerProvider>,
  );
  await fireEvent.press(
    screen.getByRole("button", { name: /^Move workout: Personal swim,/ }),
  );
  await fireEvent.changeText(
    screen.getByLabelText("Destination date (YYYY-MM-DD)"),
    shiftDate(date, 1),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Confirm move" }));
  expect(
    await screen.findByText(/changed since you opened Move.*refresh training/),
  ).toBeTruthy();
  expect(
    screen.getByLabelText("Destination date (YYYY-MM-DD)").props.value,
  ).toBe(shiftDate(date, 1));
});

it("opens untimed moves without assigning midnight or a default time and preserves cancel", async () => {
  const date = todayInZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const companionDate = shiftDate(
    date,
    new Date(`${date}T12:00:00Z`).getUTCDay() === 0 ? -1 : 1,
  );
  const workout = {
    id: "40000000-0000-4000-8000-000000000004",
    title: "Untimed strength",
    sport: "strength",
    scheduled_date: date,
    scheduled_time: null,
    time_zone: "UTC",
    status: "planned",
    workout_steps: [{ id: "main", label: "Strength", instruction: "Lift" }],
  };
  const companion = {
    ...workout,
    id: "40000000-0000-4000-8000-000000000010",
    title: "Companion run",
    sport: "run",
    scheduled_date: companionDate,
  };
  mockLoad.mockResolvedValue({ sessions: [workout, companion], goal: null });
  await render(
    <PlannerProvider>
      <PersonalCalendar />
    </PlannerProvider>,
  );
  await fireEvent.press(
    screen.getByRole("button", { name: /^Move workout: Untimed strength,/ }),
  );
  expect(screen.getByText(`Originally scheduled ${date}`)).toBeTruthy();
  expect(screen.getByText("BEFORE")).toBeTruthy();
  expect(screen.getByText("AFTER")).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Confirm move" }).props
      .accessibilityState.disabled,
  ).toBe(true);
  await fireEvent.press(screen.getByRole("button", { name: "Cancel move" }));
  expect(mockMove).not.toHaveBeenCalled();
  expect(screen.queryByText("Move Untimed strength")).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Mark workout skipped" }),
  ).toBeNull();
  expect(screen.getByText("Untimed strength")).toBeTruthy();
  expect(screen.getByText("Companion run")).toBeTruthy();
});

it("keeps skip, restore, and undo controls behind an explicit Manage workout action", async () => {
  const date = todayInZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const workout = {
    id: "40000000-0000-4000-8000-000000000009",
    title: "Personal swim",
    sport: "swim",
    scheduled_date: date,
    scheduled_time: null,
    time_zone: "UTC",
    status: "planned",
    workout_steps: [{ id: "main", label: "Easy", instruction: "Swim easily" }],
  };
  mockLoad.mockResolvedValue({ sessions: [workout], goal: null });
  await render(
    <PlannerProvider>
      <PersonalCalendar />
    </PlannerProvider>,
  );
  expect(
    screen.getByRole("button", { name: "Manage workout: Personal swim" }),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Manage workout: Personal swim" }),
  );
  expect(
    screen.getByRole("button", { name: "Mark workout skipped" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Review last manual schedule move" }),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Close workout editor" }),
  );
  expect(
    screen.queryByRole("button", { name: "Mark workout skipped" }),
  ).toBeNull();
});

it("allows a date-only move to preserve an untimed session", async () => {
  const date = todayInZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const workout = {
    id: "40000000-0000-4000-8000-000000000004",
    title: "Untimed strength",
    sport: "strength",
    scheduled_date: date,
    scheduled_time: null,
    time_zone: "UTC",
    status: "planned",
    workout_steps: [{ id: "main", label: "Strength", instruction: "Lift" }],
  };
  mockLoad.mockResolvedValue({ sessions: [workout], goal: null });
  const newDate = shiftDate(date, 1);
  mockMove.mockResolvedValueOnce({ ...workout, scheduled_date: newDate });
  await render(
    <PlannerProvider>
      <PersonalCalendar />
    </PlannerProvider>,
  );
  await fireEvent.press(
    screen.getByRole("button", { name: /^Move workout: Untimed strength,/ }),
  );
  await fireEvent.changeText(
    screen.getByLabelText("Destination date (YYYY-MM-DD)"),
    newDate,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Confirm move" }));
  expect(mockMove).toHaveBeenCalledWith(workout, newDate);
  expect(await screen.findByText("Workout moved and saved.")).toBeTruthy();
});

it("converts legacy timed sessions to the day-only schedule when moved", async () => {
  const date = todayInZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const workout = {
    id: "40000000-0000-4000-8000-000000000004",
    title: "Timed swim",
    sport: "swim",
    scheduled_date: date,
    scheduled_time: "08:00:15.123456",
    time_zone: "UTC",
    status: "planned",
    workout_steps: [{ id: "main", label: "Easy", instruction: "Swim easily" }],
  };
  mockLoad.mockResolvedValue({ sessions: [workout], goal: null });
  const newDate = shiftDate(date, 1);
  mockMove.mockResolvedValueOnce({
    ...workout,
    scheduled_date: newDate,
    scheduled_time: null,
  });
  await render(
    <PlannerProvider>
      <PersonalCalendar />
    </PlannerProvider>,
  );
  await fireEvent.press(
    screen.getByRole("button", { name: /^Move workout: Timed swim,/ }),
  );
  await fireEvent.changeText(
    screen.getByLabelText("Destination date (YYYY-MM-DD)"),
    newDate,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Confirm move" }));
  expect(mockMove).toHaveBeenCalledWith(workout, newDate);
});
