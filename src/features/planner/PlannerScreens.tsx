import { ActivityRecord } from "./ActivityRecord";
import { SessionControls } from "./SessionControls";
import { weeklyTotals } from "./activities";
import { ActivityForm } from "./ActivityForm";
import { GoalForm, WorkoutForm, PlanImportForm } from "./PlannerForms";
import { useState } from "react";
import { Text, View } from "react-native";
import { Body, Card, Screen } from "../../components/ui/Screen";
import { Action, Field, Notice } from "../../components/ui/Form";
import { WorkoutCard } from "../../components/ui/WorkoutCard";
import { usePlanner } from "./PlannerProvider";
import { moveWorkout } from "./repository";
import { mondayOf, SessionRow, shiftDate, todayInZone } from "./schema";
import { LocalDate, LocalTime, PlannedSession } from "../training/model";
import { friendlyError } from "../account/model";
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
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
  const { sessions, goal, activities, loading, error } = usePlanner();
  const today = todayInZone(zone());
  const next = [...sessions]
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
    )[0];
  const days = goal
    ? Math.ceil(
        (Date.parse(`${goal.race_date}T12:00:00Z`) -
          Date.parse(`${today}T12:00:00Z`)) /
          86400000,
      )
    : null;
  return (
    <Screen title="Today" demo={false}>
      <Card title={goal?.name ?? "Your next goal"}>
        <Text style={{ fontSize: 42, fontWeight: "800", color: "#174C3C" }}>
          {days === null
            ? "Start here"
            : days >= 0
              ? `${days} days`
              : "Race date passed"}
        </Text>
        <Body>
          {goal
            ? `${goal.race_date} · ${goal.distance_label}`
            : "Add a race goal below, then build or import your plan in Calendar."}
        </Body>
      </Card>
      <TrainingStatus />
      {!loading &&
        !error &&
        (next ? (
          <>
            <Body>
              Next workout · {next.scheduled_date} · {next.time_zone}
            </Body>
            <WorkoutCard session={cardSession(next)} demo={false} />
          </>
        ) : (
          <Card title="Space for your training">
            <Body>
              No upcoming workouts. Add a workout or import your own plan in
              Calendar.
            </Body>
          </Card>
        ))}
      <WeeklySummary />
      <GoalForm key={goal?.id ?? "new"} goal={goal} />
    </Screen>
  );
}
export function PersonalCalendar() {
  const { sessions, reload, setSession, loading, error } = usePlanner();
  const [week, setWeek] = useState(mondayOf(todayInZone(zone())));
  const [selected, setSelected] = useState<SessionRow | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function move() {
    if (!selected) return;
    setBusy(true);
    setMessage("");
    try {
      setSession(await moveWorkout(selected, date, time));
      setSelected(null);
      setMessage("Workout moved and saved.");
    } catch (error) {
      setMessage(friendlyError(error));
    } finally {
      setBusy(false);
    }
  }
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
        />
        <Action title="Next week" onPress={() => setWeek(shiftDate(week, 7))} />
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
                  action={{
                    label: "Reschedule workout",
                    onPress: () => {
                      setSelected(s);
                      setDate(s.scheduled_date);
                      setTime(s.scheduled_time?.slice(0, 5) ?? "07:00");
                      setMessage("");
                    },
                  }}
                />
              ))}
          </Card>
        ))}
      {selected && (
        <Card title={`Move ${selected.title}`}>
          <Field
            label="New workout date (YYYY-MM-DD)"
            value={date}
            onChangeText={setDate}
          />
          <Field
            label="New workout time (HH:MM)"
            value={time}
            onChangeText={setTime}
          />
          <Body>
            Timezone: {selected.time_zone}. Confirm to save this change and its
            history.
          </Body>
          <Action
            title="Confirm move"
            onPress={() => void move()}
            disabled={busy}
          />
          <Action
            title="Cancel move"
            onPress={() => setSelected(null)}
            disabled={busy}
          />
        </Card>
      )}
      {selected && (
        <SessionControls
          key={selected.id}
          session={sessions.find((s) => s.id === selected.id) ?? selected}
        />
      )}
      <Notice>{message}</Notice>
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
          <WeeklySummary />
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
