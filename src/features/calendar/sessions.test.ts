import { describe, expect, it } from "vitest";
import { demoSessions, moveSession } from "./sessions";
describe("moveSession", () => {
  it("moves only the selected planned session without mutating the source", () => {
    const moved = moveSession(demoSessions, "demo-swim", "Thursday");
    expect(moved[0].day).toBe("Thursday");
    expect(moved[1]).toEqual(demoSessions[1]);
    expect(demoSessions[0].day).toBe("Monday");
  });
  it("rejects an unknown session", () => {
    expect(() => moveSession(demoSessions, "missing", "Monday")).toThrow(
      "Session not found",
    );
  });
});
