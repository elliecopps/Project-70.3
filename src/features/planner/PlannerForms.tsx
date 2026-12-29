import { useState } from "react";
import { Body, Card } from "../../components/ui/Screen";
import { Action, Field, Notice } from "../../components/ui/Form";
import { friendlyError } from "../account/model";
import { useProfileTrainingSettings } from "../account/ProfileContext";
import { usePlanner } from "./PlannerProvider";
import { addWorkout, importPlan, saveGoal } from "./repository";
import { Goal, parsePlan, PlanImport, SessionRow, todayInZone } from "./schema";
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
export function GoalForm({ goal }: { goal: Goal | null }) {
  const { setGoal } = usePlanner();
  const [name, setName] = useState(goal?.name ?? "");
  const [date, setDate] = useState(goal?.race_date ?? "");
  const [distance, setDistance] = useState(goal?.distance_label ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function save() {
    setBusy(true);
    setMessage("");
    try {
      setGoal(
        await saveGoal(
          { name, race_date: date, distance_label: distance },
          goal?.id,
        ),
      );
      setMessage("Race goal saved.");
    } catch (error) {
      setMessage(friendlyError(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card title="Race goal">
      <Field label="Race name" value={name} onChangeText={setName} />
      <Field
        label="Race date (YYYY-MM-DD)"
        value={date}
        onChangeText={setDate}
      />
      <Field
        label="Race distance label"
        value={distance}
        onChangeText={setDistance}
      />
      <Action
        title="Save race goal"
        onPress={() => void save()}
        disabled={busy}
      />
      <Notice>{message}</Notice>
    </Card>
  );
}
export function WorkoutForm({
  onSaved,
  initialDate,
}: {
  onSaved: (s: SessionRow) => void;
  initialDate?: string;
}) {
  const trainingZone = useProfileTrainingSettings()?.time_zone ?? zone();
  const [title, setTitle] = useState("");
  const [sport, setSport] = useState("swim");
  const [date, setDate] = useState(initialDate ?? todayInZone(trainingZone));
  const [timeZone, setTimeZone] = useState(trainingZone);
  const [instructions, setInstructions] = useState("");
  const [minutes, setMinutes] = useState("");
  const [distance, setDistance] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function save() {
    setBusy(true);
    setMessage("");
    try {
      const { workoutInputSchema } = await import("./schema");
      const input = workoutInputSchema.parse({
        title,
        sport,
        date,
        timeZone,
        steps: [
          {
            id: "main",
            label: "Your workout",
            instruction: instructions,
            ...(minutes ? { durationMinutes: Number(minutes) } : {}),
            ...(distance ? { distanceMeters: Number(distance) } : {}),
          },
        ],
      });
      onSaved(await addWorkout(input));
      setTitle("");
      setInstructions("");
      setMessage("Workout saved.");
    } catch (error) {
      setMessage(friendlyError(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card title="Add your workout">
      <Field label="Workout title" value={title} onChangeText={setTitle} />
      <Field
        label="Sport (swim, bike, run, strength)"
        value={sport}
        onChangeText={setSport}
      />
      <Field
        label="Workout date (YYYY-MM-DD)"
        value={date}
        onChangeText={setDate}
      />
      <Field
        label="Workout timezone"
        value={timeZone}
        onChangeText={setTimeZone}
      />
      <Field
        label="Planned minutes (optional)"
        value={minutes}
        onChangeText={setMinutes}
        keyboardType="decimal-pad"
      />
      <Field
        label="Planned meters (optional)"
        value={distance}
        onChangeText={setDistance}
        keyboardType="decimal-pad"
      />
      <Field
        label="Your workout instructions"
        value={instructions}
        onChangeText={setInstructions}
        multiline
      />
      <Action
        title="Save workout"
        onPress={() => void save()}
        disabled={busy}
      />
      <Notice>{message}</Notice>
    </Card>
  );
}
export function PlanImportForm({
  onImported,
  sessions,
  calendarReady,
}: {
  sessions: readonly SessionRow[];
  calendarReady: boolean;
  onImported: (planId: string) => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<PlanImport | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  function review() {
    setMessage("");
    try {
      setPreview(parsePlan(text));
    } catch {
      setPreview(null);
      setMessage(
        "Invalid plan. Follow the documented JSON format, use real dates and timezones, and include workout instructions.",
      );
    }
  }
  async function confirm() {
    if (!preview || !calendarReady) return;
    setBusy(true);
    setMessage("");
    let planId: string;
    try {
      planId = await importPlan(preview);
    } catch {
      setMessage(
        "Import could not be confirmed. Refresh the calendar before retrying to avoid duplicate plans.",
      );
      setBusy(false);
      return;
    }
    setPreview(null);
    setText("");
    setMessage("Plan saved. Refreshing your calendar…");
    try {
      await onImported(planId);
      setMessage("Plan saved.");
    } catch {
      setMessage("Plan saved. Refresh to see the latest calendar.");
    } finally {
      setBusy(false);
    }
  }
  const calendarDays = new Set(
    sessions
      .filter((session) => session.status === "planned")
      .map(
        ({ scheduled_date, time_zone, sport }) =>
          `${scheduled_date}|${time_zone}|${sport}`,
      ),
  );
  const fileDays = new Map<string, number>();
  const reviewed = (preview?.workouts ?? []).map((workout) => {
    const day = `${workout.date}|${workout.timeZone}|${workout.sport}`;
    fileDays.set(day, (fileDays.get(day) ?? 0) + 1);
    return { workout, day, calendarMatch: calendarDays.has(day) };
  });
  const reviewMatches = reviewed.some(
    ({ day, calendarMatch }) => calendarMatch || (fileDays.get(day) ?? 0) > 1,
  );
  return (
    <Card title="Bring your own plan">
      <Body>
        Paste plan JSON using the format in docs/implementation/plan-format.md.
        Review every workout before confirming. Import adds workouts; it does
        not replace existing ones.
      </Body>
      <Field
        label="Plan JSON"
        value={text}
        onChangeText={(value) => {
          setText(value);
          setPreview(null);
        }}
        multiline
        editable={!busy}
      />
      <Action title="Preview plan" onPress={review} disabled={busy} />
      {preview && (
        <>
          <Body>
            {preview.name} · {preview.workouts.length} workouts
          </Body>
          {reviewed.map(({ workout: s, day, calendarMatch }, i) => (
            <Card key={i} title={`${s.date} · ${s.title}`}>
              <Body>
                {s.sport} · {s.timeZone}
              </Body>
              {calendarMatch && (
                <Body>
                  Matches the date, sport, and timezone of a planned workout on
                  your loaded Calendar.
                </Body>
              )}
              {(fileDays.get(day) ?? 0) > 1 && (
                <Body>
                  Another workout in this file has the same date, sport, and
                  timezone. Multiple workouts can be scheduled on the same date;
                  review this possible duplicate before appending.
                </Body>
              )}
              {s.steps.map((step) => (
                <Body key={step.id}>
                  {step.label}: {step.repeats ?? 1} ×{" "}
                  {step.distanceMeters ? `${step.distanceMeters} m` : ""}{" "}
                  {step.durationMinutes ? `${step.durationMinutes} min` : ""}{" "}
                  {step.restSeconds ? `rest ${step.restSeconds} sec` : ""} ·{" "}
                  {step.instruction}
                </Body>
              ))}
            </Card>
          ))}
          {reviewMatches && (
            <Card title="Possible duplicate workouts">
              <Body>
                Review these workouts before appending. You can cancel and edit
                the JSON, or import while keeping the existing Calendar.
              </Body>
            </Card>
          )}
          {!calendarReady && (
            <Notice>Refresh your Calendar before confirming an import.</Notice>
          )}
          <Action
            title={
              reviewMatches
                ? "Append plan and keep existing workouts"
                : "Confirm plan import"
            }
            onPress={() => void confirm()}
            disabled={busy || !calendarReady}
          />
          <Action
            title="Cancel import"
            onPress={() => setPreview(null)}
            disabled={busy}
          />
        </>
      )}
      <Notice>{message}</Notice>
    </Card>
  );
}
