import { ReactNode, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Body } from "../../components/ui/Screen";
import { palette } from "../../components/ui/palette";
import { PlannedSession, Sport } from "../training/model";

const sportName: Record<Sport, string> = {
  swim: "Swim",
  bike: "Bike",
  run: "Run",
  strength: "Strength",
};
const sportColor: Record<Sport, string> = {
  swim: palette.swim,
  bike: palette.bike,
  run: palette.run,
  strength: palette.strength,
};

export type TodayItem = PlannedSession & {
  timeLabel: string;
  dateLabel: string;
  stateLabel?: string;
  timeZoneLabel?: string;
};
export type TodayGoal = {
  name: string;
  date: string;
  days: number;
  detail?: string;
};

export function TodayBrief({
  dateLabel,
  next,
  later,
  goal,
  hasSessionToday = false,
  plannedCount,
  recordedCount,
  demo = false,
  onEditGoal,
  onAddGoal,
  onProgress,
  onCalendar,
  onRefresh,
  onRecord,
  recordingId,
  recordForm,
  goalForm,
}: {
  dateLabel: string;
  next?: TodayItem;
  later: TodayItem[];
  goal: TodayGoal | null;
  hasSessionToday?: boolean;
  plannedCount: number;
  recordedCount: number | null;
  demo?: boolean;
  onEditGoal?: () => void;
  onAddGoal?: () => void;
  onProgress?: () => void;
  onCalendar?: () => void;
  onRefresh?: () => void;
  onRecord?: (id: string) => void;
  recordingId?: string | null;
  recordForm?: ReactNode;
  goalForm?: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const [laterOpen, setLaterOpen] = useState(true);
  const [expandedLater, setExpandedLater] = useState<string | null>(null);
  return (
    <>
      <Text style={styles.date}>{dateLabel.toUpperCase()}</Text>
      <Text accessibilityRole="header" style={styles.title}>
        Today
      </Text>
      {demo && (
        <Text style={styles.disclosure}>Fabricated demo · local only</Text>
      )}
      {next ? (
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>
            {next.stateLabel ?? `UP NEXT · ${sportName[next.sport]}`}
          </Text>
          <Text accessibilityRole="header" style={styles.workoutTitle}>
            {next.title}
          </Text>
          <Text style={styles.meta}>
            {next.timeLabel}
            {next.timeZoneLabel ? ` · ${next.timeZoneLabel}` : ""} ·{" "}
            {next.summary}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${expanded ? "Hide" : "View"} workout`}
            accessibilityState={{ expanded }}
            onPress={() => setExpanded((value) => !value)}
            style={styles.cta}
          >
            <Text style={styles.ctaText}>
              {expanded ? "Hide workout" : "View workout"}
            </Text>
            <Text style={styles.ctaArrow} accessibilityElementsHidden>
              ›
            </Text>
          </Pressable>
          {expanded && (
            <View style={styles.steps}>
              {next.steps.map((step, index) => (
                <View key={step.id} style={styles.step}>
                  <Text style={styles.stepTitle}>
                    {index + 1}. {step.label}
                  </Text>
                  <Text style={styles.stepBody}>
                    {[
                      step.distanceMeters ? `${step.distanceMeters} m` : "",
                      step.durationMinutes ? `${step.durationMinutes} min` : "",
                      step.repeats ? `${step.repeats} repeats` : "",
                      step.restSeconds ? `Rest ${step.restSeconds} sec` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                  <Text style={styles.stepBody}>{step.instruction}</Text>
                </View>
              ))}
              {onRecord && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => onRecord(next.id)}
                  style={styles.cta}
                >
                  <Text style={styles.ctaText}>Record activity</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>
      ) : (
        <View style={styles.openDay}>
          <Text style={styles.emptyTitle}>
            {hasSessionToday
              ? "No remaining workouts today"
              : "No workout scheduled today"}
          </Text>
          {later[0] ? (
            <Body>
              Next up · {later[0].dateLabel} · {later[0].title}
            </Body>
          ) : (
            <Body>No upcoming workouts are on your plan.</Body>
          )}
        </View>
      )}
      {recordingId && recordForm}
      {later.length > 0 && (
        <View style={styles.laterSection}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: laterOpen }}
            onPress={() => setLaterOpen((value) => !value)}
            style={styles.sectionHead}
          >
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              Later
            </Text>
            <Text style={styles.textAction}>
              {laterOpen ? "Hide" : `Show ${later.length}`}
            </Text>
          </Pressable>
          {laterOpen &&
            (next ? later : later.slice(0, 3)).map((item) => {
              const itemExpanded = expandedLater === item.id;
              return (
                <View key={item.id}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: itemExpanded }}
                    accessibilityLabel={`${itemExpanded ? "Hide" : "View"} workout: ${item.title}, ${sportName[item.sport]}, ${item.dateLabel}, ${item.timeLabel}${item.timeZoneLabel ? `, ${item.timeZoneLabel}` : ""}, ${item.summary}`}
                    onPress={() =>
                      setExpandedLater(itemExpanded ? null : item.id)
                    }
                    style={styles.row}
                  >
                    <View
                      style={[
                        styles.rail,
                        { backgroundColor: sportColor[item.sport] },
                      ]}
                    />
                    <View style={styles.rowCopy}>
                      <Text style={styles.rowTitle}>{item.title}</Text>
                      <Text style={styles.rowMeta}>
                        {item.dateLabel} · {item.timeLabel}
                        {item.timeZoneLabel
                          ? ` · ${item.timeZoneLabel}`
                          : ""} · {sportName[item.sport]} · {item.summary}
                      </Text>
                    </View>
                    <Text style={styles.chevron} accessibilityElementsHidden>
                      ›
                    </Text>
                  </Pressable>
                  {itemExpanded && (
                    <View style={styles.laterSteps}>
                      {item.steps.map((step, index) => (
                        <View key={step.id} style={styles.step}>
                          <Text style={styles.laterStepTitle}>
                            {index + 1}. {step.label}
                          </Text>
                          <Text style={styles.rowMeta}>
                            {[
                              step.distanceMeters
                                ? `${step.distanceMeters} m`
                                : "",
                              step.durationMinutes
                                ? `${step.durationMinutes} min`
                                : "",
                              step.repeats ? `${step.repeats} repeats` : "",
                              step.restSeconds
                                ? `Rest ${step.restSeconds} sec`
                                : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </Text>
                          <Text style={styles.rowMeta}>{step.instruction}</Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              );
            })}
          {later.length > 3 && onCalendar && (
            <Pressable
              accessibilityRole="button"
              onPress={onCalendar}
              style={styles.progressAction}
            >
              <Text style={styles.textAction}>
                See all {later.length} upcoming workouts in Calendar
              </Text>
            </Pressable>
          )}
        </View>
      )}
      <View style={styles.race}>
        <View style={styles.raceCopy}>
          <Text style={styles.raceLabel}>
            {goal ? "RACE GOAL" : "YOUR PLAN"}
          </Text>
          <Text style={styles.raceName}>
            {goal?.name ?? "No race goal yet"}
          </Text>
          <Text style={styles.raceMeta}>
            {goal
              ? `${goal.date}${goal.detail ? ` · ${goal.detail}` : ""}`
              : "Add a goal to keep your training in view."}
          </Text>
        </View>
        {goal && (
          <Text style={styles.days}>
            <Text style={styles.daysNumber}>
              {goal.days === 0
                ? "Race day"
                : goal.days < 0
                  ? "Date passed"
                  : goal.days}
            </Text>
            {goal.days > 0 ? " days" : ""}
          </Text>
        )}
        {(goal ? onEditGoal : onAddGoal) && (
          <Pressable
            accessibilityRole="button"
            onPress={goal ? onEditGoal : onAddGoal}
            style={styles.goalAction}
          >
            <Text style={styles.goalActionText}>
              {goal ? "Edit goal" : "Add race goal"}
            </Text>
          </Pressable>
        )}
      </View>
      {goalForm}
      <View style={styles.week}>
        <Text accessibilityRole="header" style={styles.weekTitle}>
          This week
        </Text>
        <Text style={styles.weekSummary}>
          {recordedCount === null
            ? "No activity records in this demo"
            : `${recordedCount} ${recordedCount === 1 ? "activity" : "activities"} recorded`}{" "}
          · {plannedCount} {plannedCount === 1 ? "workout" : "workouts"} planned
        </Text>
        {onProgress && (
          <Pressable
            accessibilityRole="button"
            onPress={onProgress}
            style={styles.progressAction}
          >
            <Text style={styles.textAction}>View Progress</Text>
            <Text style={styles.textAction} accessibilityElementsHidden>
              ›
            </Text>
          </Pressable>
        )}
        {onRefresh && (
          <Pressable
            accessibilityRole="button"
            onPress={onRefresh}
            style={styles.progressAction}
          >
            <Text style={styles.textAction}>Refresh training</Text>
          </Pressable>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  date: {
    color: palette.muted,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1,
    fontWeight: "700",
  },
  title: {
    color: palette.ink,
    fontSize: 36,
    lineHeight: 40,
    letterSpacing: -1,
    fontWeight: "700",
    marginBottom: 4,
  },
  hero: {
    backgroundColor: palette.deepForest,
    borderRadius: 20,
    padding: 20,
    gap: 8,
  },
  eyebrow: {
    color: palette.spring,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1,
    fontWeight: "700",
  },
  workoutTitle: {
    color: "#FFFFFF",
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "700",
    marginTop: 8,
  },
  meta: { color: "#FFFFFF", fontSize: 16, lineHeight: 23 },
  cta: {
    minHeight: 48,
    backgroundColor: palette.spring,
    borderRadius: 12,
    paddingHorizontal: 16,
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  ctaText: { color: palette.ink, fontSize: 16, fontWeight: "700" },
  ctaArrow: { color: palette.ink, fontSize: 24 },
  steps: {
    borderTopWidth: 1,
    borderColor: "#FFFFFF55",
    paddingTop: 12,
    gap: 14,
  },
  step: { gap: 3 },
  stepTitle: {
    color: "#FFFFFF",
    fontSize: 16,
    lineHeight: 23,
    fontWeight: "700",
  },
  stepBody: { color: "#FFFFFF", fontSize: 15, lineHeight: 22 },
  openDay: { paddingVertical: 12, gap: 4 },
  emptyTitle: {
    color: palette.ink,
    fontSize: 21,
    lineHeight: 27,
    fontWeight: "600",
  },
  laterSection: { marginTop: 12 },
  sectionHead: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    color: palette.ink,
    fontSize: 21,
    lineHeight: 27,
    fontWeight: "600",
  },
  textAction: {
    color: palette.forest,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "700",
  },
  row: {
    minHeight: 68,
    borderBottomWidth: 1,
    borderColor: palette.border,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  rail: { width: 5, height: 38, borderRadius: 3 },
  rowCopy: { flex: 1, gap: 2 },
  rowTitle: {
    color: palette.ink,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: "600",
  },
  rowMeta: { color: palette.muted, fontSize: 14, lineHeight: 20 },
  chevron: { color: palette.forest, fontSize: 24, paddingHorizontal: 8 },
  race: {
    backgroundColor: palette.wash,
    borderRadius: 14,
    padding: 16,
    marginTop: 16,
    gap: 8,
  },
  raceCopy: { gap: 4 },
  raceLabel: {
    color: palette.muted,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1,
    fontWeight: "700",
  },
  raceName: {
    color: palette.ink,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: "600",
  },
  raceMeta: { color: palette.muted, fontSize: 14, lineHeight: 20 },
  days: { color: palette.ink, fontSize: 14, lineHeight: 20 },
  daysNumber: { fontSize: 26, lineHeight: 32, fontWeight: "700" },
  goalAction: {
    minHeight: 48,
    justifyContent: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 4,
  },
  goalActionText: { color: palette.forest, fontSize: 14, fontWeight: "700" },
  week: { paddingTop: 8, gap: 4 },
  weekTitle: {
    color: palette.ink,
    fontSize: 21,
    lineHeight: 27,
    fontWeight: "600",
  },
  weekSummary: { color: palette.muted, fontSize: 14, lineHeight: 20 },
  progressAction: {
    minHeight: 48,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    alignSelf: "flex-start",
  },
  disclosure: { color: palette.muted, fontSize: 12, lineHeight: 17 },
  laterSteps: {
    paddingHorizontal: 17,
    paddingVertical: 12,
    gap: 12,
    borderBottomWidth: 1,
    borderColor: palette.border,
  },
  laterStepTitle: {
    color: palette.ink,
    fontSize: 16,
    lineHeight: 23,
    fontWeight: "700",
  },
});
