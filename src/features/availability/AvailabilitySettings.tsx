import { useEffect, useState } from "react";
import { AccessibilityInfo, Modal, Platform, View } from "react-native";
import { Action, Field, Notice } from "../../components/ui/Form";
import { Body, Card, Screen } from "../../components/ui/Screen";
import { useAccount } from "../account/AccountProvider";
import { friendlyError } from "../account/model";
import { localDateSchema, todayInZone } from "../planner/schema";
import {
  Availability,
  emptyAvailability,
  savedTripListLimit,
  trainingAccessOn,
  weekdays,
  WorkTrip,
  WorkTripInput,
  workTripDates,
} from "./model";
import {
  deleteWorkTrip,
  findSavedWorkTrip,
  loadAvailability,
  saveAvailability,
  saveWorkTrip,
} from "./repository";

function accessLabel(value: boolean | null) {
  return value === null ? "Unknown" : value ? "Available" : "Unavailable";
}

function AccessChoice({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: boolean | null;
  onChange: (value: boolean | null) => void;
  disabled: boolean;
}) {
  return (
    <>
      <Body>{label}</Body>
      {([null, true, false] as const).map((choice) => (
        <Action
          key={String(choice)}
          title={`${label}: ${accessLabel(choice)}`}
          selected={choice === value}
          onPress={() => onChange(choice)}
          disabled={disabled}
        />
      ))}
    </>
  );
}

export function AvailabilitySettings({
  tripMessage,
  clearTripMessage,
}: {
  tripMessage: { text: string; messageAt: number } | null;
  clearTripMessage: () => void;
}) {
  const { session } = useAccount();
  const [settings, setSettings] = useState<Availability>(emptyAvailability);
  const [savedDefaults, setSavedDefaults] =
    useState<Availability>(emptyAvailability);
  const [settingsRevision, setSettingsRevision] = useState<string | null>(null);
  const [settingsConflict, setSettingsConflict] = useState(false);
  const [hasMoreTrips, setHasMoreTrips] = useState(false);
  const [trips, setTrips] = useState<WorkTrip[]>([]);
  const [editedDraft, setDraft] = useState<WorkTripInput | null>(null);
  const [timeZone, setTimeZone] = useState<string>();
  const [previewDate, setPreviewDate] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [spacingText, setSpacingText] = useState("");
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [tripError, setTripError] = useState("");

  useEffect(() => {
    let current = true;
    void loadAvailability()
      .then((result) => {
        if (!current) return;
        setSettings(result.settings);
        setSavedDefaults(result.settings);
        setSettingsRevision(result.settingsRevision);
        setSettingsConflict(false);
        setError("");
        setSpacingText(
          result.settings.hard_workout_spacing_days?.toString() ?? "",
        );
        setTrips(result.trips);
        setHasMoreTrips(result.hasMoreTrips);
        setTimeZone(result.timeZone);
      })
      .catch(() => {
        if (current)
          setError(
            "Could not load training availability. Check your connection and retry.",
          );
      });
    return () => {
      current = false;
    };
  }, [attempt]);

  const prefill =
    tripMessage && timeZone
      ? workTripDates(
          tripMessage.text,
          todayInZone(timeZone, new Date(tripMessage.messageAt)),
        )
      : null;
  const draft =
    editedDraft ??
    (prefill
      ? {
          ...prefill,
          pool_access: savedDefaults.work_trip_pool_access,
          bike_access: savedDefaults.work_trip_bike_access,
        }
      : null);

  function closeTrip() {
    setTripError("");
    setDraft(null);
    clearTripMessage();
  }

  function openTrip() {
    setTripError("");
    setDraft({
      starts_on: "",
      ends_on: "",
      pool_access: savedDefaults.work_trip_pool_access,
      bike_access: savedDefaults.work_trip_bike_access,
    });
  }

  async function saveSettings() {
    if (!session || settingsConflict) return;
    const spacingValue = spacingText.trim() === "" ? null : Number(spacingText);
    if (
      spacingValue !== null &&
      (!Number.isInteger(spacingValue) || spacingValue < 0 || spacingValue > 6)
    ) {
      setError(
        "Enter a whole number from 0 to 6, or leave it blank if unknown.",
      );
      return;
    }
    const nextSettings = {
      ...settings,
      hard_workout_spacing_days: spacingValue,
    };
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const revision = await saveAvailability(
        session.user.id,
        nextSettings,
        settingsRevision,
      );
      if (revision === null) {
        setSettingsConflict(true);
        setError(
          "Your saved availability changed in another session. Reload to review the latest settings before re-entering your edits.",
        );
        return;
      }
      setSettingsRevision(revision);
      setSettings(nextSettings);
      setSavedDefaults(nextSettings);
      setSaved(true);
    } catch (cause) {
      setError(friendlyError(cause));
    } finally {
      setBusy(false);
    }
  }

  async function confirmTrip() {
    if (!session || !draft) return;
    setBusy(true);
    setTripError("");
    try {
      const trip = await saveWorkTrip(session.user.id, draft);
      showSavedTrip(trip);
    } catch (cause) {
      setTripError(
        cause instanceof Error && cause.name !== "ZodError"
          ? cause.message
          : friendlyError(cause),
      );
    } finally {
      setBusy(false);
    }
  }

  function showSavedTrip(trip: WorkTrip) {
    setTrips((items) =>
      [trip, ...items.filter(({ id }) => id !== trip.id)].sort((a, b) =>
        b.starts_on.localeCompare(a.starts_on),
      ),
    );
    closeTrip();
    setExpanded(true);
  }

  async function checkSavedTrip() {
    if (!draft) return;
    setBusy(true);
    try {
      const savedTrip = await findSavedWorkTrip(draft);
      if (!savedTrip) {
        setTripError(
          "No saved trip matches those dates. You can try saving again.",
        );
        return;
      }
      if (
        savedTrip.pool_access !== draft.pool_access ||
        savedTrip.bike_access !== draft.bike_access
      ) {
        setTripError(
          "A trip with those dates has different access. Cancel to keep the existing trip.",
        );
        return;
      }
      showSavedTrip(savedTrip);
    } catch (cause) {
      setTripError(friendlyError(cause));
    } finally {
      setBusy(false);
    }
  }

  async function removeTrip(id: string) {
    setBusy(true);
    setError("");
    try {
      await deleteWorkTrip(id);
      setTrips((items) => items.filter((trip) => trip.id !== id));
      setRemoveId(null);
    } catch (cause) {
      setError(friendlyError(cause));
    } finally {
      setBusy(false);
    }
  }

  async function refreshTrips() {
    setBusy(true);
    setError("");
    try {
      const result = await loadAvailability();
      setTrips(result.trips);
      setHasMoreTrips(result.hasMoreTrips);
    } catch {
      setError(
        "Could not refresh your work trips. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  const preview =
    !hasMoreTrips && timeZone && localDateSchema.safeParse(previewDate).success
      ? trainingAccessOn(previewDate, savedDefaults, trips)
      : null;
  const previewText = preview
    ? `${preview.source === "trip" ? "Confirmed work trips" : "Usual availability"} · Pool: ${preview.pool} · Bike: ${preview.bike}.${
        preview.pool === "conflicting" || preview.bike === "conflicting"
          ? " Review your overlapping trips."
          : ""
      }`
    : "";
  useEffect(() => {
    if (Platform.OS === "ios" && expanded && previewText)
      AccessibilityInfo.announceForAccessibility(previewText);
  }, [expanded, previewText]);

  if (!session) return null;
  return (
    <Card title="Training availability">
      <Body>
        Keep your usual pool days and work travel access in one place.
      </Body>
      {timeZone ? (
        <>
          <Action
            title={expanded ? "Hide availability" : "Manage availability"}
            onPress={() => setExpanded(!expanded)}
            disabled={busy}
          />
          {expanded && (
            <>
              {hasMoreTrips ? (
                <>
                  <Body>
                    Date checks require the full trip history. This list shows
                    up to {savedTripListLimit} recent trips.
                  </Body>
                  <Action
                    title="Refresh trips"
                    disabled={busy}
                    onPress={() => void refreshTrips()}
                  />
                </>
              ) : (
                <>
                  <Field
                    label="Check saved access on a date (YYYY-MM-DD)"
                    value={previewDate}
                    onChangeText={setPreviewDate}
                    placeholder={todayInZone(timeZone)}
                  />
                  <View accessibilityLiveRegion="polite">
                    {previewText && <Body>{previewText}</Body>}
                    {previewDate !== "" && !preview && (
                      <Body>Enter a valid date.</Body>
                    )}
                  </View>
                </>
              )}
              <Body>
                Usual pool days. Leave them unspecified if your access changes
                from week to week.
              </Body>
              <Action
                title="Pool days unspecified"
                selected={settings.pool_weekdays === null}
                onPress={() => {
                  setSettings({ ...settings, pool_weekdays: null });
                  setSaved(false);
                }}
                disabled={busy}
              />
              <Action
                title="No regular pool days"
                selected={settings.pool_weekdays?.length === 0}
                onPress={() => {
                  setSettings({ ...settings, pool_weekdays: [] });
                  setSaved(false);
                }}
                disabled={busy}
              />
              {weekdays.map((day, index) => {
                const value = index + 1;
                const days = settings.pool_weekdays ?? [];
                const selected = days.includes(value);
                return (
                  <Action
                    key={day}
                    title={day}
                    selected={selected}
                    onPress={() => {
                      setSettings({
                        ...settings,
                        pool_weekdays: selected
                          ? days.filter((item) => item !== value)
                          : [...days, value].sort((a, b) => a - b),
                      });
                      setSaved(false);
                    }}
                    disabled={busy}
                  />
                );
              })}
              <Body>
                Minimum full days between hard workouts. Leave blank if unknown;
                0 means no full day is required.
              </Body>
              <Field
                label="Full days between hard workouts (0–6, blank unknown)"
                value={spacingText}
                onChangeText={(value) => {
                  setSpacingText(value);
                  setSaved(false);
                }}
                keyboardType="number-pad"
                maxLength={2}
                editable={!busy}
              />
              <Body>
                Protected rest weekdays. Select only days you have confirmed
                should stay free of workouts.
              </Body>
              <Action
                title="Protected rest days unknown"
                selected={settings.protected_rest_weekdays === null}
                onPress={() => {
                  setSettings({ ...settings, protected_rest_weekdays: null });
                  setSaved(false);
                }}
                disabled={busy}
              />
              <Action
                title="No protected rest days"
                selected={settings.protected_rest_weekdays?.length === 0}
                onPress={() => {
                  setSettings({ ...settings, protected_rest_weekdays: [] });
                  setSaved(false);
                }}
                disabled={busy}
              />
              {weekdays.map((day, index) => {
                const value = index + 1;
                const days = settings.protected_rest_weekdays ?? [];
                const selected = days.includes(value);
                return (
                  <Action
                    key={`rest-${day}`}
                    title={`Protected rest: ${day}`}
                    selected={selected}
                    onPress={() => {
                      setSettings({
                        ...settings,
                        protected_rest_weekdays: selected
                          ? days.filter((item) => item !== value)
                          : [...days, value].sort((a, b) => a - b),
                      });
                      setSaved(false);
                    }}
                    disabled={busy}
                  />
                );
              })}
              <AccessChoice
                label="Work trip pool"
                value={settings.work_trip_pool_access}
                onChange={(value) => {
                  setSettings({ ...settings, work_trip_pool_access: value });
                  setSaved(false);
                }}
                disabled={busy}
              />
              <AccessChoice
                label="Work trip bike"
                value={settings.work_trip_bike_access}
                onChange={(value) => {
                  setSettings({ ...settings, work_trip_bike_access: value });
                  setSaved(false);
                }}
                disabled={busy}
              />
              <Body>
                Share pool days, work trip dates, and access with OpenAI in
                weekly coaching conversations.
              </Body>
              <Body>
                Currently saved: sharing{" "}
                {savedDefaults.share_with_coach ? "on" : "off"}. Use Save to
                apply changes.
              </Body>
              <Action
                title={
                  settings.share_with_coach
                    ? "Share availability after saving"
                    : "Keep availability private after saving"
                }
                selected={settings.share_with_coach}
                onPress={() => {
                  setSettings({
                    ...settings,
                    share_with_coach: !settings.share_with_coach,
                  });
                  setSaved(false);
                }}
                disabled={busy}
              />
              <Action
                title="Save availability defaults"
                onPress={() => void saveSettings()}
                disabled={busy || settingsConflict}
              />
              {settingsConflict && (
                <Action
                  title="Reload availability defaults"
                  onPress={() => setAttempt((value) => value + 1)}
                />
              )}
              {saved && <Body>Availability defaults saved.</Body>}
              <Action
                title="Add work trip"
                onPress={() => openTrip()}
                disabled={busy}
              />
              {trips.map((trip) => (
                <Card
                  title={`${trip.starts_on} to ${trip.ends_on}`}
                  key={trip.id}
                >
                  <Body>
                    Pool: {accessLabel(trip.pool_access)} · Bike:{" "}
                    {accessLabel(trip.bike_access)}
                  </Body>
                  <Action
                    title={
                      removeId === trip.id
                        ? "Confirm trip removal"
                        : "Remove work trip"
                    }
                    onPress={() => {
                      if (removeId === trip.id) void removeTrip(trip.id);
                      else setRemoveId(trip.id);
                    }}
                    disabled={busy}
                  />
                  {removeId === trip.id && (
                    <Action
                      title="Keep work trip"
                      onPress={() => setRemoveId(null)}
                      disabled={busy}
                    />
                  )}
                </Card>
              ))}
            </>
          )}
        </>
      ) : error ? (
        <Action
          title="Retry availability"
          onPress={() => {
            setError("");
            setAttempt((value) => value + 1);
          }}
        />
      ) : (
        <Body>Loading availability…</Body>
      )}
      <Notice>{error}</Notice>
      {draft && (
        <Modal
          animationType="none"
          onRequestClose={() => {
            if (!busy) closeTrip();
          }}
        >
          <Screen title="Confirm work trip" demo={false} standalone>
            <Body>
              Check the dates in {timeZone} and access for this trip. Saving a
              trip records your availability.
            </Body>
            <Field
              label="First day (YYYY-MM-DD)"
              value={draft.starts_on}
              onChangeText={(starts_on) => setDraft({ ...draft, starts_on })}
              maxLength={10}
              editable={!busy}
            />
            <Field
              label="Last day (YYYY-MM-DD)"
              value={draft.ends_on}
              onChangeText={(ends_on) => setDraft({ ...draft, ends_on })}
              maxLength={10}
              editable={!busy}
            />
            <AccessChoice
              label="Trip pool"
              value={draft.pool_access}
              onChange={(pool_access) => setDraft({ ...draft, pool_access })}
              disabled={busy}
            />
            <AccessChoice
              label="Trip bike"
              value={draft.bike_access}
              onChange={(bike_access) => setDraft({ ...draft, bike_access })}
              disabled={busy}
            />
            <Action
              title="Save work trip"
              onPress={() => void confirmTrip()}
              disabled={busy}
            />
            <Action
              title="Cancel work trip"
              onPress={closeTrip}
              disabled={busy}
            />
            <Notice>{tripError}</Notice>
            {tripError && (
              <Action
                title="Check for saved trip"
                onPress={() => void checkSavedTrip()}
                disabled={busy}
              />
            )}
          </Screen>
        </Modal>
      )}
    </Card>
  );
}
