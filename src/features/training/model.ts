export type Sport = "swim" | "bike" | "run" | "strength";
export type LocalDate = `${number}-${number}-${number}`;
export type LocalTime = `${number}:${number}`;
export type ScheduledAt = Readonly<{
  date: LocalDate;
  time: LocalTime;
  timeZone: string;
}>;
export const demoTimeZone = "America/Chicago";
export type WorkoutStep = Readonly<{
  id: string;
  label: string;
  distanceMeters?: number;
  durationMinutes?: number;
  repeats?: number;
  restSeconds?: number;
  instruction: string;
}>;
export type PlannedSession = Readonly<{
  id: string;
  scheduledAt: ScheduledAt;
  sport: Sport;
  title: string;
  summary: string;
  poolLengthMeters?: number;
  steps: readonly WorkoutStep[];
}>;
const initialSessions: readonly PlannedSession[] = [
  {
    id: "demo-swim",
    scheduledAt: { date: "2026-12-30", time: "07:00", timeZone: demoTimeZone },
    sport: "swim",
    title: "Swim A · easy technique",
    summary: "600 m · 25 m pool",
    poolLengthMeters: 25,
    steps: [
      {
        id: "warmup",
        label: "Warm up",
        distanceMeters: 100,
        instruction: "Swim easily. Focus on relaxed breathing.",
      },
      {
        id: "drill",
        label: "Technique",
        distanceMeters: 50,
        repeats: 8,
        restSeconds: 20,
        instruction:
          "Swim 25 m with a loose fist, then 25 m normally. Rest 20 seconds after each 50 m.",
      },
      {
        id: "cooldown",
        label: "Cool down",
        distanceMeters: 100,
        instruction: "Swim easily and finish relaxed.",
      },
    ],
  },
  {
    id: "demo-bike",
    scheduledAt: { date: "2026-12-31", time: "17:30", timeZone: demoTimeZone },
    sport: "bike",
    title: "Easy indoor ride",
    summary: "30 min · comfortable effort",
    steps: [
      {
        id: "ride",
        label: "Steady spin",
        durationMinutes: 30,
        instruction:
          "Keep the effort conversational. This is an easy ride, not a speed test.",
      },
    ],
  },
  {
    id: "demo-run",
    scheduledAt: { date: "2027-01-01", time: "09:00", timeZone: demoTimeZone },
    sport: "run",
    title: "Your self-directed run",
    summary: "Run session chosen by you",
    steps: [
      {
        id: "run",
        label: "Your run",
        instruction:
          "Follow your own running plan. The app does not prescribe run sessions.",
      },
    ],
  },
  {
    id: "demo-lift",
    scheduledAt: { date: "2027-01-02", time: "10:00", timeZone: demoTimeZone },
    sport: "strength",
    title: "Lift B",
    summary: "About 20 min",
    steps: [
      {
        id: "hip",
        label: "Hip thrust",
        repeats: 2,
        instruction: "Do 10 controlled repetitions, resting as needed.",
      },
      {
        id: "split",
        label: "Split squat",
        repeats: 2,
        instruction: "Do 8 repetitions per leg with steady balance.",
      },
    ],
  },
  {
    id: "demo-long-bike",
    scheduledAt: { date: "2027-01-03", time: "09:00", timeZone: demoTimeZone },
    sport: "bike",
    title: "Long easy ride",
    summary: "60 min · conversational",
    steps: [
      {
        id: "long",
        label: "Steady ride",
        durationMinutes: 60,
        instruction:
          "Ride at an easy conversational effort. Take water and fuel as needed.",
      },
    ],
  },
];
export { initialSessions as demoSessions };
export function createTrainingStore(
  seed: readonly PlannedSession[] = initialSessions,
) {
  let sessions = [...seed];
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => sessions,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    moveSession(id: string, scheduledAt: ScheduledAt) {
      if (!sessions.some((session) => session.id === id))
        throw new Error("Session not found");
      sessions = sessions.map((session) =>
        session.id === id ? { ...session, scheduledAt } : session,
      );
      listeners.forEach((listener) => listener());
    },
  };
}
export const trainingStore = createTrainingStore();
export function formatDate(date: LocalDate): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
export function weekDates(start: LocalDate): LocalDate[] {
  const date = new Date(`${start}T12:00:00Z`);
  return Array.from({ length: 7 }, (_, index) => {
    const current = new Date(date);
    current.setUTCDate(date.getUTCDate() + index);
    return `${current.getUTCFullYear()}-${String(current.getUTCMonth() + 1).padStart(2, "0")}-${String(current.getUTCDate()).padStart(2, "0")}` as LocalDate;
  });
}
