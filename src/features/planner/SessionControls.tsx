import { useState } from "react";
import { Text } from "react-native";
import { Card, Body } from "../../components/ui/Screen";
import { Action, Field, Notice } from "../../components/ui/Form";
import { SessionRow, stepsSchema } from "./schema";
import { usePlanner } from "./PlannerProvider";
import { editWorkout, prepareUndo, undoMove } from "./repository";
import type { UndoTarget } from "./repository";
import { ActivityForm } from "./ActivityForm";
import { friendlyError } from "../account/model";

type StepDraft = {
  id: string;
  label: string;
  instruction: string;
  repeats: string;
  distanceMeters: string;
  durationMinutes: string;
  restSeconds: string;
};

function draftSteps(steps: SessionRow["workout_steps"]): StepDraft[] {
  return steps.map((step) => ({
    id: step.id,
    label: step.label,
    instruction: step.instruction,
    repeats: step.repeats?.toString() ?? "",
    distanceMeters: step.distanceMeters?.toString() ?? "",
    durationMinutes: step.durationMinutes?.toString() ?? "",
    restSeconds: step.restSeconds?.toString() ?? "",
  }));
}

function numberOrUndefined(value: string): number | undefined {
  return value.trim() === "" ? undefined : Number(value);
}

function stepsForSave(steps: StepDraft[]) {
  return steps.map((step) => ({
    id: step.id,
    label: step.label,
    instruction: step.instruction,
    ...(step.repeats.trim()
      ? { repeats: numberOrUndefined(step.repeats) }
      : {}),
    ...(step.distanceMeters.trim()
      ? { distanceMeters: numberOrUndefined(step.distanceMeters) }
      : {}),
    ...(step.durationMinutes.trim()
      ? { durationMinutes: numberOrUndefined(step.durationMinutes) }
      : {}),
    ...(step.restSeconds.trim()
      ? { restSeconds: numberOrUndefined(step.restSeconds) }
      : {}),
  }));
}

function stepPreview(step: StepDraft): string {
  const cleanNumber = (value: string) => {
    const number = Number(value);
    return value.trim() && Number.isFinite(number) ? number : undefined;
  };
  const repeats = cleanNumber(step.repeats);
  const distance = cleanNumber(step.distanceMeters);
  const minutes = cleanNumber(step.durationMinutes);
  const rest = cleanNumber(step.restSeconds);
  const measures = [
    distance !== undefined ? `${distance} meters` : "",
    minutes !== undefined ? `${minutes} minutes` : "",
  ].filter(Boolean);
  const measure = measures.join(" and ");
  const parts = [
    repeats !== undefined
      ? `${repeats} ${repeats === 1 ? "round" : "rounds"}${measure ? ` of ${measure}` : ""}`
      : measure,
    rest !== undefined ? `rest for ${rest} seconds` : "",
  ].filter(Boolean);
  const label = step.label.trim() || "Untitled step";
  return `${label}${parts.length ? `: ${parts.join(", then ")}` : ""}${step.instruction.trim() ? `. ${step.instruction.trim()}` : ". Add an instruction."}`;
}

let nextStepId = 1;
function createStep(): StepDraft {
  return {
    id: `workout-step-${Date.now()}-${nextStepId++}`,
    label: "New step",
    instruction: "",
    repeats: "",
    distanceMeters: "",
    durationMinutes: "",
    restSeconds: "",
  };
}

export function SessionControls({
  session,
  onSessionChange,
  disabled = false,
  detailsOnly = false,
  onCloseEditor,
}: {
  session: SessionRow;
  onSessionChange?: (session: SessionRow) => void;
  disabled?: boolean;
  detailsOnly?: boolean;
  onCloseEditor?: () => void;
}) {
  const { setSession, activities } = usePlanner();
  const [title, setTitle] = useState(session.title);
  const [steps, setSteps] = useState(() => draftSteps(session.workout_steps));
  const [logging, setLogging] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [undoTarget, setUndoTarget] = useState<UndoTarget | null>(null);
  async function save(skip = false) {
    setBusy(true);
    setMessage("");
    try {
      let savedSteps = session.workout_steps;
      if (!skip) {
        const parsedSteps = stepsSchema.safeParse(stepsForSave(steps));
        if (!parsedSteps.success) {
          const issue = parsedSteps.error.issues[0];
          const [stepIndex, field] = issue.path;
          const fieldNames: Record<string, string> = {
            id: "ID",
            label: "name",
            instruction: "instruction",
            repeats: "repeats",
            distanceMeters: "distance",
            durationMinutes: "duration",
            restSeconds: "rest",
          };
          const location =
            typeof stepIndex === "number"
              ? `Step ${stepIndex + 1}${typeof field === "string" ? ` ${fieldNames[field] ?? field}` : ""}`
              : "Workout steps";
          setMessage(`${location}: ${issue.message}`);
          return;
        }
        savedSteps = parsedSteps.data;
      }
      const updated = await editWorkout(
        session,
        skip ? session.title : title,
        savedSteps,
        skip
          ? session.status === "planned"
            ? "skipped"
            : "planned"
          : session.status,
      );
      setSession(updated);
      onSessionChange?.(updated);
      if (!skip) {
        setTitle(updated.title);
        setSteps(draftSteps(updated.workout_steps));
      }
      setMessage(skip ? "Workout status updated." : "Workout updated.");
    } catch (error) {
      setMessage(friendlyError(error));
    } finally {
      setBusy(false);
    }
  }
  async function reviewUndo() {
    setBusy(true);
    setMessage("");
    try {
      const prepared = await prepareUndo(session);
      if (!prepared) {
        setMessage("There is no new manual schedule move to undo.");
        return;
      }
      setUndoTarget(prepared);
    } catch (error) {
      setMessage(friendlyError(error));
    } finally {
      setBusy(false);
    }
  }
  async function undo() {
    if (!undoTarget) return;
    setBusy(true);
    setMessage("");
    try {
      const updated = await undoMove(session.id, undoTarget);
      setSession(updated);
      onSessionChange?.(updated);
      setUndoTarget(null);
      setMessage(
        "Previous schedule restored. The change is recorded in history.",
      );
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "40001"
      ) {
        setUndoTarget(null);
        setMessage(
          "Schedule changed since this review. Review the latest manual move before undoing it.",
        );
      } else {
        setMessage(friendlyError(error));
      }
    } finally {
      setBusy(false);
    }
  }
  function updateStep(index: number, key: keyof StepDraft, value: string) {
    setSteps((current) =>
      current.map((step, stepIndex) =>
        stepIndex === index ? { ...step, [key]: value } : step,
      ),
    );
  }

  const hasUnsavedEdits =
    title !== session.title ||
    JSON.stringify(steps) !== JSON.stringify(draftSteps(session.workout_steps));

  return (
    <Card title="Manage workout">
      <Body>
        Edit title and structured steps below. Dates are changed only through
        confirmed rescheduling.
      </Body>
      <Body>
        Scheduled {session.scheduled_date} ·{" "}
        {session.scheduled_time?.slice(0, 5) ?? "Time open"} ·{" "}
        {session.time_zone}
      </Body>
      <Field
        label="Workout title"
        value={title}
        onChangeText={setTitle}
        editable={!disabled && !busy}
      />
      <Text accessibilityRole="header">Workout steps</Text>
      {steps.map((step, index) => (
        <Card key={step.id} title={`Step ${index + 1}`}>
          <Field
            label={`Step ${index + 1} name`}
            value={step.label}
            onChangeText={(value) => updateStep(index, "label", value)}
            editable={!disabled && !busy}
          />
          <Field
            label={`Step ${index + 1} instruction`}
            value={step.instruction}
            onChangeText={(value) => updateStep(index, "instruction", value)}
            multiline
            editable={!disabled && !busy}
          />
          <Field
            label={`Step ${index + 1} repeats (optional)`}
            value={step.repeats}
            onChangeText={(value) => updateStep(index, "repeats", value)}
            keyboardType="numeric"
            placeholder="Leave blank if not repeated"
            editable={!disabled && !busy}
          />
          <Field
            label={`Step ${index + 1} distance in meters (optional)`}
            value={step.distanceMeters}
            onChangeText={(value) => updateStep(index, "distanceMeters", value)}
            keyboardType="decimal-pad"
            placeholder="Leave blank if not distance based"
            editable={!disabled && !busy}
          />
          <Field
            label={`Step ${index + 1} duration in minutes (optional)`}
            value={step.durationMinutes}
            onChangeText={(value) =>
              updateStep(index, "durationMinutes", value)
            }
            keyboardType="decimal-pad"
            placeholder="Leave blank if not time based"
            editable={!disabled && !busy}
          />
          <Field
            label={`Step ${index + 1} rest in seconds (optional)`}
            value={step.restSeconds}
            onChangeText={(value) => updateStep(index, "restSeconds", value)}
            keyboardType="numeric"
            placeholder="Leave blank if no rest"
            editable={!disabled && !busy}
          />
          <Body>{stepPreview(step)}</Body>
          <Action
            title={`Remove step ${index + 1}`}
            onPress={() =>
              setSteps((current) =>
                current.filter((_, stepIndex) => stepIndex !== index),
              )
            }
            disabled={disabled || busy || steps.length <= 1}
          />
        </Card>
      ))}
      <Action
        title="Add step"
        onPress={() =>
          setSteps((current) =>
            current.length < 100 ? [...current, createStep()] : current,
          )
        }
        disabled={disabled || busy || steps.length >= 100}
      />
      <Action
        title="Save workout details"
        onPress={() => void save()}
        disabled={busy || disabled}
      />
      {!detailsOnly && (
        <Action
          title={
            session.status === "planned"
              ? "Mark workout skipped"
              : "Restore skipped workout"
          }
          onPress={() => void save(true)}
          disabled={busy || disabled}
        />
      )}
      {!detailsOnly && undoTarget ? (
        <>
          <Body>
            Confirm schedule change: {undoTarget.currentDate} at{" "}
            {undoTarget.currentTime ?? "no set time"} (
            {undoTarget.currentTimeZone}) to {undoTarget.previousDate} at{" "}
            {undoTarget.previousTime ?? "no set time"} (
            {undoTarget.previousTimeZone}).
          </Body>
          <Action
            title="Confirm undo schedule move"
            onPress={() => void undo()}
            disabled={busy || disabled}
          />
          <Action
            title="Cancel undo"
            onPress={() => setUndoTarget(null)}
            disabled={busy}
          />
        </>
      ) : !detailsOnly ? (
        <Action
          title="Review last manual schedule move"
          onPress={() => void reviewUndo()}
          disabled={busy || disabled}
        />
      ) : null}
      {!detailsOnly &&
        (activities.some((a) => a.planned_session_id === session.id) ? (
          <Body>Actual activity recorded.</Body>
        ) : (
          <Action
            title="Record actual activity"
            onPress={() => setLogging(true)}
            disabled={busy || disabled}
          />
        ))}
      {!detailsOnly && logging && (
        <ActivityForm
          session={session}
          disabled={disabled}
          onClose={(saved) => {
            setLogging(false);
            setMessage(
              saved
                ? "Actual activity saved. Review it in Progress."
                : "Activity entry cancelled.",
            );
          }}
        />
      )}
      {onCloseEditor && (
        <Action
          title={
            hasUnsavedEdits ? "Discard unsaved edits" : "Close workout editor"
          }
          onPress={onCloseEditor}
          disabled={busy}
        />
      )}
      <Notice>{message}</Notice>
    </Card>
  );
}
