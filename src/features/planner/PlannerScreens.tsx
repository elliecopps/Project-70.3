import { SessionControls } from "./SessionControls";
import { activitiesAsOf, activitiesInWeek } from "./activities";
import { GoalForm, WorkoutForm, PlanImportForm } from "./PlannerForms";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "expo-router";
import {
  Modal,
  Platform,
  Pressable,
  PanResponder,
  ScrollView,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { Body, Card, Screen } from "../../components/ui/Screen";
import { Action, Field, Notice } from "../../components/ui/Form";
import { palette } from "../../components/ui/palette";
import { usePlanner } from "./PlannerProvider";
import { moveWorkout } from "./repository";
import {
  localDateSchema,
  mondayOf,
  SessionRow,
  shiftDate,
  todayInZone,
} from "./schema";
import { LocalDate, PlannedSession } from "../training/model";
import { friendlyError } from "../account/model";
import { useProfileTrainingSettings } from "../account/ProfileContext";
import { TodayBrief, TodayGoal, TodayItem } from "./TodayBrief";
import {
  CalendarDropBounds,
  calendarDateAtPoint,
  clipCalendarDropBounds,
} from "./calendarDrop";
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
function isStaleSchedule(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "40001"
  );
}
function cardSession(session: SessionRow): PlannedSession {
  const meters = session.workout_steps.reduce(
    (sum, step) => sum + (step.distanceMeters ?? 0) * (step.repeats ?? 1),
    0,
  );
  const minutes = session.workout_steps.reduce(
    (sum, step) => sum + (step.durationMinutes ?? 0) * (step.repeats ?? 1),
    0,
  );
  const facts = [
    meters > 0 ? `${meters.toLocaleString()} m` : "",
    minutes > 0 ? `${minutes} min` : "",
  ].filter(Boolean);
  return {
    id: session.id,
    sport: session.sport,
    title: session.title,
    summary:
      session.status === "skipped"
        ? "Skipped"
        : facts.join(" · ") || "Planned workout",
    scheduledAt: {
      date: session.scheduled_date as LocalDate,
      timeZone: session.time_zone,
    },
    steps: session.workout_steps,
  };
}

type CalendarDragHandleProps = {
  session: SessionRow;
  enabled: boolean;
  onGrant: (session: SessionRow) => void;
  onMove: (x: number, y: number) => void;
  onRelease: (session: SessionRow, x: number, y: number) => void;
  onCancel: () => void;
};

function CalendarDragHandle({
  session,
  enabled,
  onGrant,
  onMove,
  onRelease,
  onCancel,
}: CalendarDragHandleProps) {
  const pointerId = useRef<number | null>(null);
  const latest = useRef({
    session,
    enabled,
    onGrant,
    onMove,
    onRelease,
    onCancel,
  });
  useEffect(() => {
    latest.current = { session, enabled, onGrant, onMove, onRelease, onCancel };
  }, [session, enabled, onGrant, onMove, onRelease, onCancel]);
  const [responder, setResponder] = useState<ReturnType<
    typeof PanResponder.create
  > | null>(null);
  useEffect(() => {
    if (Platform.OS === "web") return;
    setResponder(
      (current) =>
        current ??
        PanResponder.create({
          onStartShouldSetPanResponder: () => latest.current.enabled,
          onMoveShouldSetPanResponder: () => latest.current.enabled,
          onPanResponderGrant: () =>
            latest.current.onGrant(latest.current.session),
          onPanResponderMove: (_event, gesture) =>
            latest.current.onMove(gesture.moveX, gesture.moveY),
          onPanResponderRelease: (_event, gesture) =>
            latest.current.onRelease(
              latest.current.session,
              gesture.moveX,
              gesture.moveY,
            ),
          onPanResponderTerminate: () => latest.current.onCancel(),
          onPanResponderTerminationRequest: () => false,
        }),
    );
  }, []);
  const pointerHandlers =
    Platform.OS === "web"
      ? ({
          onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
            if (!latest.current.enabled) return;
            pointerId.current = event.pointerId;
            event.currentTarget.setPointerCapture(event.pointerId);
            event.preventDefault();
            latest.current.onGrant(latest.current.session);
          },
          onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
            if (pointerId.current === event.pointerId) {
              latest.current.onMove(event.pageX, event.pageY);
            }
          },
          onPointerUp: (event: React.PointerEvent<HTMLElement>) => {
            if (pointerId.current !== event.pointerId) return;
            pointerId.current = null;
            latest.current.onRelease(
              latest.current.session,
              event.pageX,
              event.pageY,
            );
          },
          onPointerCancel: (event: React.PointerEvent<HTMLElement>) => {
            if (pointerId.current !== event.pointerId) return;
            pointerId.current = null;
            latest.current.onCancel();
          },
        } as unknown as React.ComponentProps<typeof View>)
      : {};
  return (
    <View
      {...(Platform.OS === "web" ? pointerHandlers : responder?.panHandlers)}
      testID={`calendar-drag-${session.id}`}
      accessibilityRole="button"
      accessibilityLabel={`Drag ${session.title} to a date to review a move`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={
        Platform.OS === "web"
          ? [calendarStyles.dragHandle, { touchAction: "none" } as ViewStyle]
          : calendarStyles.dragHandle
      }
    >
      <Text style={calendarStyles.dragHandleText}>⠿</Text>
    </View>
  );
}
export function TrainingStatus() {
  const { error, loading, reload } = usePlanner();
  return (
    <>
      <Notice>{loading ? "Loading your training…" : error}</Notice>
      <Action
        title="Refresh training"
        onPress={() => void reload()}
        disabled={loading}
      />
    </>
  );
}
export function PersonalToday() {
  const router = useRouter();
  const athleteZone = useProfileTrainingSettings()?.time_zone;
  const { sessions, goal, activities, loading, error, reload, setSession } =
    usePlanner();
  const now = new Date();
  const trainingZone = athleteZone ?? zone();
  const today = todayInZone(trainingZone, now);
  const actualsAsOf = activitiesAsOf(activities, now);
  const [editingGoal, setEditingGoal] = useState(false);
  const [addingWorkout, setAddingWorkout] = useState(false);
  const upcoming = [...sessions]
    .filter(
      (s) =>
        s.status === "planned" &&
        !actualsAsOf.some((a) => a.planned_session_id === s.id) &&
        s.scheduled_date >= today,
    )
    .sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date));
  const todays = upcoming.filter((session) => session.scheduled_date === today);
  const next = todays[0];
  const todaysSessions = sessions.filter(
    (session) => session.scheduled_date === today,
  );
  const allCompletedToday =
    todaysSessions.length > 0 &&
    todaysSessions.every(
      (session) =>
        session.status === "planned" &&
        actualsAsOf.some((a) => a.planned_session_id === session.id),
    );
  const item = (session: SessionRow): TodayItem => {
    const meters = session.workout_steps.reduce(
      (sum, step) => sum + (step.distanceMeters ?? 0) * (step.repeats ?? 1),
      0,
    );
    const minutes = session.workout_steps.reduce(
      (sum, step) => sum + (step.durationMinutes ?? 0) * (step.repeats ?? 1),
      0,
    );
    return {
      ...cardSession(session),
      dateLabel: formatLocalDate(session.scheduled_date),
      summary:
        [
          meters ? `${meters.toLocaleString()} m` : "",
          minutes ? `${minutes} min` : "",
        ]
          .filter(Boolean)
          .join(" · ") || "Planned workout",
    };
  };
  const days = goal
    ? Math.ceil(
        (Date.parse(`${goal.race_date}T12:00:00Z`) -
          Date.parse(`${today}T12:00:00Z`)) /
          86400000,
      )
    : null;
  const goalView: TodayGoal | null = goal
    ? {
        name: goal.name,
        date: goal.race_date,
        days: days ?? 0,
        detail: goal.distance_label,
      }
    : null;
  const start = mondayOf(todayInZone(trainingZone, now));
  const weekSessions = sessions.filter(
    (session) =>
      session.status === "planned" &&
      session.scheduled_date >= start &&
      session.scheduled_date < shiftDate(start, 7),
  );
  const weekActivities = activitiesInWeek(activities, start, trainingZone, now);
  return (
    <Screen demo={false}>
      {loading ? (
        <Body>Loading your training…</Body>
      ) : error ? (
        <>
          <Notice>{error}</Notice>
          <Action title="Retry training" onPress={() => void reload()} />
        </>
      ) : (
        <>
          <TodayBrief
            dateLabel={formatLocalDate(today, true)}
            next={next ? item(next) : undefined}
            later={(next ? todays.slice(1) : upcoming).map(item)}
            hasSessionToday={todaysSessions.length > 0}
            allCompletedToday={allCompletedToday}
            onCalendar={() => router.push("/(tabs)/calendar" as never)}
            onAddWorkout={() => setAddingWorkout(true)}
            onImportPlan={() => router.push("/(tabs)/calendar" as never)}
            goal={goalView}
            plannedCount={weekSessions.length}
            recordedCount={weekActivities.length}
            onEditGoal={
              goal ? () => setEditingGoal((open) => !open) : undefined
            }
            onAddGoal={
              !goal ? () => setEditingGoal((open) => !open) : undefined
            }
            onProgress={() => router.push("/(tabs)/progress" as never)}
            onRefresh={() => void reload()}
            onDetail={(id) =>
              router.push({ pathname: "/workout", params: { id } })
            }
            goalForm={
              editingGoal ? (
                <GoalForm key={goal?.id ?? "new"} goal={goal} />
              ) : null
            }
            workoutForm={
              addingWorkout ? (
                <WorkoutForm
                  onSaved={(saved) => {
                    setSession(saved);
                    setAddingWorkout(false);
                  }}
                />
              ) : null
            }
          />
        </>
      )}
    </Screen>
  );
}

function formatLocalDate(date: string, includeWeekday = false) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
    ...(includeWeekday ? { weekday: "long" as const } : {}),
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
export function PersonalCalendar() {
  const router = useRouter();
  const { sessions, activities, reload, setSession, loading, error } =
    usePlanner();
  const trainingZone = useProfileTrainingSettings()?.time_zone ?? zone();
  const [week, setWeek] = useState(() => mondayOf(todayInZone(trainingZone)));
  const [activeDay, setActiveDay] = useState(() => todayInZone(trainingZone));
  const [selected, setSelected] = useState<SessionRow | null>(null);
  const [managingWorkout, setManagingWorkout] = useState(false);
  const [editingMove, setEditingMove] = useState(false);
  const [focusedDay, setFocusedDay] = useState<string | null>(null);
  const [addingWorkout, setAddingWorkout] = useState(false);
  const [importingPlan, setImportingPlan] = useState(false);
  const [date, setDate] = useState("");
  const [moveWeek, setMoveWeek] = useState(() => week);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [draggingSessionId, setDraggingSessionId] = useState<string | null>(
    null,
  );
  const [dropDay, setDropDay] = useState<string | null>(null);
  const dayTargets = useRef(new Map<string, React.ElementRef<typeof View>>());
  const stripDayTargets = useRef(
    new Map<string, React.ElementRef<typeof View>>(),
  );
  const stripTarget = useRef<React.ElementRef<typeof View> | null>(null);
  const dragBounds = useRef<Promise<CalendarDropBounds[]> | null>(null);
  function measureInWindow(
    target: React.ElementRef<typeof View>,
    date: string,
  ) {
    return new Promise<CalendarDropBounds>((resolve) =>
      target.measureInWindow((left, top, width, height) =>
        resolve({ date, left, top, width, height }),
      ),
    );
  }
  function measureDropTargets() {
    const visibleDays = Array.from({ length: 7 }, (_, i) => shiftDate(week, i));
    const targetEntries = visibleDays.flatMap((day) => {
      const stripTarget = stripDayTargets.current.get(day);
      const agendaTarget = dayTargets.current.get(day);
      return [
        ...(stripTarget
          ? [{ date: day, target: stripTarget, clipped: true }]
          : []),
        ...(agendaTarget
          ? [{ date: day, target: agendaTarget, clipped: false }]
          : []),
      ];
    });
    const viewport = stripTarget.current;
    return Promise.all([
      ...targetEntries.map(({ date: targetDate, target }) =>
        measureInWindow(target, targetDate),
      ),
      ...(viewport ? [measureInWindow(viewport, "")] : []),
    ]).then((measured) => {
      if (!viewport) return measured;
      const viewportBounds = measured[measured.length - 1];
      // The strip's own targets are first; intersect each with the horizontal scroll viewport.
      const visible = measured
        .slice(0, -1)
        .map((bound, index) =>
          targetEntries[index]?.clipped
            ? clipCalendarDropBounds(bound, viewportBounds)
            : bound,
        );
      return visible.filter(
        (bound): bound is CalendarDropBounds => bound !== null,
      );
    });
  }
  function normalizePointerPoint(x: number, y: number) {
    return Platform.OS === "web" && typeof window !== "undefined"
      ? { x: x - window.scrollX, y: y - window.scrollY }
      : { x, y };
  }
  async function finishCalendarDrop(session: SessionRow, x: number, y: number) {
    const bounds = await (dragBounds.current ?? measureDropTargets());
    const point = normalizePointerPoint(x, y);
    const destination = calendarDateAtPoint(bounds, point.x, point.y);
    setDraggingSessionId(null);
    setDropDay(null);
    dragBounds.current = null;
    if (!destination) {
      setMessage(
        "Drop on a visible date to review the move, or use Move to choose another date.",
      );
      return;
    }
    if (destination === session.scheduled_date) {
      setMessage("That workout is already scheduled for this date.");
      return;
    }
    setSelected(session);
    setManagingWorkout(false);
    setEditingMove(true);
    setDate(destination);
    setMoveWeek(mondayOf(destination));
    setMessage("Review the proposed date, then confirm the move to save it.");
  }
  async function move() {
    if (!selected || !canMove) return;
    setBusy(true);
    setMessage("");
    try {
      const moved = await moveWorkout(selected, date);
      setSession(moved);
      setWeek(mondayOf(date));
      setActiveDay(date);
      setFocusedDay(date);
      setSelected(null);
      setManagingWorkout(false);
      setEditingMove(false);
      setMessage("Workout moved and saved.");
    } catch (error) {
      setMessage(
        isStaleSchedule(error)
          ? "This workout changed since you opened Move. Close this sheet, refresh training, then reopen Move to review the current schedule."
          : friendlyError(error),
      );
    } finally {
      setBusy(false);
    }
  }
  const canMove = Boolean(
    selected &&
    localDateSchema.safeParse(date).success &&
    date !== selected.scheduled_date,
  );
  const conflicts = selected
    ? sessions.filter((s) => s.id !== selected.id && s.scheduled_date === date)
    : [];
  return (
    <Screen title="Your calendar" demo={false}>
      <View style={calendarStyles.weekNavigation}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous week"
          onPress={() => {
            setWeek(shiftDate(week, -7));
            setActiveDay(shiftDate(activeDay, -7));
            setFocusedDay(null);
          }}
          disabled={busy}
          style={calendarStyles.weekArrow}
        >
          <Text style={calendarStyles.weekArrowText}>‹</Text>
        </Pressable>
        <Text accessibilityRole="header" style={calendarStyles.weekRange}>
          Week of {formatLocalDate(week)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next week"
          onPress={() => {
            setWeek(shiftDate(week, 7));
            setActiveDay(shiftDate(activeDay, 7));
            setFocusedDay(null);
          }}
          disabled={busy}
          style={calendarStyles.weekArrow}
        >
          <Text style={calendarStyles.weekArrowText}>›</Text>
        </Pressable>
      </View>
      {loading && <Body>Loading your training…</Body>}
      {Boolean(error) && (
        <>
          <Notice>{error}</Notice>
          <Action title="Retry training" onPress={() => void reload()} />
        </>
      )}
      {!loading && !error && (
        <>
          <Body>
            Drag a planned workout by its handle to a visible date to review the
            move before saving.
          </Body>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            ref={(node) => {
              stripTarget.current = node;
            }}
            contentContainerStyle={calendarStyles.weekStrip}
            accessibilityLabel="Choose a day in this week"
          >
            {Array.from({ length: 7 }, (_, i) => shiftDate(week, i)).map(
              (day) => {
                const count = sessions.filter(
                  (s) => s.scheduled_date === day && s.status === "planned",
                ).length;
                const selectedDay = activeDay === day;
                return (
                  <Pressable
                    key={day}
                    ref={(node) => {
                      if (node) stripDayTargets.current.set(day, node);
                      else stripDayTargets.current.delete(day);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${formatLocalDate(day, true)}${count ? `, ${count} workouts scheduled` : ", no workouts scheduled"}`}
                    accessibilityState={{ selected: selectedDay }}
                    onPress={() => {
                      setActiveDay(day);
                      setFocusedDay(day);
                    }}
                    style={[
                      calendarStyles.day,
                      selectedDay && calendarStyles.daySelected,
                      draggingSessionId && calendarStyles.dayDragEligible,
                      dropDay === day && calendarStyles.dayDropTarget,
                    ]}
                  >
                    <Text
                      style={[
                        calendarStyles.dayName,
                        selectedDay &&
                          dropDay !== day &&
                          calendarStyles.daySelectedText,
                      ]}
                    >
                      {new Date(`${day}T12:00:00Z`).toLocaleDateString(
                        "en-US",
                        { weekday: "short", timeZone: "UTC" },
                      )}
                    </Text>
                    <Text
                      style={[
                        calendarStyles.dayNumber,
                        selectedDay &&
                          dropDay !== day &&
                          calendarStyles.daySelectedText,
                      ]}
                    >
                      {day.slice(-2)}
                    </Text>
                    <View
                      style={[
                        calendarStyles.dayMark,
                        count > 0 && calendarStyles.dayMarkActive,
                        selectedDay &&
                          dropDay !== day &&
                          calendarStyles.dayMarkSelected,
                      ]}
                    />
                  </Pressable>
                );
              },
            )}
          </ScrollView>
          <View style={calendarStyles.quickActions}>
            <Action
              title="Add workout"
              onPress={() => {
                setAddingWorkout(true);
                setImportingPlan(false);
                setManagingWorkout(false);
                setEditingMove(false);
              }}
              compact
            />
            <Action
              title="Import plan"
              variant="secondary"
              onPress={() => {
                setImportingPlan(true);
                setAddingWorkout(false);
                setManagingWorkout(false);
                setEditingMove(false);
              }}
              compact
            />
            {focusedDay && (
              <Action
                title="Show full week"
                onPress={() => setFocusedDay(null)}
                compact
              />
            )}
          </View>
          {addingWorkout && (
            <>
              <Action
                title="Cancel add workout"
                variant="secondary"
                onPress={() => setAddingWorkout(false)}
              />
              <WorkoutForm
                initialDate={activeDay}
                onSaved={(saved) => {
                  setSession(saved);
                  setWeek(mondayOf(saved.scheduled_date));
                  setActiveDay(saved.scheduled_date);
                  setFocusedDay(saved.scheduled_date);
                  setAddingWorkout(false);
                }}
              />
            </>
          )}
          {importingPlan && (
            <>
              <Action
                title="Cancel import plan"
                variant="secondary"
                onPress={() => setImportingPlan(false)}
              />
              <PlanImportForm
                onImported={async () => {
                  await reload();
                  setImportingPlan(false);
                }}
                sessions={sessions}
                calendarReady={!loading && !error}
              />
            </>
          )}
          {selected && managingWorkout && (
            <SessionControls
              key={selected.id}
              session={sessions.find((s) => s.id === selected.id) ?? selected}
              disabled={busy}
              onSessionChange={(updated) => {
                setSelected(updated);
                setWeek(mondayOf(updated.scheduled_date));
              }}
              onCloseEditor={() => {
                setManagingWorkout(false);
                setSelected(null);
              }}
            />
          )}
          {!addingWorkout && !importingPlan && !managingWorkout && (
            <>
              {(focusedDay
                ? [focusedDay]
                : Array.from({ length: 7 }, (_, i) => shiftDate(week, i))
              ).map((day) => {
                const daySessions = sessions.filter(
                  (s) => s.scheduled_date === day,
                );
                return (
                  <View
                    key={day}
                    ref={(node) => {
                      if (node) {
                        dayTargets.current.set(day, node);
                      } else dayTargets.current.delete(day);
                    }}
                    style={[
                      calendarStyles.agendaDay,
                      draggingSessionId && calendarStyles.dayDragEligible,
                      dropDay === day && calendarStyles.dayDropTarget,
                    ]}
                  >
                    <View style={calendarStyles.agendaDate}>
                      <Text style={calendarStyles.agendaWeekday}>
                        {new Date(`${day}T12:00:00Z`)
                          .toLocaleDateString("en-US", {
                            weekday: "short",
                            timeZone: "UTC",
                          })
                          .toUpperCase()}
                      </Text>
                      <Text style={calendarStyles.agendaDayNumber}>
                        {day.slice(-2)}
                      </Text>
                    </View>
                    <View style={calendarStyles.agendaItems}>
                      {daySessions.length === 0 && (
                        <Body>No workouts scheduled</Body>
                      )}
                      {daySessions.map((s) => {
                        const actual = activities.find(
                          (activity) => activity.planned_session_id === s.id,
                        );
                        const actualFacts = actual
                          ? [
                              actual.elapsed_seconds != null
                                ? `${Math.round(actual.elapsed_seconds / 60)} min actual`
                                : "",
                              actual.distance_meters != null
                                ? `${actual.distance_meters.toLocaleString()} m actual`
                                : "",
                            ].filter(Boolean)
                          : [];
                        const workoutSummary = cardSession(s).summary;
                        const agendaStatus = actual
                          ? `Recorded${actualFacts.length ? ` · ${actualFacts.join(" · ")}` : ""}`
                          : s.status === "skipped"
                            ? "Skipped"
                            : workoutSummary === "Planned workout"
                              ? "Planned"
                              : `${workoutSummary} · Planned`;
                        const canDrag = s.status === "planned" && !actual;
                        return (
                          <View key={s.id} style={calendarStyles.agendaItem}>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`View workout: ${s.title}, ${s.sport}, ${cardSession(s).summary}`}
                              onPress={() =>
                                router.push({
                                  pathname: "/workout",
                                  params: { id: s.id },
                                })
                              }
                              style={calendarStyles.agendaWorkout}
                            >
                              <View
                                style={[
                                  calendarStyles.sportMark,
                                  {
                                    backgroundColor: {
                                      swim: "#176C8C",
                                      bike: "#79521D",
                                      run: "#2B6A4B",
                                      strength: "#655086",
                                    }[s.sport],
                                  },
                                ]}
                              />
                              <View style={calendarStyles.agendaCopy}>
                                <Text style={calendarStyles.agendaSport}>
                                  {s.sport}
                                </Text>
                                <Text style={calendarStyles.agendaTitle}>
                                  {s.title}
                                </Text>
                                <Text style={calendarStyles.agendaMeta}>
                                  {agendaStatus}
                                </Text>
                              </View>
                              <Text
                                style={calendarStyles.agendaChevron}
                                accessibilityElementsHidden
                              >
                                ›
                              </Text>
                            </Pressable>
                            {canDrag && (
                              <CalendarDragHandle
                                session={s}
                                enabled={canDrag}
                                onGrant={(session) => {
                                  dragBounds.current = measureDropTargets();
                                  setDraggingSessionId(session.id);
                                  setDropDay(null);
                                }}
                                onMove={(x, y) => {
                                  const point = normalizePointerPoint(x, y);
                                  void (
                                    dragBounds.current ?? Promise.resolve([])
                                  ).then((bounds) =>
                                    setDropDay(
                                      calendarDateAtPoint(
                                        bounds,
                                        point.x,
                                        point.y,
                                      ),
                                    ),
                                  );
                                }}
                                onRelease={(session, x, y) => {
                                  void finishCalendarDrop(session, x, y);
                                }}
                                onCancel={() => {
                                  dragBounds.current = null;
                                  setDraggingSessionId(null);
                                  setDropDay(null);
                                  setMessage(
                                    "Move cancelled. No schedule changes were saved.",
                                  );
                                }}
                              />
                            )}
                            <View style={calendarStyles.agendaActions}>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Move workout: ${s.title}, scheduled ${formatLocalDate(s.scheduled_date, true)}`}
                                onPress={() => {
                                  setSelected(s);
                                  setManagingWorkout(false);
                                  setEditingMove(true);
                                  setDate(s.scheduled_date);
                                  setMoveWeek(mondayOf(s.scheduled_date));
                                  setMessage("");
                                }}
                                style={calendarStyles.agendaAction}
                              >
                                <Text style={calendarStyles.agendaActionText}>
                                  Move
                                </Text>
                              </Pressable>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Manage workout: ${s.title}`}
                                onPress={() => {
                                  setSelected(s);
                                  setManagingWorkout(true);
                                  setAddingWorkout(false);
                                  setImportingPlan(false);
                                  setEditingMove(false);
                                  setMessage("");
                                }}
                                style={calendarStyles.agendaAction}
                              >
                                <Text style={calendarStyles.agendaActionText}>
                                  Manage workout
                                </Text>
                              </Pressable>
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  </View>
                );
              })}
              {!focusedDay &&
                !sessions.some(
                  (s) =>
                    s.scheduled_date >= week &&
                    s.scheduled_date < shiftDate(week, 7),
                ) && <Body>No workouts scheduled this week.</Body>}
            </>
          )}
        </>
      )}
      <Modal
        visible={Boolean(selected && editingMove)}
        animationType="slide"
        onRequestClose={() => {
          if (!busy) {
            setEditingMove(false);
            setSelected(null);
            setManagingWorkout(false);
            setMessage("");
          }
        }}
      >
        {selected && (
          <View accessibilityViewIsModal style={{ flex: 1 }}>
            <Screen title={`Move ${selected.title}`} demo={false}>
              <Card>
                <Body>Move {selected.title} to another scheduled day.</Body>
                <Body>Originally scheduled {selected.scheduled_date}</Body>
                <Field
                  label="Destination date (YYYY-MM-DD)"
                  value={date}
                  onChangeText={setDate}
                  editable={!busy}
                />
                <View style={calendarStyles.movePreview}>
                  <View style={calendarStyles.movePreviewCell}>
                    <Text style={calendarStyles.movePreviewLabel}>BEFORE</Text>
                    <Text style={calendarStyles.movePreviewDate}>
                      {formatLocalDate(selected.scheduled_date, true)}
                    </Text>
                  </View>
                  <Text
                    style={calendarStyles.movePreviewArrow}
                    accessibilityElementsHidden
                  >
                    →
                  </Text>
                  <View style={calendarStyles.movePreviewCell}>
                    <Text style={calendarStyles.movePreviewLabel}>AFTER</Text>
                    <Text style={calendarStyles.movePreviewDate}>
                      {localDateSchema.safeParse(date).success
                        ? formatLocalDate(date, true)
                        : "Choose a date"}
                    </Text>
                  </View>
                </View>
                {!localDateSchema.safeParse(date).success && (
                  <Notice>
                    Enter a valid destination date in YYYY-MM-DD format.
                  </Notice>
                )}
                {conflicts.length > 0 && (
                  <Notice>{`Already scheduled on this date: ${conflicts.map((s) => s.title).join(", ")}. You can still move this workout here.`}</Notice>
                )}
                <Action
                  title="Confirm move"
                  onPress={() => void move()}
                  disabled={busy || !canMove}
                />
                <Action
                  title="Cancel move"
                  variant="secondary"
                  onPress={() => {
                    setEditingMove(false);
                    setSelected(null);
                    setManagingWorkout(false);
                    setMessage("");
                  }}
                  disabled={busy}
                />
                <Text style={calendarStyles.pickerLabel}>
                  Choose a nearby date
                </Text>
                <View style={calendarStyles.pickerNavigation}>
                  <Action
                    title="‹"
                    accessibilityLabel="Previous destination week"
                    variant="quiet"
                    onPress={() => setMoveWeek(shiftDate(moveWeek, -7))}
                    disabled={busy}
                  />
                  <Action
                    title="›"
                    accessibilityLabel="Next destination week"
                    variant="quiet"
                    onPress={() => setMoveWeek(shiftDate(moveWeek, 7))}
                    disabled={busy}
                  />
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={calendarStyles.destinationDays}
                >
                  {Array.from({ length: 7 }, (_, i) =>
                    shiftDate(moveWeek, i),
                  ).map((day) => (
                    <Pressable
                      key={day}
                      accessibilityRole="button"
                      accessibilityLabel={formatLocalDate(day, true)}
                      accessibilityState={{ selected: date === day }}
                      onPress={() => setDate(day)}
                      disabled={busy}
                      style={[
                        calendarStyles.destinationDay,
                        date === day && calendarStyles.destinationDaySelected,
                      ]}
                    >
                      <Text
                        style={[
                          calendarStyles.destinationDayText,
                          date === day &&
                            calendarStyles.destinationDayTextSelected,
                        ]}
                      >
                        {new Date(`${day}T12:00:00Z`).toLocaleDateString(
                          "en-US",
                          { weekday: "short", timeZone: "UTC" },
                        )}
                      </Text>
                      <Text
                        style={[
                          calendarStyles.destinationDayNumber,
                          date === day &&
                            calendarStyles.destinationDayTextSelected,
                        ]}
                      >
                        {day.slice(-2)}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
                {message ? <Notice>{message}</Notice> : null}
              </Card>
            </Screen>
          </View>
        )}
      </Modal>
      {!editingMove && <Notice>{message}</Notice>}
    </Screen>
  );
}

const calendarStyles = StyleSheet.create({
  weekNavigation: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 8,
  },
  weekRange: {
    flex: 1,
    color: palette.ink,
    fontSize: 17,
    lineHeight: 23,
    fontWeight: "700",
    textAlign: "center",
  },
  weekArrow: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: "#FFFFFF",
  },
  weekArrowText: {
    color: palette.ink,
    fontSize: 26,
    lineHeight: 30,
    fontWeight: "500",
  },
  quickActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 8,
  },
  weekStrip: { flexDirection: "row", gap: 2, marginTop: 8, marginBottom: 12 },
  day: {
    width: 48,
    minHeight: 68,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: palette.border,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  daySelected: { backgroundColor: "#163E35", borderColor: "#163E35" },
  dayDragEligible: { borderColor: "#79521D" },
  dayDropTarget: { backgroundColor: "#D9F171", borderColor: "#163E35" },
  dayName: { color: palette.muted, fontSize: 11, fontWeight: "600" },
  dayNumber: {
    color: palette.ink,
    fontSize: 17,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  daySelectedText: { color: "#FFFFFF" },
  dayMark: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: "transparent",
  },
  dayMarkActive: { backgroundColor: "#79521D" },
  dayMarkSelected: { backgroundColor: "#D9F171" },
  agendaDay: {
    minHeight: 64,
    flexDirection: "row",
    gap: 12,
    paddingVertical: 8,
    borderWidth: 2,
    borderColor: "transparent",
  },
  agendaDate: { width: 40, paddingTop: 7, alignItems: "center" },
  agendaWeekday: {
    color: palette.muted,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "700",
  },
  agendaDayNumber: {
    color: palette.ink,
    fontSize: 20,
    lineHeight: 25,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  agendaItems: { flex: 1, borderTopWidth: 1, borderColor: palette.border },
  agendaItem: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    borderBottomWidth: 1,
    borderColor: palette.border,
    paddingVertical: 4,
  },
  agendaWorkout: {
    flex: 1,
    minWidth: 110,
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  dragHandle: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: "#FFFFFF",
  },
  dragHandleText: { color: palette.forest, fontSize: 22, fontWeight: "700" },
  sportMark: { width: 6, height: 42, borderRadius: 3 },
  agendaCopy: { flex: 1, gap: 1 },
  agendaSport: {
    color: palette.muted,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
    textTransform: "capitalize",
  },
  agendaTitle: {
    color: palette.ink,
    fontSize: 16,
    lineHeight: 21,
    fontWeight: "700",
  },
  agendaMeta: { color: palette.muted, fontSize: 13, lineHeight: 18 },
  agendaChevron: { color: palette.forest, fontSize: 23, paddingHorizontal: 5 },
  agendaActions: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    paddingLeft: 16,
  },
  agendaAction: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  agendaActionText: { color: palette.forest, fontSize: 13, fontWeight: "700" },
  movePreview: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginVertical: 4,
  },
  movePreviewCell: {
    flex: 1,
    minHeight: 64,
    padding: 10,
    justifyContent: "center",
    backgroundColor: "#E8EADF",
    borderRadius: 10,
    gap: 2,
  },
  movePreviewLabel: {
    color: palette.muted,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 0.7,
    fontWeight: "700",
  },
  movePreviewDate: {
    color: palette.ink,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: "700",
  },
  movePreviewArrow: { color: palette.forest, fontSize: 20 },
  pickerLabel: {
    color: palette.muted,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    marginTop: 6,
  },
  pickerNavigation: { flexDirection: "row", justifyContent: "space-between" },
  destinationDays: { flexDirection: "row", gap: 6, paddingVertical: 3 },
  destinationDay: {
    width: 46,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 9,
    backgroundColor: "#FFFFFF",
  },
  destinationDaySelected: {
    backgroundColor: "#163E35",
    borderColor: "#163E35",
  },
  destinationDayText: { color: palette.muted, fontSize: 10, fontWeight: "600" },
  destinationDayNumber: {
    color: palette.ink,
    fontSize: 16,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  destinationDayTextSelected: { color: "#FFFFFF" },
});
