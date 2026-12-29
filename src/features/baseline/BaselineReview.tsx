import { Action, Notice } from "../../components/ui/Form";
import { Body, Card, Screen } from "../../components/ui/Screen";
import { LocalBaselineDraft } from "./draft";
import { eventOptions, sportNames } from "./labels";
import { sports } from "./model";
import { formatTraining } from "./RecentTrainingFields";

type Props = {
  draft: LocalBaselineDraft["input"];
  sourceLabel: string;
  needsRefresh: boolean;
  canSave: boolean;
  busy: boolean;
  error: string;
  onEdit: () => void;
  onSave: () => void;
  onReload: () => void;
};

export function BaselineReview({
  draft,
  sourceLabel,
  needsRefresh,
  canSave,
  busy,
  error,
  onEdit,
  onSave,
  onReload,
}: Props) {
  const event = eventOptions.find(([value]) => value === draft.event)?.[1];
  return (
    <Screen
      title="Review training baseline"
      eyebrow="CHECK BEFORE SAVING"
      demo={false}
    >
      <Action
        title="Edit baseline"
        variant="quiet"
        onPress={onEdit}
        disabled={busy}
      />
      <Card title="Review baseline draft">
        <Body>
          Source · {draft.source === "guided" ? "Recent training" : sourceLabel}
        </Body>
        <Body>
          Focus · {draft.discipline === "running" ? "Running" : "Triathlon"} ·
          Event · {event ?? "Unknown"}
        </Body>
        <Body>Experience · {draft.experience ?? "Unknown"}</Body>
        <Body>
          Sports Coach may author ·{" "}
          {draft.authoringSports.map((sport) => sportNames[sport]).join(", ") ||
            "None selected"}
        </Body>
        {sports.map((sport) => (
          <Body key={sport}>
            {sportNames[sport]} reported recent completed work ·{" "}
            {formatTraining(draft.recentTraining[sport])}
          </Body>
        ))}
        <Body>This saves your starting point for future planning.</Body>
        {needsRefresh && (
          <Notice>
            This draft uses an older baseline revision. Reload the saved
            baseline before saving.
          </Notice>
        )}
        <Notice>{error}</Notice>
        <Action
          title={busy ? "Saving…" : "Save baseline"}
          onPress={onSave}
          disabled={busy || needsRefresh || !canSave}
        />
        {(needsRefresh || Boolean(error)) && (
          <Action
            title="Reload saved baseline and replace current edits"
            variant="secondary"
            onPress={onReload}
            disabled={busy}
          />
        )}
      </Card>
    </Screen>
  );
}
