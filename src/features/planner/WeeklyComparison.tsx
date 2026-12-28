import { useState } from "react";
import type { ReactNode } from "react";
import { useProfileTrainingSettings } from "../account/ProfileContext";
import { StyleSheet, Text, View } from "react-native";
import { Action } from "../../components/ui/Form";
import { Body, Card } from "../../components/ui/Screen";
import { palette } from "../../components/ui/palette";
import {
  activitiesInWeek,
  weeklyTotals,
  weeklyTrainingRecord,
} from "./activities";
import { usePlanner } from "./PlannerProvider";
import { mondayOf, shiftDate, todayInZone } from "./schema";

type Metric = "time" | "distance" | "count";
type DaySummary = {
  date: string;
  activities: ReturnType<typeof activitiesInWeek>;
  seconds: number;
  meters: number;
};
const metrics: { key: Metric; label: string }[] = [
  { key: "time", label: "Time" },
  { key: "distance", label: "Distance" },
  { key: "count", label: "Count" },
];
const colors = {
  swim: "#176E9A",
  bike: "#9B6200",
  run: "#26734D",
  strength: "#70558A",
};
function weekRange(week: string) {
  const day = (value: string) => {
    const date = new Date(`${value}T12:00:00Z`);
    return date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  };
  const end = shiftDate(week, 6);
  const startYear = week.slice(0, 4);
  const endYear = end.slice(0, 4);
  return startYear === endYear
    ? `${day(week)} – ${day(end)}, ${endYear}`
    : `${day(week)}, ${startYear} – ${day(end)}, ${endYear}`;
}

function dayName(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, {
    weekday: "short",
    timeZone: "UTC",
  });
}

function dayValueLabel(day: DaySummary, metric: Metric) {
  if (metric === "time") return day.seconds ? formatDuration(day.seconds) : "—";
  if (metric === "count") return String(day.activities.length);
  if (day.activities.length === 0) return "—";
  return day.meters ? `${day.meters.toLocaleString()} m` : "Unknown";
}

export function formatDuration(seconds: number) {
  if (seconds > 0 && seconds < 0.1) return "<0.1 sec";
  const roundedSeconds = Math.round(seconds * 10) / 10;
  const minutes = Math.floor(roundedSeconds / 60);
  const remainingSeconds = Math.round((roundedSeconds % 60) * 10) / 10;
  const secondLabel = Number.isInteger(remainingSeconds)
    ? `${remainingSeconds}`
    : remainingSeconds.toFixed(1);
  if (minutes === 0) return `${secondLabel} sec`;
  return remainingSeconds
    ? `${minutes} min ${remainingSeconds} sec`
    : `${minutes} min`;
}

export function formatDistance(
  meters: number,
  sport: ReturnType<typeof weeklyTotals>[number]["sport"],
) {
  if (meters > 0 && meters < 0.01) return "<0.01 m";
  const unit = sport === "swim" || meters < 1000 ? "m" : "km";
  if (unit === "m") {
    return `${meters.toLocaleString(undefined, { maximumFractionDigits: 2 })} m`;
  }
  return `${(meters / 1000).toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 })} km`;
}

function metricValues(
  total: ReturnType<typeof weeklyTotals>[number],
  metric: Metric,
) {
  if (metric === "time") {
    return {
      actual: total.actualSeconds / 60,
      planned: total.plannedSeconds / 60,
      actualLabel: `${formatDuration(total.actualSeconds)} recorded`,
      plannedLabel:
        total.plannedCount === 0
          ? "No workouts planned"
          : total.plannedSeconds === 0
            ? "No planned duration entered"
            : `${formatDuration(total.plannedSeconds)} planned`,
      unknown: "",
    };
  }
  if (metric === "distance") {
    const unit = total.sport === "swim" ? "m" : "km";
    const actual =
      unit === "km" ? total.actualMeters / 1000 : total.actualMeters;
    const planned =
      unit === "km" ? total.plannedMeters / 1000 : total.plannedMeters;
    return {
      actual,
      planned,
      actualLabel:
        total.completedCount > total.missingDistances
          ? `${formatDistance(total.actualMeters, total.sport)} known distance recorded`
          : "No distance recorded",
      plannedLabel:
        total.plannedCount === 0
          ? "No workouts planned"
          : total.plannedMeters === 0
            ? "No planned distance entered"
            : `${formatDistance(total.plannedMeters, total.sport)} planned`,
      unknown: total.missingDistances
        ? `${total.missingDistances} recorded ${total.missingDistances === 1 ? "activity has" : "activities have"} unknown distance; known total excludes them.`
        : "",
    };
  }
  return {
    actual: total.completedCount,
    planned: total.plannedCount,
    actualLabel: `${total.completedCount} ${total.completedCount === 1 ? "activity" : "activities"} recorded`,
    plannedLabel: `${total.plannedCount} ${total.plannedCount === 1 ? "workout" : "workouts"} planned`,
    unknown: "",
  };
}

export function comparisonBarGeometry(actual: number, planned: number) {
  const scale = Math.max(actual, planned * 1.25, 1);
  return {
    actualPercent: Math.min(100, (actual / scale) * 100),
    planPercent: planned > 0 ? Math.min(100, (planned / scale) * 100) : null,
  };
}

export function WeeklyComparison({ actions }: { actions?: ReactNode }) {
  const { sessions, activities } = usePlanner();
  const zone = useProfileTrainingSettings()?.time_zone;
  const [week, setWeek] = useState(() =>
    zone ? mondayOf(todayInZone(zone)) : "",
  );
  const [metric, setMetric] = useState<Metric>("time");
  if (!zone) return <Body>Your athlete timezone is unavailable.</Body>;
  const activeWeek = week || mondayOf(todayInZone(zone));
  const asOf = new Date();
  const totals = weeklyTotals(sessions, activities, activeWeek, zone, asOf);
  const weekActivities = activitiesInWeek(activities, activeWeek, zone, asOf);
  const dayStats: DaySummary[] = Array.from({ length: 7 }, (_, offset) => {
    const date = shiftDate(activeWeek, offset);
    const matching = weekActivities.filter(
      (activity) => todayInZone(zone, new Date(activity.started_at)) === date,
    );
    return {
      date,
      activities: matching,
      seconds: matching.reduce(
        (sum, activity) => sum + activity.elapsed_seconds,
        0,
      ),
      meters: matching.reduce(
        (sum, activity) => sum + (activity.distance_meters ?? 0),
        0,
      ),
    };
  });
  const dailyValue = (day: DaySummary) =>
    metric === "time"
      ? day.seconds / 60
      : metric === "distance"
        ? day.meters
        : day.activities.length;
  const maxDaily = Math.max(1, ...dayStats.map(dailyValue));
  const record = weeklyTrainingRecord(
    sessions,
    activities,
    activeWeek,
    zone,
    asOf,
  );

  return (
    <Card>
      <View style={styles.navigation}>
        <Action
          title="‹"
          accessibilityLabel="Previous week"
          variant="secondary"
          onPress={() => setWeek(shiftDate(activeWeek, -7))}
        />
        <Text accessibilityLiveRegion="polite" style={styles.range}>
          {weekRange(activeWeek)}
        </Text>
        <Action
          title="›"
          accessibilityLabel="Next week"
          variant="secondary"
          onPress={() => setWeek(shiftDate(activeWeek, 7))}
        />
      </View>
      <View
        accessibilityLabel="Comparison metric controls"
        style={styles.metrics}
        accessibilityRole="tablist"
      >
        {metrics.map((option) => (
          <Action
            key={option.key}
            title={option.label}
            selected={metric === option.key}
            variant={metric === option.key ? "primary" : "secondary"}
            onPress={() => setMetric(option.key)}
          />
        ))}
      </View>
      <View style={styles.headline}>
        <Text style={styles.headlineLabel}>
          {metric === "time"
            ? "TOTAL RECORDED TIME"
            : metric === "count"
              ? "ACTIVITIES RECORDED"
              : "KNOWN RECORDED DISTANCE"}
        </Text>
        <Text accessibilityLiveRegion="polite" style={styles.headlineValue}>
          {metric === "time"
            ? formatDuration(
                totals.reduce((sum, item) => sum + item.actualSeconds, 0),
              )
            : metric === "count"
              ? `${totals.reduce((sum, item) => sum + item.completedCount, 0)}`
              : `${weekActivities.reduce((sum, activity) => sum + (activity.distance_meters ?? 0), 0).toLocaleString()} m`}
        </Text>
        <Text style={styles.headlineDetail}>
          {metric === "distance"
            ? `${weekActivities.filter((activity) => activity.distance_meters === null).length} activities with unknown distance are excluded.`
            : `Recorded during ${weekRange(activeWeek)}`}
        </Text>
      </View>
      <View
        accessibilityLabel={`${weekRange(activeWeek)} daily ${metric} values: ${dayStats
          .map((day) => `${dayName(day.date)} ${dayValueLabel(day, metric)}`)
          .join("; ")}`}
        style={styles.dailyChart}
      >
        {dayStats.map((day) => {
          const value = dailyValue(day);
          const height =
            value === 0 ? "2%" : `${Math.max(5, (value / maxDaily) * 100)}%`;
          return (
            <View key={day.date} style={styles.dayColumn}>
              <Text style={styles.dayValue}>{dayValueLabel(day, metric)}</Text>
              <View style={styles.dayTrack}>
                <View style={[styles.dayBar, { height }]} />
              </View>
              <Text style={styles.dayName}>{dayName(day.date)}</Text>
              <Text style={styles.dayDate}>{Number(day.date.slice(8))}</Text>
            </View>
          );
        })}
      </View>
      {actions}
      <Text accessibilityRole="header" style={styles.comparisonTitle}>
        Recorded vs. planned
      </Text>
      <Body>
        Each sport keeps its own plan and unit. Bars can pass the planned
        marker.
      </Body>
      {totals.map((total) => {
        const values = metricValues(total, metric);
        const geometry = comparisonBarGeometry(values.actual, values.planned);
        const actualWidth = `${geometry.actualPercent}%` as `${number}%`;
        const planPosition =
          geometry.planPercent !== null
            ? (`${geometry.planPercent}%` as `${number}%`)
            : null;
        return (
          <View
            key={total.sport}
            style={styles.row}
            accessible
            accessibilityLabel={`${total.sport}: ${values.actualLabel}, ${values.plannedLabel}${values.unknown ? `. ${values.unknown}` : ""}`}
          >
            <View style={styles.labels}>
              <Text style={styles.sport}>
                {total.sport[0].toUpperCase() + total.sport.slice(1)}
              </Text>
              <Text style={styles.value}>{values.actualLabel}</Text>
              <Text style={styles.planValue}>{values.plannedLabel}</Text>
            </View>
            <View style={styles.track}>
              <View
                style={[
                  styles.bar,
                  { width: actualWidth, backgroundColor: colors[total.sport] },
                ]}
              />
              {planPosition ? (
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={[styles.marker, { left: planPosition }]}
                />
              ) : null}
            </View>
            {values.unknown ? (
              <Text style={styles.note}>{values.unknown}</Text>
            ) : null}
          </View>
        );
      })}
      {record.sessions.length > 0 && (
        <>
          <Text accessibilityRole="header" style={styles.range}>
            Workout record
          </Text>
          {[...record.sessions]
            .sort(
              (a, b) =>
                a.session.scheduled_date.localeCompare(
                  b.session.scheduled_date,
                ) || a.session.id.localeCompare(b.session.id),
            )
            .map(({ session, activity }) => (
              <Body key={session.id}>
                {session.scheduled_date} · {session.title} ·{" "}
                {session.status === "skipped" && "Marked skipped"}
                {session.status === "skipped" && activity && " · "}
                {activity
                  ? "Activity linked"
                  : session.status === "planned" && "No confirmed activity"}
                {activity && (
                  <>
                    {" · "}
                    {formatDuration(activity.elapsed_seconds)}{" "}
                    {activity.source === "tcx"
                      ? "recorded lap time (TCX)"
                      : activity.source === "fit"
                        ? "elapsed (FIT)"
                        : "reported (manual)"}
                    {" · Recorded "}
                    {todayInZone(zone, new Date(activity.started_at))}
                  </>
                )}
              </Body>
            ))}
        </>
      )}
      {record.unlinkedActivities.length > 0 && (
        <Body>
          {record.unlinkedActivities.length === 1
            ? "1 unlinked activity is included in the sport totals."
            : `${record.unlinkedActivities.length} unlinked activities are included in the sport totals.`}
        </Body>
      )}
      {metric === "time" && (
        <Body>
          Recorded time combines FIT elapsed time, TCX recorded lap time, and
          manually reported time.
        </Body>
      )}
      <Body>
        Each sport uses its own scale; the dark marker shows its planned value.
        Planned metrics sum only entered step values and repeats. Missing values
        and rest are not estimated. Swim distances use meters. Bike/run values
        use meters below 1 km and kilometers above it, independent of profile
        units. Unknown actual distances are excluded. Actuals use your athlete
        timezone ({zone}); plans use scheduled local dates.
      </Body>
    </Card>
  );
}

const styles = StyleSheet.create({
  dailyChart: {
    height: 144,
    flexDirection: "row",
    alignItems: "stretch",
    justifyContent: "space-between",
    gap: 3,
    paddingTop: 9,
  },
  dayColumn: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 3,
  },
  dayValue: {
    color: palette.ink,
    fontSize: 9,
    minHeight: 14,
    fontVariant: ["tabular-nums"],
  },
  dayTrack: {
    width: "100%",
    height: 82,
    justifyContent: "flex-end",
    backgroundColor: palette.wash,
    borderBottomWidth: 1,
    borderColor: palette.border,
  },
  dayBar: {
    width: "68%",
    alignSelf: "center",
    minHeight: 2,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    backgroundColor: palette.forest,
  },
  dayName: { color: palette.muted, fontSize: 10, fontWeight: "700" },
  dayDate: { color: palette.muted, fontSize: 9, fontVariant: ["tabular-nums"] },
  comparisonTitle: {
    color: palette.ink,
    fontSize: 19,
    fontWeight: "700",
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: palette.border,
  },
  headline: {
    backgroundColor: palette.wash,
    borderRadius: 12,
    padding: 14,
    gap: 4,
  },
  headlineLabel: {
    color: palette.muted,
    fontSize: 10,
    letterSpacing: 0.8,
    fontWeight: "700",
  },
  headlineValue: {
    color: palette.ink,
    fontSize: 29,
    lineHeight: 34,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  headlineDetail: { color: palette.muted, fontSize: 12, lineHeight: 18 },
  navigation: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  range: {
    color: palette.ink,
    fontSize: 16,
    fontWeight: "700",
    flexShrink: 1,
    textAlign: "center",
  },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  row: {
    gap: 6,
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: palette.border,
  },
  labels: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    columnGap: 8,
    rowGap: 2,
  },
  sport: {
    color: palette.ink,
    fontSize: 16,
    fontWeight: "700",
    textTransform: "capitalize",
  },
  value: { color: palette.ink, fontSize: 14, fontWeight: "700", flexShrink: 1 },
  planValue: { color: palette.muted, fontSize: 12, flexShrink: 1 },
  track: {
    height: 14,
    backgroundColor: palette.wash,
    borderRadius: 2,
    position: "relative",
    overflow: "visible",
  },
  bar: { height: 10, borderRadius: 2, alignSelf: "center" },
  marker: {
    position: "absolute",
    top: -3,
    width: 3,
    height: 16,
    marginLeft: -1,
    backgroundColor: palette.ink,
    borderRadius: 2,
  },
  note: { color: palette.muted, fontSize: 13, lineHeight: 18 },
});
