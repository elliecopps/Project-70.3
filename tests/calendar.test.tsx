import { fireEvent, render, screen } from "@testing-library/react-native";
import Calendar from "../app/(tabs)/calendar";
import Today from "../app/(tabs)/index";
import { demoSessions, trainingStore } from "../src/features/training/model";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));

function resetStore() {
  for (const session of demoSessions)
    trainingStore.moveSession(session.id, session.scheduledAt);
}

afterEach(() => {
  resetStore();
});

describe("training screen interactions", () => {
  it("opens the dedicated workout detail from demo Today", async () => {
    await render(<Today />);
    await fireEvent.press(screen.getByRole("button", { name: "View workout" }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/workout",
      params: { id: "demo-swim" },
    });
  });

  it("can cancel a reschedule without changing shared state", async () => {
    await render(<Calendar />);
    await fireEvent.press(
      screen.getByRole("button", { name: /^Wed, Dec 30,/ }),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Swim A · easy technique, swim" }),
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
      screen.getByRole("button", { name: /^Wed, Dec 30,/ }),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Swim A · easy technique, swim" }),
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
    expect(
      screen.getByRole("button", {
        name: /Swim A · easy technique.*January 1/,
      }),
    ).toBeTruthy();
    expect(screen.getByText("Easy indoor ride")).toBeTruthy();
  });
});
