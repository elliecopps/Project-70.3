import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Action, Field, Notice } from "../../components/ui/Form";
import { Body, Card, Screen } from "../../components/ui/Screen";
import { palette } from "../../components/ui/palette";
import { backendConfig } from "../../lib/supabase";
import { FuelingRehearsal } from "./FuelingRehearsal";
import { useOptionalPlanner } from "../planner/PlannerProvider";
import { todayInZone } from "../planner/schema";
import {
  PantryItem,
  PantryItemInput,
  pantryItemInputSchema,
  storageLocations,
} from "./pantry";
import {
  deletePantryItem,
  loadPantryItems,
  savePantryItem,
} from "./repository";

const storageNames = {
  pantry: "Pantry",
  fridge: "Fridge",
  freezer: "Freezer",
} as const;
const blank = (): PantryItemInput => ({
  name: "",
  quantity_text: "",
  storage_location: "pantry",
  use_by_date: "",
});

function NextPlannedRide() {
  const planner = useOptionalPlanner();
  const nextRide = planner?.sessions
    .filter(
      (session) =>
        session.sport === "bike" &&
        session.status === "planned" &&
        session.scheduled_date >= todayInZone(session.time_zone) &&
        !planner.activities.some(
          ({ planned_session_id }) => planned_session_id === session.id,
        ),
    )
    .sort(
      (a, b) =>
        a.scheduled_date.localeCompare(b.scheduled_date) ||
        a.id.localeCompare(b.id),
    )[0];
  const duration = nextRide?.workout_steps.length
    ? nextRide.workout_steps.every(
        (step) => typeof step.durationMinutes === "number",
      )
      ? nextRide.workout_steps.reduce(
          (sum, step) =>
            sum + (step.durationMinutes ?? 0) * (step.repeats ?? 1),
          0,
        )
      : null
    : null;
  return (
    <Card title="Next planned bike session">
      {!planner ? (
        <Body>No upcoming ride details are available here.</Body>
      ) : planner.loading ? (
        <Body>Loading the scheduled ride…</Body>
      ) : planner.error ? (
        <Body>
          Your schedule is unavailable. Ride details could not be loaded.
        </Body>
      ) : nextRide ? (
        <>
          <Text style={styles.name}>{nextRide.title}</Text>
          <Body>
            {new Date(
              `${nextRide.scheduled_date}T12:00:00Z`,
            ).toLocaleDateString(undefined, {
              weekday: "short",
              month: "short",
              day: "numeric",
              timeZone: "UTC",
            })}
            {duration !== null
              ? ` · ${duration} min of planned work`
              : " · Duration not entered"}
          </Body>
        </>
      ) : (
        <Body>No upcoming planned bike session.</Body>
      )}
    </Card>
  );
}

export function PantryScreen() {
  const [items, setItems] = useState<PantryItem[]>([]);
  const [draft, setDraft] = useState<PantryItemInput>(blank());
  const [editing, setEditing] = useState<string | undefined>();
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(backendConfig.mode === "connected");
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [verifyBeforeCreate, setVerifyBeforeCreate] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState<PantryItem | null>(null);
  const connected = backendConfig.mode === "connected";

  useEffect(() => {
    if (!connected) return;
    let active = true;
    loadPantryItems()
      .then((loadedItems) => {
        if (active) {
          setItems(loadedItems);
          setLoadError("");
          setVerifyBeforeCreate(false);
        }
      })
      .catch((cause: unknown) => {
        if (active)
          setLoadError(
            cause instanceof Error
              ? cause.message
              : "Could not load your pantry inventory.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt, connected]);

  async function submit() {
    if (busy || loading || loadError || (verifyBeforeCreate && !editing))
      return;
    const parsed = pantryItemInputSchema.safeParse(draft);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the item details.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const saved = await savePantryItem(parsed.data, editing);
      setItems((current) =>
        editing
          ? current
              .map((item) => (item.id === saved.id ? saved : item))
              .sort((a, b) => a.name.localeCompare(b.name))
          : [...current, saved].sort((a, b) => a.name.localeCompare(b.name)),
      );
      setDraft(blank());
      setEditing(undefined);
      setFormOpen(false);
    } catch (cause) {
      if (!editing) setVerifyBeforeCreate(true);
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not save this pantry item.",
      );
    } finally {
      setBusy(false);
    }
  }

  function beginEdit(item: PantryItem) {
    setFormOpen(true);
    setEditing(item.id);
    setDraft({
      name: item.name,
      quantity_text: item.quantity_text ?? "",
      storage_location: item.storage_location,
      use_by_date: item.use_by_date ?? "",
    });
    setError("");
  }

  async function remove(item: PantryItem) {
    if (busy || loading || loadError) return;
    setBusy(true);
    setError("");
    try {
      await deletePantryItem(item.id);
      setItems((current) => current.filter((row) => row.id !== item.id));
      setConfirmDelete(null);
      if (editing === item.id) {
        setDraft(blank());
        setEditing(undefined);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not delete this pantry item.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="Nutrition" eyebrow="FUEL & SUPPLIES" demo={!connected}>
      <NextPlannedRide />
      <FuelingRehearsal />
      {!connected ? (
        <Card title="Home inventory">
          <Body>
            No pantry items are recorded in this demo. Connect and sign in to
            keep a private inventory.
          </Body>
        </Card>
      ) : (
        <>
          <Card title="Your inventory">
            <Action
              title={
                formOpen
                  ? editing
                    ? "Cancel edit"
                    : "Close item form"
                  : "Add inventory item"
              }
              variant="secondary"
              onPress={() => {
                setFormOpen((open) => !open);
                if (formOpen) {
                  setDraft(blank());
                  setEditing(undefined);
                  setError("");
                }
              }}
              disabled={busy}
            />
          </Card>
          {formOpen ? (
            <Card title={editing ? "Edit inventory item" : "Add to inventory"}>
              <Field
                label="Item name"
                value={draft.name}
                onChangeText={(name) => setDraft({ ...draft, name })}
                maxLength={120}
                editable={!busy}
                placeholder="For example, oats"
              />
              <Field
                label="Quantity (optional)"
                value={draft.quantity_text ?? ""}
                onChangeText={(quantity_text) =>
                  setDraft({ ...draft, quantity_text })
                }
                maxLength={80}
                editable={!busy}
                placeholder="For example, half a bag"
              />
              <Text style={styles.label}>Stored in</Text>
              <View style={styles.options}>
                {storageLocations.map((location) => (
                  <Pressable
                    key={location}
                    accessibilityRole="radio"
                    accessibilityState={{
                      checked: draft.storage_location === location,
                      disabled: busy,
                    }}
                    disabled={busy}
                    onPress={() =>
                      setDraft({ ...draft, storage_location: location })
                    }
                    style={[
                      styles.option,
                      draft.storage_location === location && styles.selected,
                    ]}
                  >
                    <Text style={styles.optionText}>
                      {storageNames[location]}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Field
                label="Package use-by date (optional, YYYY-MM-DD)"
                value={draft.use_by_date ?? ""}
                onChangeText={(use_by_date) =>
                  setDraft({ ...draft, use_by_date })
                }
                maxLength={10}
                editable={!busy}
                placeholder="Leave blank if not provided"
              />
              <Body>
                Use the date printed on the package when available. A blank date
                means none was provided; storage safety depends on the product
                and its conditions.
              </Body>
              <Notice>{error}</Notice>
              {verifyBeforeCreate ? (
                <Body>
                  Refresh and check your inventory before adding this item
                  again. Your form will stay filled in.
                </Body>
              ) : null}
              <Action
                title={busy ? "Saving…" : editing ? "Save changes" : "Add item"}
                onPress={() => void submit()}
                disabled={
                  busy ||
                  loading ||
                  Boolean(loadError) ||
                  (verifyBeforeCreate && !editing)
                }
              />
              {editing ? (
                <Action
                  title="Cancel edit"
                  onPress={() => {
                    setDraft(blank());
                    setEditing(undefined);
                    setFormOpen(false);
                    setError("");
                  }}
                  disabled={busy}
                />
              ) : null}
            </Card>
          ) : null}
          <Card>
            {loading ? (
              <Body>Loading your inventory…</Body>
            ) : items.length ? (
              items.map((item) => (
                <View key={item.id} style={styles.item}>
                  <View style={styles.itemInfo}>
                    <Text style={styles.name}>{item.name}</Text>
                    <Text style={styles.detail}>
                      {storageNames[item.storage_location]}
                      {item.quantity_text ? ` · ${item.quantity_text}` : ""}
                    </Text>
                    <Text style={styles.detail}>
                      {item.use_by_date
                        ? `Package use-by: ${item.use_by_date}`
                        : "No package date recorded"}
                    </Text>
                  </View>
                  <View style={styles.actions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Edit ${item.name}`}
                      onPress={() => beginEdit(item)}
                      disabled={busy}
                      style={styles.target}
                    >
                      <Text style={styles.link}>Edit</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${item.name}`}
                      onPress={() => setConfirmDelete(item)}
                      disabled={busy}
                      style={styles.target}
                    >
                      <Text style={styles.link}>Delete</Text>
                    </Pressable>
                  </View>
                  {confirmDelete?.id === item.id ? (
                    <View style={styles.confirmation}>
                      <Text
                        accessibilityRole="alert"
                        style={styles.confirmText}
                      >
                        Delete {item.name} from your inventory?
                      </Text>
                      <View style={styles.actions}>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => setConfirmDelete(null)}
                          disabled={busy}
                          style={styles.target}
                        >
                          <Text style={styles.link}>Cancel</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => void remove(item)}
                          disabled={busy}
                          style={styles.target}
                        >
                          <Text style={styles.deleteLink}>Confirm delete</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : null}
                </View>
              ))
            ) : loadError ? null : (
              <View style={styles.empty}>
                <Text style={styles.name}>
                  No pantry items yet. Add one above.
                </Text>
                <Body>
                  Add items you already have, with a quantity or package date if
                  known.
                </Body>
              </View>
            )}
            {!loading && loadError ? <Notice>{loadError}</Notice> : null}
            {!loading ? (
              <Action
                title={
                  loadError ? "Retry loading inventory" : "Refresh inventory"
                }
                variant="secondary"
                disabled={busy}
                onPress={() => {
                  setLoading(true);
                  setAttempt((value) => value + 1);
                }}
              />
            ) : null}
          </Card>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { color: palette.ink, fontSize: 15 },
  options: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  option: {
    minHeight: 48,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 9,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  selected: { backgroundColor: "#e4eee8", borderColor: palette.forest },
  optionText: { color: palette.ink },
  item: {
    borderTopWidth: 1,
    borderTopColor: palette.border,
    paddingTop: 12,
    marginTop: 3,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 8,
  },
  itemInfo: { flex: 1, gap: 3 },
  empty: {
    backgroundColor: palette.wash,
    borderRadius: 12,
    padding: 14,
    gap: 5,
  },
  name: { color: palette.ink, fontSize: 16, fontWeight: "700" },
  detail: { color: palette.muted, fontSize: 13 },
  actions: { gap: 12, justifyContent: "center" },
  target: { minHeight: 48, minWidth: 48, justifyContent: "center" },
  confirmation: { flexBasis: "100%", paddingTop: 6, gap: 8 },
  confirmText: { color: palette.ink, fontSize: 14 },
  link: { color: palette.forest, fontWeight: "700", padding: 4 },
  deleteLink: { color: "#9c2f27", fontWeight: "700", padding: 4 },
});
