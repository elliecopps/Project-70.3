import { useMemo } from "react";
import { View } from "react-native";
import { Action } from "../../components/ui/Form";
import { Body, Card } from "../../components/ui/Screen";
import type { Activity } from "../planner/activities";
import {
  mondayOf,
  shiftDate,
  sportSchema,
  todayInZone,
  type SessionRow,
} from "../planner/schema";
import { formatDuration } from "../planner/WeeklyComparison";

const labels = {
  manual: "manual reported",
  tcx: "TCX lap",
  fit: "FIT elapsed",
} as const;
const sources = ["manual", "tcx", "fit"] as const;

export function RecentTrainingEvidence({
  activities,
  sessions,
  thisWeek,
  timeZone,
  baseline,
  refreshBaseline,
  busy,
}: {
  activities: readonly Activity[];
  sessions: readonly SessionRow[];
  thisWeek: string;
  timeZone: string;
  baseline: string | null | undefined;
  refreshBaseline: () => void;
  busy: boolean;
}) {
  const weeks = useMemo(() => {
    const starts = [1, 2, 3, 4].map((offset) =>
      shiftDate(thisWeek, -7 * offset),
    );
    const byWeek = new Map(starts.map((date) => [date, [] as Activity[]]));
    const linked = new Set<string>();
    const earliest = starts[3];
    const firstPossibleStart = Date.parse(shiftDate(earliest, -1));
    const lastPossibleStart = Date.parse(shiftDate(thisWeek, 1));
    const asOf = new Date();
    for (const activity of activities) {
      const start = new Date(activity.started_at);
      if (start > asOf) continue;
      if (activity.planned_session_id) linked.add(activity.planned_session_id);
      if (
        start.getTime() < firstPossibleStart ||
        start.getTime() >= lastPossibleStart
      )
        continue;
      const localDate = todayInZone(timeZone, start);
      byWeek.get(mondayOf(localDate))?.push(activity);
    }
    const unconfirmed = new Map<string, number>();
    for (const session of sessions) {
      if (
        session.scheduled_date < earliest ||
        session.scheduled_date >= thisWeek ||
        session.status !== "planned" ||
        linked.has(session.id)
      )
        continue;
      const week = mondayOf(session.scheduled_date);
      unconfirmed.set(week, (unconfirmed.get(week) ?? 0) + 1);
    }
    return starts.map((week) => ({
      week,
      items: byWeek.get(week) ?? [],
      unconfirmed: unconfirmed.get(week) ?? 0,
    }));
  }, [activities, sessions, thisWeek, timeZone]);

  return (
    <Card title="Recent training evidence">
      <Body>
        Four completed weeks in {timeZone}. Each activity appears in the week of
        its recorded start.
      </Body>
      {baseline === null ? (
        <Body>Current training baseline could not be checked.</Body>
      ) : baseline !== undefined && !baseline.trim() ? (
        <Body>
          Current training baseline has not been recorded in coaching context.
        </Body>
      ) : null}
      <Action
        title="Refresh baseline status"
        onPress={refreshBaseline}
        disabled={busy || baseline === undefined}
      />
      {weeks.map(({ week, items, unconfirmed }) => {
        const unlinked = items.filter(
          ({ planned_session_id }) => planned_session_id === null,
        ).length;
        return (
          <View key={week}>
            <Body>Week of {week}</Body>
            {items.length === 0 && (
              <Body>No completed activities recorded.</Body>
            )}
            {sportSchema.options.map((sport) => {
              const sportItems = items.filter((item) => item.sport === sport);
              if (sportItems.length === 0) return null;
              const breakdown = sources.flatMap((source) => {
                const matching = sportItems.filter(
                  (item) => item.source === source,
                );
                if (matching.length === 0) return [];
                const seconds = matching.reduce(
                  (sum, item) => sum + item.elapsed_seconds,
                  0,
                );
                return [
                  `${labels[source]}: ${matching.length}, ${formatDuration(seconds)}`,
                ];
              });
              return (
                <Body key={sport}>
                  {sport}: {sportItems.length} recorded{" "}
                  {sportItems.length === 1 ? "activity" : "activities"} ·{" "}
                  {breakdown.join(" · ")}
                </Body>
              );
            })}
            {unlinked > 0 && (
              <Body>Unlinked recorded activities: {unlinked}</Body>
            )}
            {unconfirmed > 0 && (
              <Body>
                Planned workouts without a confirmed activity: {unconfirmed}
              </Body>
            )}
          </View>
        );
      })}
      <Body>
        Training tolerance requires the athlete’s feedback as well as recorded
        activity.
      </Body>
    </Card>
  );
}
