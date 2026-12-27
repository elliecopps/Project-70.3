import { fireEvent, render, screen } from "@testing-library/react-native";
import { SessionControls } from "./SessionControls";
import type { SessionRow } from "./schema";

const mockPrepareUndo = jest.fn();
const mockUndoMove = jest.fn();
const mockSetSession = jest.fn();
jest.mock("./repository", () => ({
  editWorkout: jest.fn(),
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
    await screen.findByText(/2027-01-06 at 09:00 \(UTC\) to 2027-01-05/),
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
