import { fireEvent, render, screen } from "@testing-library/react-native";
import { ActivityForm } from "./ActivityForm";
const mockRecord = jest.fn();
const mockSet = jest.fn();
jest.mock("./PlannerProvider", () => ({
  usePlanner: () => ({ setActivity: mockSet }),
}));
jest.mock("./activities", () => ({
  ...jest.requireActual("./activities"),
  recordActivity: (...args: unknown[]) => mockRecord(...args),
}));
it("keeps an offline draft and never copies plan values into actuals", async () => {
  const close = jest.fn();
  mockRecord.mockRejectedValueOnce(new Error("offline"));
  await render(<ActivityForm session={null} onClose={close} />);
  expect(screen.getByLabelText("Actual elapsed minutes").props.value).toBe("");
  await fireEvent.changeText(
    screen.getByLabelText("Actual elapsed minutes"),
    "20",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Unusually tired" }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "No pace target" }));
  await fireEvent.press(
    screen.getByRole("button", { name: "Save actual activity" }),
  );
  expect(close).not.toHaveBeenCalled();
  expect(screen.getByLabelText("Actual elapsed minutes").props.value).toBe(
    "20",
  );
  expect(mockRecord).toHaveBeenCalledWith(
    expect.objectContaining({
      elapsed_seconds: 1200,
      distance_meters: null,
      reported_fatigue: "unusually_tired",
      reported_pace_target: "no_target",
    }),
  );
  mockRecord.mockResolvedValueOnce({ id: "saved" });
  await fireEvent.press(
    screen.getByRole("button", { name: "Save actual activity" }),
  );
  expect(mockSet).toHaveBeenCalledWith({ id: "saved" });
  expect(close).toHaveBeenCalledWith(true);
});
