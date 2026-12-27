import { useState } from "react";
import { Card, Body } from "../../components/ui/Screen";
import { Action, Field, Notice } from "../../components/ui/Form";
import { SessionRow } from "./schema";
import { usePlanner } from "./PlannerProvider";
import { editWorkout, prepareUndo, undoMove } from "./repository";
import type { UndoTarget } from "./repository";
import { ActivityForm } from "./ActivityForm";
import { friendlyError } from "../account/model";
export function SessionControls({
  session,
  onSessionChange,
  disabled = false,
}: {
  session: SessionRow;
  onSessionChange?: (session: SessionRow) => void;
  disabled?: boolean;
}) {
  const { setSession, activities } = usePlanner();
  const [title, setTitle] = useState(session.title);
  const [steps, setSteps] = useState(
    JSON.stringify(session.workout_steps, null, 2),
  );
  const [logging, setLogging] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [undoTarget, setUndoTarget] = useState<UndoTarget | null>(null);
  async function save(skip = false) {
    setBusy(true);
    setMessage("");
    try {
      const updated = await editWorkout(
        session,
        title,
        JSON.parse(steps),
        skip
          ? session.status === "planned"
            ? "skipped"
            : "planned"
          : session.status,
      );
      setSession(updated);
      onSessionChange?.(updated);
      setMessage("Workout updated.");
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
  return (
    <Card title="Manage workout">
      <Body>
        Edit title and structured steps below. Dates are changed only through
        confirmed rescheduling.
      </Body>
      <Field
        label="Edit workout title"
        value={title}
        onChangeText={setTitle}
        editable={!disabled}
      />
      <Field
        label="Edit workout steps JSON"
        value={steps}
        onChangeText={setSteps}
        multiline
        editable={!disabled}
      />
      <Action
        title="Save workout details"
        onPress={() => void save()}
        disabled={busy || disabled}
      />
      <Action
        title={
          session.status === "planned"
            ? "Mark workout skipped"
            : "Restore skipped workout"
        }
        onPress={() => void save(true)}
        disabled={busy || disabled}
      />
      {undoTarget ? (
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
      ) : (
        <Action
          title="Review last manual schedule move"
          onPress={() => void reviewUndo()}
          disabled={busy || disabled}
        />
      )}
      {activities.some((a) => a.planned_session_id === session.id) ? (
        <Body>Actual activity recorded.</Body>
      ) : (
        <Action
          title="Record actual activity"
          onPress={() => setLogging(true)}
          disabled={busy || disabled}
        />
      )}
      {logging && (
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
      <Notice>{message}</Notice>
    </Card>
  );
}
