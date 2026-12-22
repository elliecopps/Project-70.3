import {
  createTrainingStore,
  demoSessions,
  formatDate,
  weekDates,
} from "./model";

describe("date-based training schedule", () => {
  it("builds seven calendar dates using UTC calendar arithmetic", () => {
    expect(weekDates("2026-12-28")).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
    expect(formatDate("2027-01-01")).toBe("Fri, Jan 1");
  });

  it("notifies all subscribers so Today and Calendar read the same updated record", () => {
    const store = createTrainingStore(demoSessions);
    const todayReader = jest.fn(() => store.getSnapshot()[0]?.scheduledAt.date);
    const calendarReader = jest.fn(
      () => store.getSnapshot()[0]?.scheduledAt.date,
    );
    const stopToday = store.subscribe(todayReader);
    const stopCalendar = store.subscribe(calendarReader);
    store.moveSession("demo-swim", {
      date: "2027-01-01",
      time: "07:00",
      timeZone: "America/Chicago",
    });
    expect(todayReader).toHaveBeenCalledTimes(1);
    expect(calendarReader).toHaveBeenCalledTimes(1);
    expect(todayReader.mock.results[0]?.value).toBe("2027-01-01");
    expect(calendarReader.mock.results[0]?.value).toBe("2027-01-01");
    stopToday();
    stopCalendar();
  });

  it("moves one session while preserving its local scheduled time and other records", () => {
    const store = createTrainingStore(demoSessions);
    const bike = store.getSnapshot()[1];
    expect(bike).toBeDefined();
    store.moveSession("demo-bike", {
      date: "2027-01-02",
      time: "17:30",
      timeZone: "America/Chicago",
    });
    expect(store.getSnapshot()[1]?.scheduledAt).toEqual({
      date: "2027-01-02",
      time: "17:30",
      timeZone: "America/Chicago",
    });
    expect(store.getSnapshot()[0]).toEqual(demoSessions[0]);
  });

  it("rejects missing session identifiers", () => {
    const store = createTrainingStore(demoSessions);
    expect(() =>
      store.moveSession("missing", {
        date: "2027-01-01",
        time: "09:00",
        timeZone: "America/Chicago",
      }),
    ).toThrow("Session not found");
  });
});
