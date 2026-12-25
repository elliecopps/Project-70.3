import { useRouter } from "expo-router";
import { supabase } from "../../src/lib/supabase";
import { PersonalToday } from "../../src/features/planner/PlannerScreens";
import { Screen } from "../../src/components/ui/Screen";
import {
  TodayBrief,
  TodayGoal,
  TodayItem,
} from "../../src/features/planner/TodayBrief";
import { useTrainingSessions } from "../../src/app-state/useTrainingSessions";

function dateLabel(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}
function demoItem(
  session: ReturnType<typeof useTrainingSessions>[number],
): TodayItem {
  const steps = session.steps;
  const meters = steps.reduce(
    (sum, step) => sum + (step.distanceMeters ?? 0) * (step.repeats ?? 1),
    0,
  );
  const minutes = steps.reduce(
    (sum, step) => sum + (step.durationMinutes ?? 0) * (step.repeats ?? 1),
    0,
  );
  const summary =
    [
      meters ? `${meters.toLocaleString()} m` : "",
      minutes ? `${minutes} min` : "",
    ]
      .filter(Boolean)
      .join(" · ") || session.summary;
  const date = session.scheduledAt.date;
  const time = session.scheduledAt.time;
  return {
    ...session,
    summary,
    dateLabel: dateLabel(date),
    timeLabel: time ? time : "Time open",
    timeZoneLabel:
      session.scheduledAt.timeZone ===
      Intl.DateTimeFormat().resolvedOptions().timeZone
        ? undefined
        : session.scheduledAt.timeZone,
  };
}
function DemoToday() {
  const router = useRouter();
  const sessions = useTrainingSessions()
    .map(demoItem)
    .sort((a, b) =>
      `${a.scheduledAt.date}T${a.scheduledAt.time}`.localeCompare(
        `${b.scheduledAt.date}T${b.scheduledAt.time}`,
      ),
    );
  const today = "2026-12-30";
  const next = sessions.find((item) => item.scheduledAt.date === today);
  const later = next
    ? sessions.filter(
        (item) => item.scheduledAt.date === today && item.id !== next.id,
      )
    : sessions.filter((item) => item.scheduledAt.date > today);
  const raceDate = "2027-06-13";
  const days = Math.ceil(
    (Date.parse(`${raceDate}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) /
      86400000,
  );
  const goal: TodayGoal = {
    name: "70.3",
    date: raceDate,
    days,
    detail: "Half distance",
  };
  const weekStart = "2026-12-28";
  const plannedCount = sessions.filter(
    (item) =>
      item.scheduledAt.date >= weekStart &&
      item.scheduledAt.date < "2027-01-04",
  ).length;
  return (
    <Screen demo={false}>
      <TodayBrief
        dateLabel={dateLabel(today)}
        next={next}
        later={later}
        goal={goal}
        plannedCount={plannedCount}
        recordedCount={null}
        demo
        onCalendar={() => router.push("/(tabs)/calendar" as never)}
        onDetail={(id) => router.push({ pathname: "/workout", params: { id } })}
        onProgress={() => router.push("/(tabs)/progress" as never)}
      />
    </Screen>
  );
}

export default function Today() {
  return supabase ? <PersonalToday /> : <DemoToday />;
}
