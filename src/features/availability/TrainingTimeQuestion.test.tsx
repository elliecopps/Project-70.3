import { fireEvent, render, screen } from "@testing-library/react-native";
import { TrainingTimeQuestion } from "./TrainingTimeQuestion";

const mockLoad = jest.fn();
const mockSave = jest.fn();
jest.mock("./trainingTimeRepository", () => ({
  loadTrainingTime: (...args: unknown[]) => mockLoad(...args),
  saveTrainingTime: (...args: unknown[]) => mockSave(...args),
}));

beforeEach(() => {
  jest.resetAllMocks();
  mockLoad.mockResolvedValue({ minutes: null, revision: null });
  mockSave.mockResolvedValue({
    minutes: [0, null, 60, null, 30, null, null],
    revision: "rev-2",
  });
});

it("offers an optional skip without writing, then saves explicit zero and unknown separately", async () => {
  await render(<TrainingTimeQuestion ownerId="athlete-a" />);
  await screen.findByRole("button", { name: "Set training time" });
  expect(
    screen.getByText(
      "Skipping leaves your training time unknown and saves nothing.",
    ),
  ).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Skip for now" }));
  expect(screen.getByText("Skipped for now · not saved")).toBeTruthy();
  expect(mockSave).not.toHaveBeenCalled();

  await fireEvent.press(
    screen.getByRole("button", { name: "Set training time" }),
  );
  await fireEvent.changeText(
    screen.getByLabelText(/Monday usual minutes available/),
    "0",
  );
  await fireEvent.changeText(
    screen.getByLabelText(/Wednesday usual minutes available/),
    "60",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Save training time" }),
  );

  expect(mockSave).toHaveBeenCalledWith(
    "athlete-a",
    [0, null, 60, null, null, null, null],
    null,
  );
  expect(
    await screen.findByText("Mon 0 min · Wed 60 min · Fri 30 min"),
  ).toBeTruthy();
});

it("rejects invalid values and keeps the draft available", async () => {
  await render(<TrainingTimeQuestion ownerId="athlete-a" />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "Set training time" }),
  );
  const monday = screen.getByLabelText(/Monday usual minutes available/);
  await fireEvent.changeText(monday, "1441");
  await fireEvent.press(
    screen.getByRole("button", { name: "Save training time" }),
  );
  expect(screen.getByRole("alert").props.children).toMatch(/0 to 1440/);
  expect(monday.props.value).toBe("1441");
  expect(mockSave).not.toHaveBeenCalled();
});

it("refreshes after a stale revision before allowing another save", async () => {
  mockLoad
    .mockResolvedValueOnce({
      minutes: [20, null, null, null, null, null, null],
      revision: "rev-1",
    })
    .mockResolvedValueOnce({
      minutes: [45, null, null, null, null, null, null],
      revision: "rev-2",
    });
  mockSave.mockResolvedValueOnce(null);
  await render(<TrainingTimeQuestion ownerId="athlete-a" />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "Edit training time" }),
  );
  await fireEvent.changeText(
    screen.getByLabelText(/Monday usual minutes available/),
    "30",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Save training time" }),
  );
  expect(
    screen.getByRole("button", { name: "Save training time" }),
  ).toBeDisabled();
  await fireEvent.press(
    screen.getByRole("button", { name: "Reload latest training time" }),
  );
  expect(await screen.findByDisplayValue("45")).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Save training time" }),
  ).toBeDisabled();
  await fireEvent.changeText(
    screen.getByLabelText(/Monday usual minutes available/),
    "50",
  );
  expect(
    screen.getByRole("button", { name: "Save training time" }),
  ).toBeEnabled();
});

it("surfaces load failures and retries", async () => {
  mockLoad
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ minutes: null, revision: null });
  await render(<TrainingTimeQuestion ownerId="athlete-a" />);
  expect(await screen.findByRole("alert")).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Retry loading training time" }),
  );
  expect(
    await screen.findByRole("button", { name: "Set training time" }),
  ).toBeTruthy();
});
