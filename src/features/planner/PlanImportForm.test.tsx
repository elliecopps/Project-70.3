import { fireEvent, render, screen } from "@testing-library/react-native";
import { PlanImportForm } from "./PlannerForms";
import type { SessionRow, WorkoutInput } from "./schema";

const mockImport = jest.fn();
jest.mock("./repository", () => ({
  importPlan: (...args: unknown[]) => mockImport(...args),
}));

const ride: WorkoutInput = {
  title: "Example ride",
  sport: "bike",
  date: "2027-04-05",
  time: "08:00",
  timeZone: "America/Chicago",
  steps: [{ id: "a", label: "Main", instruction: "Ride at a steady effort." }],
};

const existing: SessionRow = {
  id: "10000000-0000-4000-8000-000000000001",
  title: "Existing ride",
  sport: "bike",
  scheduled_date: ride.date,
  scheduled_time: null,
  time_zone: ride.timeZone,
  status: "planned",
  workout_steps: ride.steps,
};

async function preview(workouts: WorkoutInput[]) {
  await fireEvent.changeText(
    screen.getByLabelText("Plan JSON"),
    JSON.stringify({ name: "Example plan", workouts }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Preview plan" }));
}

beforeEach(() => {
  mockImport.mockReset();
  mockImport.mockResolvedValue("10000000-0000-4000-8000-000000000099");
});

it("requires explicit append after reviewing loaded and file matches", async () => {
  const onImported = jest.fn().mockResolvedValue(undefined);
  await render(
    <PlanImportForm
      onImported={onImported}
      sessions={[existing]}
      calendarReady
    />,
  );
  const repeated = { ...ride, date: "2027-04-07" };
  await preview([ride, repeated, repeated]);
  expect(screen.getByText("Possible duplicate workouts")).toBeTruthy();
  expect(
    screen.getAllByText(/Matches the date, sport, and timezone/),
  ).toHaveLength(1);
  expect(screen.getAllByText(/Another workout in this file/)).toHaveLength(2);
  expect(mockImport).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole("button", { name: "Cancel import" }));
  expect(mockImport).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Preview plan" }));
  await fireEvent.press(
    screen.getByRole("button", {
      name: "Append plan and keep existing workouts",
    }),
  );

  expect(mockImport).toHaveBeenCalledWith({
    name: "Example plan",
    workouts: [ride, repeated, repeated],
  });
  expect(onImported).toHaveBeenCalledWith(
    "10000000-0000-4000-8000-000000000099",
  );
});

it("keeps confirmation unavailable until Calendar is ready", async () => {
  const onImported = jest.fn();
  const { rerender } = await render(
    <PlanImportForm
      onImported={onImported}
      sessions={[]}
      calendarReady={false}
    />,
  );
  await preview([ride]);
  expect(
    screen.getByRole("button", { name: "Confirm plan import" }),
  ).toBeDisabled();
  await rerender(
    <PlanImportForm
      onImported={onImported}
      sessions={[{ ...existing, time_zone: "America/New_York" }]}
      calendarReady
    />,
  );
  expect(screen.queryByText("Possible duplicate workouts")).toBeNull();
  expect(
    screen.getByRole("button", { name: "Confirm plan import" }),
  ).toBeEnabled();
});
