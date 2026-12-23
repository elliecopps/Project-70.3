import { useState } from "react";
import { Card, Body } from "../../components/ui/Screen";
import { Action, Notice } from "../../components/ui/Form";
import { Activity, deleteActivity } from "./activities";
import { usePlanner } from "./PlannerProvider";
export function ActivityRecord({ activity: a }: { activity: Activity }) {
  const { removeActivity } = usePlanner();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function remove() {
    setBusy(true);
    setError("");
    try {
      await deleteActivity(a.id);
      removeActivity(a.id);
    } catch {
      setError(
        "Could not delete the activity. Check your connection and refresh before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card title={`${a.sport} · ${a.started_at}`}>
      <Body>
        {Math.round(a.elapsed_seconds / 60)} min ·{" "}
        {a.distance_meters === null
          ? "Distance unknown"
          : `${a.distance_meters} m`}{" "}
        · {a.time_zone}
      </Body>
      {a.notes && <Body>{a.notes}</Body>}
      <Action
        title={
          confirming
            ? "Confirm permanent activity deletion"
            : "Delete incorrect activity"
        }
        onPress={() => {
          if (confirming) void remove();
          else setConfirming(true);
        }}
        disabled={busy}
      />
      {confirming && (
        <>
          <Body>
            Delete this actual record permanently? Its planned workout will be
            retained.
          </Body>
          <Action
            title="Keep activity"
            onPress={() => setConfirming(false)}
            disabled={busy}
          />
        </>
      )}
      <Notice>{error}</Notice>
    </Card>
  );
}
