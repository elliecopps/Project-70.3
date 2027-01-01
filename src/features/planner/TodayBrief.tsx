import { ReactNode, useState } from "react";
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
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
  swim: "#176C8C",
  bike: "#79521D",
  run: "#2B6A4B",
  strength: "#655086",
};

export type TodayItem = PlannedSession & {
  dateLabel: string;
  summary: string;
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
  allCompletedToday = false,
  plannedCount,
  recordedCount,
  demo = false,
  onEditGoal,
  onAddGoal,
  onProgress,
  onCalendar,
  onAddWorkout,
  onImportPlan,
  onRefresh,
  onDetail,
  goalForm,
  workoutForm,
}: {
  dateLabel: string;
  next?: TodayItem;
  later: TodayItem[];
  goal: TodayGoal | null;
  hasSessionToday?: boolean;
  allCompletedToday?: boolean;
  plannedCount: number;
  recordedCount: number | null;
  demo?: boolean;
  onEditGoal?: () => void;
  onAddGoal?: () => void;
  onProgress?: () => void;
  onCalendar?: () => void;
  onAddWorkout?: () => void;
  onImportPlan?: () => void;
  onRefresh?: () => void;
  onDetail: (id: string) => void;
  goalForm?: ReactNode;
  workoutForm?: ReactNode;
}) {
  const [laterOpen, setLaterOpen] = useState(true);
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
          <View
            style={[
              styles.photoPlate,
              next.sport !== "swim" && styles.solidPlate,
            ]}
          >
            {next.sport === "swim" && (
              <Image
                source={require("../../../assets/images/journal-swim.webp")}
                resizeMode="cover"
                style={styles.photoStage}
                accessibilityLabel="Swimmer training in a lane pool"
              />
            )}
            <View style={styles.caption}>
              <Text style={styles.eyebrow}>
                {sportName[next.sport].toUpperCase()} · TODAY
              </Text>
              <Text accessibilityRole="header" style={styles.workoutTitle}>
                {next.title}
              </Text>
              <Text style={styles.meta}>{next.summary}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="View workout"
                onPress={() => onDetail(next.id)}
                style={styles.cta}
              >
                <Text style={styles.ctaText}>View workout</Text>
                <Text style={styles.ctaArrow} accessibilityElementsHidden>
                  ›
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : (
        <View style={styles.openDay}>
          <Text style={styles.emptyTitle}>
            {allCompletedToday
              ? "Today’s workouts recorded"
              : hasSessionToday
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
          {onCalendar && (
            <Pressable
              accessibilityRole="button"
              onPress={onCalendar}
              style={styles.inlineAction}
            >
              <Text style={styles.textAction}>Open Calendar</Text>
            </Pressable>
          )}
          {!later[0] && onAddWorkout && (
            <Pressable
              accessibilityRole="button"
              onPress={onAddWorkout}
              style={styles.addAction}
            >
              <Text style={styles.addActionText}>Add workout</Text>
            </Pressable>
          )}
          {!later[0] && onImportPlan && (
            <Pressable
              accessibilityRole="button"
              onPress={onImportPlan}
              style={styles.inlineAction}
            >
              <Text style={styles.textAction}>Import plan</Text>
            </Pressable>
          )}
        </View>
      )}
      {later.length > 0 && (
        <View style={styles.laterSection}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: laterOpen }}
            onPress={() => setLaterOpen((value) => !value)}
            style={styles.sectionHead}
          >
            <Text accessibilityRole="header" style={styles.sectionTitle}>
              {next ? "Also today" : "Coming up"}
            </Text>
            <Text style={styles.textAction}>
              {laterOpen ? "Hide" : `Show ${later.length}`}
            </Text>
          </Pressable>
          {laterOpen &&
            later.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={`View workout: ${item.title}, ${sportName[item.sport]}, ${item.dateLabel}, ${item.summary}`}
                onPress={() => onDetail(item.id)}
                style={styles.row}
              >
                <View
                  style={[
                    styles.rail,
                    { backgroundColor: sportColor[item.sport] },
                  ]}
                />
                <View style={styles.rowCopy}>
                  <Text style={styles.rowKicker}>
                    {next
                      ? sportName[item.sport]
                      : `${item.dateLabel} · ${sportName[item.sport]}`}
                  </Text>
                  <Text style={styles.rowTitle}>{item.title}</Text>
                  <Text style={styles.rowMeta}>{item.summary}</Text>
                </View>
                <Text style={styles.chevron} accessibilityElementsHidden>
                  ›
                </Text>
              </Pressable>
            ))}
          {later.length > 3 && onCalendar && (
            <Pressable
              accessibilityRole="button"
              onPress={onCalendar}
              style={styles.inlineAction}
            >
              <Text style={styles.textAction}>
                See all upcoming workouts in Calendar ›
              </Text>
            </Pressable>
          )}
        </View>
      )}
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
        <View style={styles.weekActions}>
          {onCalendar && next && (
            <Pressable
              accessibilityRole="button"
              onPress={onCalendar}
              style={styles.inlineAction}
            >
              <Text style={styles.textAction}>View Calendar ›</Text>
            </Pressable>
          )}
          {onProgress && (
            <Pressable
              accessibilityRole="button"
              onPress={onProgress}
              style={styles.inlineAction}
            >
              <Text style={styles.textAction}>View Progress ›</Text>
            </Pressable>
          )}
          {onRefresh && (
            <Pressable
              accessibilityRole="button"
              onPress={onRefresh}
              style={styles.inlineAction}
            >
              <Text style={styles.textAction}>Refresh training</Text>
            </Pressable>
          )}
        </View>
      </View>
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
      {workoutForm}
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
    fontSize: 38,
    lineHeight: 42,
    letterSpacing: -1,
    fontWeight: "700",
    marginBottom: 10,
  },
  hero: { overflow: "hidden", borderRadius: 16 },
  photoPlate: {
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  solidPlate: { backgroundColor: "#163E35" },
  photoStage: {
    width: "100%",
    height: 156,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  caption: { backgroundColor: "#163E35", padding: 18, gap: 7 },
  eyebrow: {
    color: "#D9F171",
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1,
    fontWeight: "700",
  },
  workoutTitle: {
    color: "#FFFFFF",
    fontFamily: Platform.OS === "android" ? "serif" : "Georgia",
    fontSize: 31,
    lineHeight: 36,
    fontWeight: "400",
  },
  meta: { color: "#FFFFFF", fontSize: 16, lineHeight: 23 },
  cta: {
    minHeight: 48,
    backgroundColor: "#D9F171",
    borderRadius: 10,
    paddingHorizontal: 16,
    marginTop: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  ctaText: { color: "#182C26", fontSize: 16, fontWeight: "700" },
  ctaArrow: { color: "#182C26", fontSize: 24 },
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
  rail: { width: 5, height: 44, borderRadius: 3 },
  rowCopy: { flex: 1, gap: 2 },
  rowKicker: {
    color: palette.muted,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "600",
  },
  rowTitle: {
    color: palette.ink,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: "600",
  },
  rowMeta: { color: palette.muted, fontSize: 14, lineHeight: 20 },
  chevron: { color: palette.forest, fontSize: 24, paddingHorizontal: 8 },
  race: {
    backgroundColor: "#E8EADF",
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
    fontSize: 20,
    lineHeight: 26,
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
  week: { paddingTop: 24, gap: 4 },
  weekActions: { flexDirection: "row", flexWrap: "wrap", columnGap: 16 },
  weekTitle: {
    color: palette.ink,
    fontSize: 21,
    lineHeight: 27,
    fontWeight: "600",
  },
  weekSummary: { color: palette.muted, fontSize: 14, lineHeight: 20 },
  inlineAction: {
    minHeight: 48,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    alignSelf: "flex-start",
  },
  addAction: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 18,
    marginTop: 6,
    borderRadius: 10,
    backgroundColor: "#D9F171",
  },
  addActionText: { color: "#182C26", fontSize: 16, fontWeight: "700" },
  disclosure: { color: palette.muted, fontSize: 12, lineHeight: 17 },
});
