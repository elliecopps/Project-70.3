import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Action, Field } from "../../components/ui/Form";
import { Body, Card } from "../../components/ui/Screen";
import { palette } from "../../components/ui/palette";
import {
  calculateFuelingEstimate,
  fuelingRehearsalExample,
  FuelingItem,
  FuelingSegment,
} from "./fueling";

type ItemDraft = {
  id: string;
  product: string;
  segment: FuelingSegment;
  labelGrams: string;
  labelSource: string;
  plannedTime: string;
  plannedServings: string;
  actualTime: string;
  consumedServings: string;
};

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
  if (!value.trim()) return null;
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
  const items = calculateItems(drafts);
  const estimate = calculateFuelingEstimate(items);
  const segmentEstimates = segments.flatMap((segment) => {
    const segmentItems = items.filter((item) => item.segment === segment);
    return segmentItems.length
      ? [{ segment, estimate: calculateFuelingEstimate(segmentItems) }]
      : [];
  });
  function update(id: string, changes: Partial<ItemDraft>) {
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

  return (
    <Card title="Ride-to-run fueling rehearsal">
      <Body>
        Temporary estimate. Nothing is saved to your account. Entries stay in
        memory until the app reloads. This does not set an intake target or give
        medical advice.
      </Body>
      <Action title="Add product" onPress={addItem} />
      <Action
        title="Load fictional example"
        disabled={drafts.length > 0}
        onPress={() => setDrafts(fuelingRehearsalExample.map(toDraft))}
      />
      {drafts.map((draft) => (
        <View key={draft.id} style={styles.item}>
          <Field
            label="Product"
            value={draft.product}
            onChangeText={(product) => update(draft.id, { product })}
          />
          <Body>
            Changing an existing product name clears its label and consumed
            details. Add a separate product to keep the prior amounts.
          </Body>
          <Text style={styles.label}>Session segment</Text>
          <View style={styles.options}>
            {segments.map((segment) => (
              <Action
                key={segment}
                title={segment}
                selected={draft.segment === segment}
                onPress={() => update(draft.id, { segment })}
              />
            ))}
          </View>
          <Field
            label="Label carbohydrate (g per serving)"
            value={draft.labelGrams}
            keyboardType="decimal-pad"
            onChangeText={(labelGrams) => update(draft.id, { labelGrams })}
          />
          <Field
            label="Label source (for example, package label)"
            value={draft.labelSource}
            onChangeText={(labelSource) => update(draft.id, { labelSource })}
          />
          <Field
            label="Planned servings"
            value={draft.plannedServings}
            keyboardType="decimal-pad"
            onChangeText={(plannedServings) =>
              update(draft.id, { plannedServings })
            }
          />
          <Field
            label="Planned time (minutes)"
            value={draft.plannedTime}
            keyboardType="decimal-pad"
            onChangeText={(plannedTime) => update(draft.id, { plannedTime })}
          />
          <Field
            label="Actual time (minutes; blank if unknown)"
            value={draft.actualTime}
            keyboardType="decimal-pad"
            onChangeText={(actualTime) => update(draft.id, { actualTime })}
          />
          <Field
            label="Consumed servings (0 if skipped; blank if unknown)"
            value={draft.consumedServings}
            keyboardType="decimal-pad"
            onChangeText={(consumedServings) =>
              update(draft.id, { consumedServings })
            }
          />
          <Action
            title={`Remove ${draft.product || "product"}`}
            onPress={() =>
              setDrafts((current) =>
                current.filter((row) => row.id !== draft.id),
              )
            }
          />
        </View>
      ))}
      <Text accessibilityRole="summary" style={styles.total}>
        Estimate · overall planned: {formatGrams(estimate.plannedKnownGrams)} g
        known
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
          {segment}: planned {formatGrams(segmentEstimate.plannedKnownGrams)} g
          known
          {segmentEstimate.plannedUnknownItems
            ? ` + ${segmentEstimate.plannedUnknownItems} unknown`
            : ""}
          ; consumed {formatGrams(segmentEstimate.consumedKnownGrams)} g known
          {segmentEstimate.consumedUnknownItems
            ? ` + ${segmentEstimate.consumedUnknownItems} unknown`
            : ""}
          .
        </Text>
      ))}
      <Body>
        Only a label amount with its source contributes known grams. Unknown
        labels and unrecorded consumption stay unknown. A skipped item is zero.
        No bike intake rate is applied to the run. Severe or persistent symptoms
        warrant qualified care.
      </Body>
    </Card>
  );
}

const styles = StyleSheet.create({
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
