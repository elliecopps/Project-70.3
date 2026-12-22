import { fireEvent, render, screen } from "@testing-library/react-native";
import Calendar from "../app/(tabs)/calendar";
import Today from "../app/(tabs)/index";
import { demoSessions, trainingStore } from "../src/features/training/model";

function resetStore() {
  for (const session of demoSessions)
    trainingStore.moveSession(session.id, session.scheduledAt);
}

afterEach(() => {
  resetStore();
});

describe("training screen interactions", () => {
  it("shows typed interval details when a workout is expanded", async () => {
    await render(<Today />);
    await fireEvent.press(
      screen.getByRole("button", {
        name: "Show instructions for Swim A · easy technique",
      }),
    );
    expect(screen.getByText("Technique · 8 rounds")).toBeTruthy();
    expect(screen.getByText("50 m · Rest 20 sec")).toBeTruthy();
    expect(screen.getByText(/loose fist/)).toBeTruthy();
  });

  it("can cancel a reschedule without changing shared state", async () => {
    await render(<Calendar />);
    await fireEvent.press(
      screen.getByRole("button", { name: "07:00 Swim A · easy technique" }),
    );
    expect(screen.getByText("Move Swim A · easy technique")).toBeTruthy();
    await fireEvent.press(
      screen.getByRole("button", { name: "Cancel rescheduling" }),
    );
    expect(trainingStore.getSnapshot()[0]?.scheduledAt.date).toBe("2026-12-30");
  });

  it("requires a date, confirms a move, and makes it visible on Today", async () => {
    const { unmount } = await render(<Calendar />);
    await fireEvent.press(
      screen.getByRole("button", { name: "07:00 Swim A · easy technique" }),
    );
    const confirm = screen.getByRole("button", {
      name: "Confirm rescheduling",
    });
    expect(confirm.props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByRole("button", { name: "Fri, Jan 1" }));
    await fireEvent.press(
      screen.getByRole("button", { name: "Confirm rescheduling" }),
    );
    expect(screen.getByText(/Moved Swim A.*Fri, Jan 1/)).toBeTruthy();
    expect(trainingStore.getSnapshot()[0]?.scheduledAt.date).toBe("2027-01-01");
    await unmount();
    await render(<Today />);
    expect(screen.getByText("Next workout")).toBeTruthy();
    expect(screen.getByText("Easy indoor ride")).toBeTruthy();
  });
});
