import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Action, Field, Notice } from "../../components/ui/Form";
import { Body, Card } from "../../components/ui/Screen";
import { palette } from "../../components/ui/palette";
import { backendConfig } from "../../lib/supabase";
import {
  loadFuelingRehearsal,
  saveFuelingRehearsal,
} from "./fuelingRepository";
import {
  fuelingRehearsalSaveSchema,
  numericTextSchema,
  SavedFuelingRehearsal,
} from "./fuelingRehearsal";
import {
  calculateFuelingEstimate,
  fuelingRehearsalExample,
  FuelingItem,
  FuelingSegment,
} from "./fueling";

type ItemDraft = import("./fuelingRehearsal").FuelingItemDraft;

function toDraft(item: FuelingItem): ItemDraft {
  return {
    id: item.id,
    product: item.product,
    segment: item.segment,
    labelGrams:
      item.labelGramsPerServing === null
        ? ""
        : String(item.labelGramsPerServing),
    labelSource: item.labelSource ?? "",
    plannedTime: String(item.plannedTimeMinutes),
    plannedServings:
      item.plannedServings === null ? "" : String(item.plannedServings),
    actualTime:
      item.actualTimeMinutes === null ? "" : String(item.actualTimeMinutes),
    consumedServings:
      item.consumedServings === null ? "" : String(item.consumedServings),
  };
}

function numeric(value: string): number | null {
  if (!value.trim() || !numericTextSchema.safeParse(value).success) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function calculateItems(drafts: ItemDraft[]): FuelingItem[] {
  return drafts.map((draft) => ({
    id: draft.id,
    product: draft.product.trim() || "Unnamed product",
    segment: draft.segment,
    labelGramsPerServing: numeric(draft.labelGrams),
    labelSource: draft.labelSource.trim() || null,
    plannedTimeMinutes: numeric(draft.plannedTime) ?? 0,
    plannedServings: numeric(draft.plannedServings),
    actualTimeMinutes: numeric(draft.actualTime),
    consumedServings: numeric(draft.consumedServings),
  }));
}

function formatGrams(value: number): string {
  return Number(value.toFixed(2)).toString();
}

const segments: FuelingSegment[] = ["bike", "transition", "run", "recovery"];

export function FuelingRehearsal() {
  const [drafts, setDrafts] = useState<ItemDraft[]>([]);
  const [saved, setSaved] = useState<SavedFuelingRehearsal | null>(null);
  const [loading, setLoading] = useState(backendConfig.mode === "connected");
  const [dirty, setDirty] = useState(false);
  const [exampleLoaded, setExampleLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [checkRequired, setCheckRequired] = useState(false);
  const [conflict, setConflict] = useState<SavedFuelingRehearsal | null>(null);
  const [editingOpen, setEditingOpen] = useState(false);
  const connected = backendConfig.mode === "connected";
  useEffect(() => {
    if (!connected) return;
    let active = true;
    loadFuelingRehearsal()
      .then((record) => {
        if (!active) return;
        setSaved(record);
        setDrafts(record?.items ?? []);
        setError("");
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Could not load your saved fueling rehearsal.",
          );
          setCheckRequired(true);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [connected]);
  const items = calculateItems(drafts);
  const estimate = calculateFuelingEstimate(items);
  const segmentEstimates = segments.flatMap((segment) => {
    const segmentItems = items.filter((item) => item.segment === segment);
    return segmentItems.length
      ? [{ segment, estimate: calculateFuelingEstimate(segmentItems) }]
      : [];
  });
  function update(id: string, changes: Partial<ItemDraft>) {
    setDirty(true);
    setDrafts((current) =>
      current.map((draft) =>
        draft.id === id
          ? {
              ...draft,
              ...changes,
              ...(changes.product !== undefined &&
              draft.product.trim() !== "" &&
              changes.product.trim() !== draft.product.trim()
                ? {
                    labelGrams: "",
                    labelSource: "",
                    actualTime: "",
                    consumedServings: "",
                  }
                : {}),
            }
          : draft,
      ),
    );
  }
  function addItem() {
    setDirty(true);
    setDrafts((current) => [
      ...current,
      {
        id: `rehearsal-${current.length}-${Date.now()}`,
        product: "",
        segment: "bike",
        labelGrams: "",
        labelSource: "",
        plannedTime: "",
        plannedServings: "",
        actualTime: "",
        consumedServings: "",
      },
    ]);
  }

  async function checkSavedVersion() {
    setBusy(true);
    setError("");
    try {
      const record = await loadFuelingRehearsal();
      if (!dirty) {
        setSaved(record);
        setDrafts(record?.items ?? []);
        setExampleLoaded(false);
        setConflict(null);
        setCheckRequired(false);
      } else if (!record) {
        setSaved(null);
        setConflict(null);
        setDirty(true);
        setCheckRequired(false);
        setError(
          "No saved rehearsal was found. Your edits are preserved and ready to retry.",
        );
      } else if (JSON.stringify(record.items) === JSON.stringify(drafts)) {
        setSaved(record);
        setDirty(false);
        setCheckRequired(false);
        setConflict(null);
      } else {
        setConflict(record);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not check the saved version.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!connected || loading || busy || checkRequired || exampleLoaded) return;
    const parsed = fuelingRehearsalSaveSchema.safeParse(drafts);
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Check the rehearsal fields.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const record = await saveFuelingRehearsal(
        drafts,
        saved?.updated_at ?? null,
      );
      setSaved(record);
      setDrafts(record.items);
      setDirty(false);
      setConflict(null);
    } catch (cause) {
      setCheckRequired(true);
      setError(
        cause instanceof Error ? cause.message : "Could not confirm the save.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Ride-to-run rehearsal">
      <Body>
        {loading
          ? "Loading your private rehearsal…"
          : error && !dirty
            ? error
            : saved && !dirty
              ? "Saved rehearsal · current"
              : dirty
                ? "Unsaved edits"
                : connected
                  ? "No saved rehearsal yet"
                  : "Local demo · not saved"}
      </Body>
      <Notice>{error}</Notice>
      <Body>
        Practice fueling for bike, transition, run and recovery using the
        amounts on your product labels.
      </Body>
      <Action
        title={
          editingOpen
            ? "Close rehearsal editor"
            : saved && !dirty
              ? "Review fueling rehearsal"
              : "Set up fueling rehearsal"
        }
        variant={editingOpen ? "secondary" : "primary"}
        compact
        onPress={() => setEditingOpen((open) => !open)}
        disabled={loading || busy}
      />
      {!editingOpen && drafts.length > 0 ? (
        <Text style={styles.total}>
          Planned: {formatGrams(estimate.plannedKnownGrams)} g known
          {estimate.plannedUnknownItems
            ? ` + ${estimate.plannedUnknownItems} unknown`
            : ""}{" "}
          · Consumed: {formatGrams(estimate.consumedKnownGrams)} g known
          {estimate.consumedUnknownItems
            ? ` + ${estimate.consumedUnknownItems} unknown`
            : ""}
        </Text>
      ) : null}
      {editingOpen ? (
        <>
          <View style={styles.segmentsHeader}>
            <Text style={styles.segmentTitle}>Practice by segment</Text>
            <Text style={styles.segmentOrder}>
              BIKE → TRANSITION → RUN → RECOVERY
            </Text>
          </View>
          {connected ? (
            <>
              <Action
                title={busy ? "Saving…" : "Save rehearsal"}
                variant="primary"
                compact
                onPress={() => void save()}
                disabled={loading || busy || checkRequired || exampleLoaded}
              />
              {checkRequired ? (
                <Action
                  title="Check saved version"
                  onPress={() => void checkSavedVersion()}
                  disabled={busy}
                />
              ) : null}
              {conflict ? (
                <>
                  <Body>
                    A saved copy differs from your edits. Choose which version
                    to keep.
                  </Body>
                  <Action
                    title="Use saved version"
                    variant="secondary"
                    onPress={() => {
                      setSaved(conflict);
                      setDrafts(conflict.items);
                      setDirty(false);
                      setExampleLoaded(false);
                      setConflict(null);
                      setCheckRequired(false);
                      setError("");
                    }}
                    disabled={busy}
                  />
                  <Action
                    title="Keep my edits"
                    onPress={() => {
                      setSaved(conflict);
                      setConflict(null);
                      setCheckRequired(false);
                      setDirty(true);
                      setError(
                        "Your edits are kept. Save again to replace the saved copy.",
                      );
                    }}
                    disabled={busy}
                  />
                </>
              ) : null}
            </>
          ) : null}
          <Action
            title="Add product"
            variant="secondary"
            onPress={addItem}
            disabled={loading || busy || drafts.length >= 100}
          />
          <Action
            title="Load fictional example"
            variant="secondary"
            disabled={loading || busy || drafts.length > 0}
            onPress={() => {
              setDrafts(fuelingRehearsalExample.map(toDraft));
              setExampleLoaded(true);
              setDirty(true);
            }}
          />
          {exampleLoaded ? (
            <>
              <Body>
                This fictional example stays on this device. Start your own
                rehearsal to save athlete-entered details.
              </Body>
              <Action
                title="Start your own rehearsal"
                onPress={() => {
                  setDrafts([]);
                  setExampleLoaded(false);
                  setDirty(true);
                }}
                disabled={busy}
              />
            </>
          ) : null}
          {drafts.map((draft) => (
            <View key={draft.id} style={styles.item}>
              <Field
                label="Product"
                value={draft.product}
                maxLength={200}
                onChangeText={(product) => update(draft.id, { product })}
                editable={!loading && !busy}
              />
              <Body>
                Changing an existing product name clears its label and consumed
                details. Add a separate product to keep the prior amounts.
              </Body>
              <Text accessibilityRole="header" style={styles.label}>
                Session segment
              </Text>
              <View style={styles.options}>
                {segments.map((segment) => (
                  <Action
                    key={segment}
                    title={segment}
                    selected={draft.segment === segment}
                    variant={
                      draft.segment === segment ? "primary" : "secondary"
                    }
                    onPress={() => update(draft.id, { segment })}
                    disabled={loading || busy}
                  />
                ))}
              </View>
              <Field
                label="Label carbohydrate (g per serving)"
                value={draft.labelGrams}
                maxLength={40}
                keyboardType="decimal-pad"
                onChangeText={(labelGrams) => update(draft.id, { labelGrams })}
                editable={!loading && !busy}
              />
              <Field
                label="Label source (for example, package label)"
                value={draft.labelSource}
                maxLength={200}
                onChangeText={(labelSource) =>
                  update(draft.id, { labelSource })
                }
                editable={!loading && !busy}
              />
              <Field
                label="Planned servings"
                value={draft.plannedServings}
                maxLength={40}
                keyboardType="decimal-pad"
                onChangeText={(plannedServings) =>
                  update(draft.id, { plannedServings })
                }
                editable={!loading && !busy}
              />
              <Field
                label="Planned time (minutes)"
                value={draft.plannedTime}
                maxLength={40}
                keyboardType="decimal-pad"
                onChangeText={(plannedTime) =>
                  update(draft.id, { plannedTime })
                }
                editable={!loading && !busy}
              />
              <Field
                label="Actual time (minutes; blank if unknown)"
                value={draft.actualTime}
                maxLength={40}
                keyboardType="decimal-pad"
                onChangeText={(actualTime) => update(draft.id, { actualTime })}
                editable={!loading && !busy}
              />
              <Field
                label="Consumed servings (0 if skipped; blank if unknown)"
                value={draft.consumedServings}
                maxLength={40}
                keyboardType="decimal-pad"
                onChangeText={(consumedServings) =>
                  update(draft.id, { consumedServings })
                }
                editable={!loading && !busy}
              />
              <Action
                title={`Remove ${draft.product || "product"}`}
                variant="secondary"
                onPress={() => {
                  setDirty(true);
                  setDrafts((current) =>
                    current.filter((row) => row.id !== draft.id),
                  );
                }}
                disabled={loading || busy}
              />
            </View>
          ))}
          <Text accessibilityRole="summary" style={styles.total}>
            Estimate · overall planned:{" "}
            {formatGrams(estimate.plannedKnownGrams)} g known
            {estimate.plannedUnknownItems
              ? ` + ${estimate.plannedUnknownItems} unknown`
              : ""}
            ; consumed: {formatGrams(estimate.consumedKnownGrams)} g known
            {estimate.consumedUnknownItems
              ? ` + ${estimate.consumedUnknownItems} unknown`
              : ""}
            .
          </Text>
          {segmentEstimates.map(({ segment, estimate: segmentEstimate }) => (
            <Text key={segment} style={styles.segmentEstimate}>
              {segment}: planned{" "}
              {formatGrams(segmentEstimate.plannedKnownGrams)} g known
              {segmentEstimate.plannedUnknownItems
                ? ` + ${segmentEstimate.plannedUnknownItems} unknown`
                : ""}
              ; consumed {formatGrams(segmentEstimate.consumedKnownGrams)} g
              known
              {segmentEstimate.consumedUnknownItems
                ? ` + ${segmentEstimate.consumedUnknownItems} unknown`
                : ""}
              .
            </Text>
          ))}
          <Body>
            Only a label amount with its source contributes known grams. Unknown
            labels and unrecorded consumption stay unknown. A skipped item is
            zero. No bike intake rate is applied to the run. Severe or
            persistent symptoms warrant qualified care.
          </Body>
        </>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  segmentsHeader: {
    marginTop: 2,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: palette.border,
    gap: 4,
  },
  segmentTitle: { color: palette.ink, fontSize: 16, fontWeight: "700" },
  segmentOrder: {
    color: palette.muted,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  item: {
    borderTopWidth: 1,
    borderTopColor: palette.border,
    paddingTop: 12,
    gap: 10,
  },
  label: { color: palette.ink, fontSize: 15 },
  options: { gap: 6 },
  total: { color: palette.ink, fontWeight: "700", fontSize: 16 },
  segmentEstimate: { color: palette.ink, fontSize: 14 },
});
