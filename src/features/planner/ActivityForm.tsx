import { useAccount } from "../account/AccountProvider";
import { saveDraft, loadDraft, discardDraft } from "./drafts";
import { useState } from "react";
import { Card, Body } from "../../components/ui/Screen";
import { Field, Action, Notice } from "../../components/ui/Form";
import {
  ActivityInput,
  activityInputSchema,
  recordActivity,
} from "./activities";
import { SessionRow } from "./schema";
import { usePlanner } from "./PlannerProvider";
import { friendlyError } from "../account/model";
export function ActivityForm({
  session,
  onClose,
  disabled = false,
}: {
  session: SessionRow | null;
  onClose: (saved?: boolean) => void;
  disabled?: boolean;
}) {
  const { setActivity } = usePlanner();
  const { session: account } = useAccount();
  const [sport, setSport] = useState<string>(session?.sport ?? "swim");
  const [started, setStarted] = useState(new Date().toISOString());
  const [zone, setZone] = useState(
    session?.time_zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  const [minutes, setMinutes] = useState("");
  const [meters, setMeters] = useState("");
  const [notes, setNotes] = useState("");
  const [fatigue, setFatigue] =
    useState<ActivityInput["reported_fatigue"]>(null);
  const [paceTarget, setPaceTarget] =
    useState<ActivityInput["reported_pace_target"]>(null);
  const [recorded, setRecorded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function draft(action: "save" | "restore" | "discard") {
    if (!account) {
      setMessage("Sign in to use private drafts.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      if (action === "save") {
        await saveDraft(account.user.id, session?.id ?? null, {
          sport,
          started,
          zone,
          minutes,
          meters,
          notes,
          fatigue,
          paceTarget,
        });
        setMessage(
          "Private draft saved on this device. It has not been recorded as an activity.",
        );
      }
      if (action === "restore") {
        const value = await loadDraft(account.user.id, session?.id ?? null);
        if (value) {
          setSport(value.sport);
          setStarted(value.started);
          setZone(value.zone);
          setMinutes(value.minutes);
          setMeters(value.meters);
          setNotes(value.notes);
          setFatigue(value.fatigue ?? null);
          setPaceTarget(value.paceTarget ?? null);
          setMessage(
            "Draft restored. Review before saving the actual activity.",
          );
        } else setMessage("No saved draft for this workout on this device.");
      }
      if (action === "discard") {
        await discardDraft(account.user.id, session?.id ?? null);
        setMessage("Saved draft discarded.");
      }
    } catch {
      setMessage(
        "Draft storage is unavailable. Keep this form open to preserve your inputs.",
      );
    } finally {
      setBusy(false);
    }
  }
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
        source: "manual",
        reported_fatigue: fatigue ?? null,
        reported_pace_target: paceTarget ?? null,
      });
      setActivity(await recordActivity(value));
      setRecorded(true);
      if (account) {
        try {
          await discardDraft(account.user.id, session?.id ?? null);
        } catch {
          setMessage(
            "Activity saved, but its device draft could not be cleared. Discard the draft before entering another activity.",
          );
          return;
        }
      }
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
        actuals. Save a private device draft before leaving this form if
        disconnected.
      </Body>
      <Field
        label="Activity sport"
        value={sport}
        onChangeText={(value) => {
          if (!session) setSport(value);
        }}
        editable={!session && !disabled}
      />
      <Field
        label="Actual start (ISO timestamp with Z or offset)"
        value={started}
        onChangeText={setStarted}
        editable={!disabled}
      />
      <Field
        label="Activity timezone"
        value={zone}
        onChangeText={setZone}
        editable={!disabled}
      />
      <Field
        label="Actual elapsed minutes"
        value={minutes}
        onChangeText={setMinutes}
        keyboardType="decimal-pad"
        editable={!disabled}
      />
      <Field
        label="Actual meters (leave blank if unknown)"
        value={meters}
        onChangeText={setMeters}
        keyboardType="decimal-pad"
        editable={!disabled}
      />
      <Field
        label="Activity notes"
        value={notes}
        onChangeText={setNotes}
        multiline
        editable={!disabled}
      />
      <Card title="Optional workout feedback">
        <Body>
          Your coach can use this feedback in your weekly review. Tap a selected
          answer again to clear it.
        </Body>
        <Body>How tired did you feel?</Body>
        <Action
          title="Usual fatigue"
          selected={fatigue === "usual"}
          onPress={() => setFatigue(fatigue === "usual" ? null : "usual")}
          disabled={busy || disabled || recorded}
        />
        <Action
          title="Unusually tired"
          selected={fatigue === "unusually_tired"}
          onPress={() =>
            setFatigue(fatigue === "unusually_tired" ? null : "unusually_tired")
          }
          disabled={busy || disabled || recorded}
        />
        <Body>How did you do against your pace target?</Body>
        <Action
          title="Met pace target"
          selected={paceTarget === "met"}
          onPress={() => setPaceTarget(paceTarget === "met" ? null : "met")}
          disabled={busy || disabled || recorded}
        />
        <Action
          title="Missed pace target"
          selected={paceTarget === "missed"}
          onPress={() =>
            setPaceTarget(paceTarget === "missed" ? null : "missed")
          }
          disabled={busy || disabled || recorded}
        />
        <Action
          title="No pace target"
          selected={paceTarget === "no_target"}
          onPress={() =>
            setPaceTarget(paceTarget === "no_target" ? null : "no_target")
          }
          disabled={busy || disabled || recorded}
        />
      </Card>
      <Action
        title={recorded ? "Activity recorded" : "Save actual activity"}
        onPress={() => void save()}
        disabled={busy || disabled || recorded}
      />
      <Action
        title="Cancel activity entry"
        onPress={() => onClose(false)}
        disabled={busy || disabled}
      />
      <Action
        title="Save private draft"
        onPress={() => void draft("save")}
        disabled={busy || disabled}
      />
      <Action
        title="Restore private draft"
        onPress={() => void draft("restore")}
        disabled={busy || disabled}
      />
      <Action
        title="Discard saved draft"
        onPress={() => void draft("discard")}
        disabled={busy || disabled}
      />
      <Notice>{message}</Notice>
    </Card>
  );
}
