import { useState } from "react";
import { Card, Body } from "../../components/ui/Screen";
import { Action, Field, Notice } from "../../components/ui/Form";
import { SessionRow } from "./schema";
import { usePlanner } from "./PlannerProvider";
import { editWorkout, undoMove } from "./repository";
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
  async function undo() {
    setBusy(true);
    setMessage("");
    try {
      const updated = await undoMove(session.id);
      setSession(updated);
      onSessionChange?.(updated);
      setMessage(
        "Previous schedule restored. The change is recorded in history.",
      );
    } catch {
      setMessage(
        "Could not undo. There may be no previous move, or you may be disconnected. Refresh and retry.",
      );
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
      <Action
        title="Undo last schedule move"
        onPress={() => void undo()}
        disabled={busy || disabled}
      />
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
