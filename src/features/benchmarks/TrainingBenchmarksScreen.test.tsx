import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { TrainingBenchmarksScreen } from "./TrainingBenchmarksScreen";

const mockList = jest.fn();
const mockSave = jest.fn();
jest.mock("./repository", () => ({
  BenchmarkSaveRejectedError: class BenchmarkSaveRejectedError extends Error {},
  createTrainingBenchmarkRepository: () => ({ list: mockList, save: mockSave }),
}));
jest.mock("../../lib/supabase", () => ({ backend: () => ({}) }));
jest.mock("../account/AccountProvider", () => ({
  useAccount: () => ({
    session: { user: { id: "11111111-1111-4111-8111-111111111111" } },
  }),
}));

beforeEach(() => {
  mockList.mockResolvedValue([]);
  mockSave.mockReset();
});

it("reviews a measured result before saving and shows it in history", async () => {
  await render(<TrainingBenchmarksScreen onBack={jest.fn()} />);
  await waitFor(() =>
    expect(screen.getByText(/No benchmarks yet/)).toBeTruthy(),
  );
  await fireEvent.changeText(
    screen.getByLabelText("Distance (meters)"),
    "5000",
  );
  await fireEvent.changeText(
    screen.getByLabelText("Elapsed time (m:ss or h:mm:ss)"),
    "25:00",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Review benchmark" }),
  );
  expect(
    screen.getByText(/Recorded result · Run · 5000 m in 25:00/),
  ).toBeTruthy();
  expect(mockSave).not.toHaveBeenCalled();
  mockSave.mockResolvedValue({
    id: "22222222-2222-4222-8222-222222222222",
    createdAt: "2026-05-14T12:00:00Z",
    kind: "run",
    observedOn: "2026-05-14",
    distanceMeters: 5000,
    elapsedSeconds: 1500,
  });
  await fireEvent.press(screen.getByRole("button", { name: "Save benchmark" }));
  await waitFor(() =>
    expect(screen.getByText("Benchmark saved to your history.")).toBeTruthy(),
  );
  expect(mockSave).toHaveBeenCalledWith(
    expect.objectContaining({
      kind: "run",
      distanceMeters: 5000,
      elapsedSeconds: 1500,
    }),
    expect.any(String),
  );
});

it("does not advance from review with invalid measurements", async () => {
  await render(<TrainingBenchmarksScreen onBack={jest.fn()} />);
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Review benchmark" }),
    ).toBeTruthy(),
  );
  await fireEvent.changeText(screen.getByLabelText("Distance (meters)"), "0");
  await fireEvent.press(
    screen.getByRole("button", { name: "Review benchmark" }),
  );
  expect(mockSave).not.toHaveBeenCalled();
  expect(screen.getByText(/Measurements need attention/)).toBeTruthy();
});

it("retries an ambiguous save with the same request id and exact measurement", async () => {
  await render(<TrainingBenchmarksScreen onBack={jest.fn()} />);
  await waitFor(() =>
    expect(screen.getByText(/No benchmarks yet/)).toBeTruthy(),
  );
  await fireEvent.changeText(
    screen.getByLabelText("Distance (meters)"),
    "5000",
  );
  await fireEvent.changeText(
    screen.getByLabelText("Elapsed time (m:ss or h:mm:ss)"),
    "25:00",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Review benchmark" }),
  );
  mockSave
    .mockRejectedValueOnce(new Error("network interrupted"))
    .mockResolvedValueOnce({
      id: "22222222-2222-4222-8222-222222222222",
      createdAt: "2026-05-14T12:00:00Z",
      kind: "run",
      observedOn: "2026-05-14",
      distanceMeters: 5000,
      elapsedSeconds: 1500,
    });
  await fireEvent.press(screen.getByRole("button", { name: "Save benchmark" }));
  await waitFor(() =>
    expect(screen.getByText(/Could not confirm the save/)).toBeTruthy(),
  );
  expect(
    screen.getByRole("button", { name: "Edit measurements" }),
  ).toBeDisabled();
  await fireEvent.press(screen.getByRole("button", { name: "Save benchmark" }));
  await waitFor(() =>
    expect(screen.getByText("Benchmark saved to your history.")).toBeTruthy(),
  );
  expect(mockSave.mock.calls[1]?.[1]).toBe(mockSave.mock.calls[0]?.[1]);
});
