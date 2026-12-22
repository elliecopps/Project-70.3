export type Sport = "swim" | "bike" | "run" | "strength";
export type PlannedSession = Readonly<{
  id: string;
  day: string;
  sport: Sport;
  title: string;
  detail: string;
  status: "planned";
}>;
// All records are invented for this local demo. They are never synced or persisted.
export const demoSessions: readonly PlannedSession[] = [
  {
    id: "demo-swim",
    day: "Monday",
    sport: "swim",
    title: "Easy swim",
    detail:
      "600 m · 25 m pool · 100 m easy, 8 × 50 m with 20 s rest, 100 m easy",
    status: "planned",
  },
  {
    id: "demo-bike",
    day: "Wednesday",
    sport: "bike",
    title: "Conversational ride",
    detail: "45 min · steady and comfortable",
    status: "planned",
  },
  {
    id: "demo-run",
    day: "Friday",
    sport: "run",
    title: "Your own run",
    detail: "Schedule your self-directed run",
    status: "planned",
  },
];
export const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;
export type Day = (typeof days)[number];
export function moveSession(
  sessions: readonly PlannedSession[],
  id: string,
  day: Day,
): PlannedSession[] {
  if (!sessions.some((session) => session.id === id))
    throw new Error("Session not found");
  return sessions.map((session) =>
    session.id === id ? { ...session, day } : session,
  );
}
