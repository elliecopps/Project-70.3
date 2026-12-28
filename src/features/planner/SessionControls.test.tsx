import { fireEvent, render, screen } from "@testing-library/react-native";
import { SessionControls } from "./SessionControls";
import type { SessionRow } from "./schema";

const mockPrepareUndo = jest.fn();
const mockUndoMove = jest.fn();
const mockSetSession = jest.fn();
const mockEditWorkout = jest.fn();
jest.mock("./repository", () => ({
  editWorkout: (...args: unknown[]) => mockEditWorkout(...args),
  prepareUndo: (...args: unknown[]) => mockPrepareUndo(...args),
  undoMove: (...args: unknown[]) => mockUndoMove(...args),
}));
jest.mock("./PlannerProvider", () => ({
  usePlanner: () => ({ setSession: mockSetSession, activities: [] }),
}));

const session: SessionRow = {
  id: "40000000-0000-4000-8000-000000000005",
  title: "Personal ride",
  sport: "bike",
  scheduled_date: "2027-01-06",
  scheduled_time: "09:00",
  time_zone: "UTC",
  status: "planned",
  workout_steps: [],
};
const target = {
  changeId: "40000000-0000-4000-8000-000000000006",
  previousDate: "2027-01-05",
  previousTime: null,
  previousTimeZone: "America/Chicago",
  currentDate: "2027-01-06",
  currentTime: "09:00",
  currentTimeZone: "UTC",
};

beforeEach(() => {
  mockPrepareUndo.mockReset();
  mockUndoMove.mockReset();
  mockSetSession.mockReset();
  mockEditWorkout.mockReset();
});

it("edits structured steps, preserves IDs, and omits blank optional values", async () => {
  const workout = {
    ...session,
    workout_steps: [
      {
        id: "warmup",
        label: "Warm up",
        instruction: "Easy",
        distanceMeters: 400,
        restSeconds: 0,
      },
    ],
  };
  mockEditWorkout.mockResolvedValue(workout);
  await render(<SessionControls session={workout} />);
  await fireEvent.changeText(
    screen.getByLabelText("Step 1 name"),
    "Easy warm up",
  );
  await fireEvent.changeText(
    screen.getByLabelText("Step 1 instruction"),
    "Swim gently",
  );
  expect(
    screen.getByText(/Easy warm up: 400 meters, then rest for 0 seconds/),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Save workout details" }),
  );
  expect(mockEditWorkout).toHaveBeenCalledWith(
    workout,
    "Personal ride",
    [
      {
        id: "warmup",
        label: "Easy warm up",
        instruction: "Swim gently",
        distanceMeters: 400,
        restSeconds: 0,
      },
    ],
    "planned",
  );
});

it("keeps invalid drafts visible and does not persist them", async () => {
  const workout = {
    ...session,
    workout_steps: [
      { id: "main", label: "Main", instruction: "Ride steadily" },
    ],
  };
  await render(<SessionControls session={workout} />);
  await fireEvent.changeText(
    screen.getByLabelText("Step 1 repeats (optional)"),
    "0",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Save workout details" }),
  );
  expect(mockEditWorkout).not.toHaveBeenCalled();
  expect(screen.getByLabelText("Step 1 repeats (optional)").props.value).toBe(
    "0",
  );
  expect(screen.getByRole("alert").props.children).toMatch(/Step 1 repeats/);
});

it("skips using persisted details without submitting unsaved edits", async () => {
  const workout = {
    ...session,
    workout_steps: [
      { id: "main", label: "Main", instruction: "Ride steadily" },
    ],
  };
  mockEditWorkout.mockResolvedValue({ ...workout, status: "skipped" });
  await render(<SessionControls session={workout} />);
  await fireEvent.changeText(
    screen.getByLabelText("Workout title"),
    "Unsaved title",
  );
  await fireEvent.changeText(
    screen.getByLabelText("Step 1 name"),
    "Unsaved step",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Mark workout skipped" }),
  );
  expect(mockEditWorkout).toHaveBeenCalledWith(
    workout,
    workout.title,
    workout.workout_steps,
    "skipped",
  );
});

it("retains the reviewed audit target when retrying after a lost response", async () => {
  mockPrepareUndo.mockResolvedValue(target);
  mockUndoMove
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ ...session, scheduled_date: "2027-01-05" });
  await render(<SessionControls session={session} />);

  await fireEvent.press(
    screen.getByRole("button", { name: "Review last manual schedule move" }),
  );
  expect(
    await screen.findByText(
      /schedule change from 2027-01-06 back to 2027-01-05/i,
    ),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Confirm undo schedule move" }),
  );
  expect(
    await screen.findByText(/Check your connection and try again/),
  ).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Confirm undo schedule move" }),
  );
  expect(await screen.findByText(/Previous schedule restored/)).toBeTruthy();
  expect(mockUndoMove).toHaveBeenNthCalledWith(1, session.id, target);
  expect(mockUndoMove).toHaveBeenNthCalledWith(2, session.id, target);
});
