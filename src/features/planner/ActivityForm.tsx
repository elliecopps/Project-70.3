import { useState } from "react";
import { Card, Body } from "../../components/ui/Screen";
import { Field, Action, Notice } from "../../components/ui/Form";
import { activityInputSchema, recordActivity } from "./activities";
import { SessionRow } from "./schema";
import { usePlanner } from "./PlannerProvider";
import { friendlyError } from "../account/model";
export function ActivityForm({
  session,
  onClose,
}: {
  session: SessionRow | null;
  onClose: (saved?: boolean) => void;
}) {
  const { setActivity } = usePlanner();
  const [sport, setSport] = useState<string>(session?.sport ?? "swim");
  const [started, setStarted] = useState(new Date().toISOString());
  const [zone, setZone] = useState(
    session?.time_zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  const [minutes, setMinutes] = useState("");
  const [meters, setMeters] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function save() {
    setBusy(true);
    setMessage("");
    try {
      const value = activityInputSchema.parse({
        planned_session_id: session?.id ?? null,
        sport,
        started_at: started,
        time_zone: zone,
        elapsed_seconds: Number(minutes) * 60,
        distance_meters: meters ? Number(meters) : null,
        notes: notes || null,
      });
      setActivity(await recordActivity(value));
      onClose(true);
    } catch (error) {
      setMessage(
        `${friendlyError(error)} Your form is retained. Refresh before retrying if the result is uncertain.`,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card
      title={
        session ? `Record ${session.title}` : "Record an unplanned activity"
      }
    >
      <Body>
        Enter what actually happened. Plan values are not copied into your
        actuals. Keep this form open to retain an unsaved draft if disconnected.
      </Body>
      <Field
        label="Activity sport"
        value={sport}
        onChangeText={(value) => {
          if (!session) setSport(value);
        }}
        editable={!session}
      />
      <Field
        label="Actual start (ISO timestamp with Z or offset)"
        value={started}
        onChangeText={setStarted}
      />
      <Field label="Activity timezone" value={zone} onChangeText={setZone} />
      <Field
        label="Actual elapsed minutes"
        value={minutes}
        onChangeText={setMinutes}
        keyboardType="decimal-pad"
      />
      <Field
        label="Actual meters (leave blank if unknown)"
        value={meters}
        onChangeText={setMeters}
        keyboardType="decimal-pad"
      />
      <Field
        label="Activity notes"
        value={notes}
        onChangeText={setNotes}
        multiline
      />
      <Action
        title="Save actual activity"
        onPress={() => void save()}
        disabled={busy}
      />
      <Action
        title="Cancel activity entry"
        onPress={() => onClose(false)}
        disabled={busy}
      />
      <Notice>{message}</Notice>
    </Card>
  );
}
