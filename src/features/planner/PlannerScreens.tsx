import { ActivityRecord } from "./ActivityRecord";
import { SessionControls } from "./SessionControls";
import { weeklyTotals } from "./activities";
import { WeeklyComparison } from "./WeeklyComparison";
import { ActivityForm } from "./ActivityForm";
import { GoalForm, WorkoutForm, PlanImportForm } from "./PlannerForms";
import { useState } from "react";
import { useRouter } from "expo-router";
import { Modal, View } from "react-native";
import { Body, Card, Screen } from "../../components/ui/Screen";
import { Action, Field, Notice } from "../../components/ui/Form";
import { WorkoutCard } from "../../components/ui/WorkoutCard";
import { usePlanner } from "./PlannerProvider";
import { moveWorkout } from "./repository";
import {
  localDateSchema,
  localTimeSchema,
  mondayOf,
  SessionRow,
  shiftDate,
  todayInZone,
} from "./schema";
import { LocalDate, LocalTime, PlannedSession } from "../training/model";
import { friendlyError } from "../account/model";
import { TodayBrief, TodayGoal, TodayItem } from "./TodayBrief";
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
  return {
    id: session.id,
    sport: session.sport,
    title: session.title,
    summary: session.status === "skipped" ? "Skipped" : "Planned workout",
    scheduledAt: {
      date: session.scheduled_date as LocalDate,
      time: (session.scheduled_time?.slice(0, 5) ?? "00:00") as LocalTime,
      timeZone: session.time_zone,
    },
    steps: session.workout_steps,
  };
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
  const { sessions, goal, activities, loading, error, reload } = usePlanner();
  const now = new Date();
  const today = todayInZone(zone(), now);
  const [editingGoal, setEditingGoal] = useState(false);
  const [recordingSession, setRecordingSession] = useState<SessionRow | null>(
    null,
  );
  const upcoming = [...sessions]
    .filter(
      (s) =>
        s.status === "planned" &&
        !activities.some((a) => a.planned_session_id === s.id) &&
        s.scheduled_date >= today,
    )
    .sort((a, b) =>
      `${a.scheduled_date}${a.scheduled_time}`.localeCompare(
        `${b.scheduled_date}${b.scheduled_time}`,
      ),
    );
  const todays = upcoming.filter((session) => session.scheduled_date === today);
  const next = todays[0];
  const hasSessionToday = sessions.some(
    (session) => session.scheduled_date === today,
  );
  const item = (session: SessionRow): TodayItem => {
    const time = session.scheduled_time?.slice(0, 5);
    const sessionToday = todayInZone(session.time_zone, now);
    const currentTime = now.toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: session.time_zone,
    });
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
      timeLabel: time ?? "Time open",
      dateLabel: formatLocalDate(session.scheduled_date),
      timeZoneLabel:
        session.time_zone === zone() ? undefined : session.time_zone,
      stateLabel:
        session.scheduled_date === sessionToday && time && time < currentTime
          ? `SCHEDULED TODAY · ${session.sport.toUpperCase()}`
          : undefined,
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
  const start = mondayOf(today);
  const weekSessions = sessions.filter(
    (session) =>
      session.status === "planned" &&
      session.scheduled_date >= start &&
      session.scheduled_date < shiftDate(start, 7),
  );
  const weekActivities = activities.filter((activity) => {
    const date = todayInZone(zone(), new Date(activity.started_at));
    return date >= start && date < shiftDate(start, 7);
  });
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
            hasSessionToday={hasSessionToday}
            onCalendar={() => router.push("/(tabs)/calendar" as never)}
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
            onRecord={(id) =>
              setRecordingSession(
                sessions.find((session) => session.id === id) ?? null,
              )
            }
            recordingId={recordingSession?.id}
            recordForm={
              recordingSession ? (
                <ActivityForm
                  key={recordingSession.id}
                  session={recordingSession}
                  onClose={(saved) => {
                    setRecordingSession(null);
                    if (saved) void reload();
                  }}
                />
              ) : null
            }
            goalForm={
              editingGoal ? (
                <GoalForm key={goal?.id ?? "new"} goal={goal} />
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
  const { sessions, reload, setSession, loading, error } = usePlanner();
  const [week, setWeek] = useState(mondayOf(todayInZone(zone())));
  const [selected, setSelected] = useState<SessionRow | null>(null);
  const [editingMove, setEditingMove] = useState(false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [moveWeek, setMoveWeek] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function move() {
    if (!selected || !canMove) return;
    setBusy(true);
    setMessage("");
    try {
      const enteredTime = time.trim();
      const proposedTime = enteredTime
        ? enteredTime === selected.scheduled_time?.slice(0, 5)
          ? selected.scheduled_time
          : enteredTime
        : null;
      const moved = await moveWorkout(selected, date, proposedTime);
      setSession(moved);
      setWeek(mondayOf(date));
      setSelected(moved);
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
    (!time.trim() || localTimeSchema.safeParse(time.trim()).success) &&
    (date !== selected.scheduled_date ||
      (time.trim() || null) !== (selected.scheduled_time?.slice(0, 5) ?? null)),
  );
  const conflicts = selected
    ? sessions.filter((s) => s.id !== selected.id && s.scheduled_date === date)
    : [];
  return (
    <Screen title="Your calendar" demo={false}>
      <Body>
        Workouts keep their stated timezone when you travel. Dates below are
        scheduled local dates.
      </Body>
      <TrainingStatus />
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Action
          title="Previous week"
          onPress={() => setWeek(shiftDate(week, -7))}
          disabled={busy}
        />
        <Action
          title="Next week"
          onPress={() => setWeek(shiftDate(week, 7))}
          disabled={busy}
        />
      </View>
      {!loading &&
        !error &&
        Array.from({ length: 7 }, (_, i) => shiftDate(week, i)).map((day) => (
          <Card key={day} title={day}>
            {sessions.filter((s) => s.scheduled_date === day).length === 0 && (
              <Body>No workouts scheduled</Body>
            )}
            {sessions
              .filter((s) => s.scheduled_date === day)
              .map((s) => (
                <WorkoutCard
                  key={s.id}
                  session={cardSession(s)}
                  demo={false}
                  scheduledTimeLabel={
                    s.scheduled_time?.slice(0, 5) ?? "Time open"
                  }
                  action={{
                    label: "Reschedule workout",
                    disabled: busy,
                    onPress: () => {
                      setSelected(s);
                      setEditingMove(true);
                      setDate(s.scheduled_date);
                      setTime(s.scheduled_time?.slice(0, 5) ?? "");
                      setMoveWeek(mondayOf(s.scheduled_date));
                      setMessage("");
                    },
                  }}
                />
              ))}
          </Card>
        ))}
      <Modal
        visible={Boolean(selected && editingMove)}
        animationType="slide"
        onRequestClose={() => {
          if (!busy) {
            setEditingMove(false);
            setMessage("");
          }
        }}
      >
        {selected && (
          <View accessibilityViewIsModal style={{ flex: 1 }}>
            <Screen title={`Move ${selected.title}`} demo={false}>
              <Card>
                <Body>
                  Originally scheduled {selected.scheduled_date} ·{" "}
                  {selected.scheduled_time?.slice(0, 5) ?? "Time open"} ·{" "}
                  {selected.time_zone}
                </Body>
                <Body>
                  Choose a destination date. Leave time blank to keep it
                  untimed.
                </Body>
                <View style={{ flexDirection: "row", gap: 12 }}>
                  <Action
                    title="Prev week"
                    accessibilityLabel="Previous destination week"
                    onPress={() => setMoveWeek(shiftDate(moveWeek, -7))}
                    disabled={busy}
                  />
                  <Action
                    title="Next week"
                    accessibilityLabel="Next destination week"
                    onPress={() => setMoveWeek(shiftDate(moveWeek, 7))}
                    disabled={busy}
                  />
                </View>
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
                >
                  {Array.from({ length: 7 }, (_, i) =>
                    shiftDate(moveWeek, i),
                  ).map((day) => (
                    <Action
                      key={day}
                      title={day}
                      selected={date === day}
                      onPress={() => setDate(day)}
                      disabled={busy}
                    />
                  ))}
                </View>
                <Field
                  label="New workout date (YYYY-MM-DD)"
                  value={date}
                  onChangeText={setDate}
                  editable={!busy}
                />
                <Field
                  label="New workout time (HH:MM, blank for no set time)"
                  value={time}
                  onChangeText={setTime}
                  editable={!busy}
                  placeholder="Time open"
                />
                <Body>
                  Proposed: {date || "Choose a date"} ·{" "}
                  {time.trim() || "Time open"} · {selected.time_zone}
                </Body>
                {!localDateSchema.safeParse(date).success && (
                  <Notice>
                    Enter a valid destination date in YYYY-MM-DD format.
                  </Notice>
                )}
                {Boolean(time.trim()) &&
                  !localTimeSchema.safeParse(time.trim()).success && (
                    <Notice>
                      Enter a valid time in HH:MM format, or leave it blank.
                    </Notice>
                  )}
                {conflicts.length > 0 && (
                  <Notice>{`Already scheduled on this date: ${conflicts.map((s) => `${s.title} (${s.scheduled_time?.slice(0, 5) ?? "Time open"})`).join(", ")}. You can still move this workout here.`}</Notice>
                )}
                <Body>Confirm to save this change and its move history.</Body>
                <Action
                  title="Confirm move"
                  onPress={() => void move()}
                  disabled={busy || !canMove}
                />
                <Action
                  title="Cancel move"
                  onPress={() => {
                    setEditingMove(false);
                    setMessage("");
                  }}
                  disabled={busy}
                />
                {message ? <Notice>{message}</Notice> : null}
              </Card>
            </Screen>
          </View>
        )}
      </Modal>
      {selected && (
        <SessionControls
          key={selected.id}
          session={sessions.find((s) => s.id === selected.id) ?? selected}
          disabled={busy}
          onSessionChange={(updated) => {
            setSelected(updated);
            setWeek(mondayOf(updated.scheduled_date));
          }}
        />
      )}
      {!editingMove && <Notice>{message}</Notice>}
      <WorkoutForm onSaved={setSession} />
      <PlanImportForm onImported={reload} />
    </Screen>
  );
}

export function WeeklySummary() {
  const { sessions, activities } = usePlanner();
  const [week, setWeek] = useState(mondayOf(todayInZone(zone())));
  const totals = weeklyTotals(sessions, activities, week, zone());
  return (
    <Card title={`Week of ${week}`}>
      <Body>
        Actuals use your device timezone ({zone()}). Planned values include
        explicitly entered step durations and distances; missing values and rest
        are not estimated.
      </Body>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Action
          title="Earlier totals"
          onPress={() => setWeek(shiftDate(week, -7))}
        />
        <Action
          title="Later totals"
          onPress={() => setWeek(shiftDate(week, 7))}
        />
      </View>
      {totals.map((t) => (
        <Body key={t.sport}>
          {t.sport}: {t.completedCount} activities / {t.plannedCount} workouts
          planned · {t.actualMeters} m actual / {t.plannedMeters} m planned ·{" "}
          {Math.round(t.actualSeconds / 60)} min actual /{" "}
          {Math.round(t.plannedSeconds / 60)} min planned
          {t.missingDistances
            ? ` · ${t.missingDistances} actual distances unknown`
            : ""}
        </Body>
      ))}
    </Card>
  );
}
export function PersonalProgress() {
  const { activities, loading, error } = usePlanner();
  const [logging, setLogging] = useState(false);
  return (
    <Screen title="Your activity record" demo={false}>
      <TrainingStatus />
      {!loading && !error && (
        <>
          <WeeklyComparison />
          <Action
            title="Record unplanned activity"
            onPress={() => setLogging(true)}
          />
          {logging && (
            <ActivityForm session={null} onClose={() => setLogging(false)} />
          )}
          {activities.length === 0 && (
            <Body>No actual activities recorded yet.</Body>
          )}
          {[...activities]
            .sort((a, b) => b.started_at.localeCompare(a.started_at))
            .map((a) => (
              <ActivityRecord key={a.id} activity={a} />
            ))}
        </>
      )}
    </Screen>
  );
}
