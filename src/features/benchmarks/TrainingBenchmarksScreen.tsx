import { useEffect, useMemo, useRef, useState } from "react";
import { Action, Field, Notice } from "../../components/ui/Form";
import { Body, Card, Screen } from "../../components/ui/Screen";
import { backend, backendConfig } from "../../lib/supabase";
import { useAccount } from "../account/AccountProvider";
import { useProfileTrainingSettings } from "../account/ProfileContext";
import { localDateSchema, todayInZone } from "../planner/schema";
import {
  benchmarkInputSchema,
  BenchmarkInput,
  BenchmarkKind,
  referenceForBenchmark,
  TrainingBenchmark,
} from "./model";
import { benchmarkLabel, referenceLabel } from "./presentation";
import {
  BenchmarkSaveRejectedError,
  createTrainingBenchmarkRepository,
} from "./repository";

function localToday(timeZone?: string): string {
  try {
    return todayInZone(timeZone ?? "UTC");
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function newRequestId(): string {
  const secureRandomUUID = globalThis.crypto?.randomUUID;
  if (secureRandomUUID) return secureRandomUUID.call(globalThis.crypto);
  // This UUID is only an idempotency key; Supabase still authenticates and scopes the write.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const value = Math.floor(Math.random() * 16);
    return (char === "x" ? value : (value & 3) | 8).toString(16);
  });
}

export function TrainingBenchmarksScreen({ onBack }: { onBack: () => void }) {
  const { session } = useAccount();
  const ownerId = session?.user.id;
  return (
    <BenchmarksForOwner
      key={ownerId ?? "signed-out"}
      ownerId={ownerId}
      onBack={onBack}
    />
  );
}

function BenchmarksForOwner({
  ownerId,
  onBack,
}: {
  ownerId: string | undefined;
  onBack: () => void;
}) {
  const profileSettings = useProfileTrainingSettings();
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const timeZone = profileSettings?.time_zone;
  const [kind, setKind] = useState<BenchmarkKind>("run");
  const [observedOn, setObservedOn] = useState(() => localToday(timeZone));
  const [distance, setDistance] = useState("");
  const [elapsed, setElapsed] = useState("");
  const [poolLength, setPoolLength] = useState<25 | 50>(25);
  const [ftp, setFtp] = useState("");
  const [history, setHistory] = useState<TrainingBenchmark[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [savedMessage, setSavedMessage] = useState("");
  const [hasPendingRequest, setHasPendingRequest] = useState(false);
  const pendingRequestId = useRef<string | null>(null);
  const pendingPayload = useRef<string | null>(null);
  const savingRef = useRef(false);
  const today = localToday(timeZone);

  useEffect(() => {
    if (!ownerId) return;
    let current = true;
    void createTrainingBenchmarkRepository(backend(), ownerId)
      .list()
      .then((items) => {
        if (current) setHistory(items);
      })
      .catch(() => {
        if (current)
          setLoadError(
            "Benchmark history could not be loaded. Check your connection and retry.",
          );
      })
      .finally(() => {
        if (current) setLoaded(true);
      });
    return () => {
      current = false;
    };
  }, [ownerId, loadAttempt]);

  const input = useMemo<BenchmarkInput | null>(() => {
    const parsedDate = localDateSchema.safeParse(observedOn.trim());
    if (!parsedDate.success || parsedDate.data > today) return null;
    if (kind === "bike") {
      if (!/^\d+$/.test(ftp.trim())) return null;
      const watts = Number(ftp.trim());
      const parsed = benchmarkInputSchema.safeParse({
        kind,
        observedOn: parsedDate.data,
        ftpWatts: watts,
      });
      return parsed.success ? parsed.data : null;
    }
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(distance.trim())) return null;
    const meters = Number(distance.replace(/,/g, "").trim());
    if (kind === "swim" && meters % poolLength !== 0) return null;
    const seconds = parseDuration(elapsed);
    const candidate =
      kind === "run"
        ? {
            kind,
            observedOn: parsedDate.data,
            distanceMeters: meters,
            elapsedSeconds: seconds,
          }
        : {
            kind,
            observedOn: parsedDate.data,
            distanceMeters: meters,
            elapsedSeconds: seconds,
            poolLengthMeters: poolLength,
          };
    const parsed = benchmarkInputSchema.safeParse(candidate);
    return parsed.success ? parsed.data : null;
  }, [kind, observedOn, distance, elapsed, poolLength, ftp, today]);

  const shownError =
    formError ||
    (!input && reviewing
      ? "Check the date and measurements. Use a whole distance in meters, a time like 25:00, or tested FTP watts."
      : "");
  async function save() {
    if (!ownerId || !input || savingRef.current) return;
    const serialized = JSON.stringify(input);
    if (pendingPayload.current && pendingPayload.current !== serialized) {
      setFormError(
        "A previous save is still unconfirmed. Retry those exact measurements first to avoid duplicate history entries.",
      );
      return;
    }
    savingRef.current = true;
    setBusy(true);
    setFormError("");
    setSavedMessage("");
    if (!pendingRequestId.current) {
      pendingRequestId.current = newRequestId();
      pendingPayload.current = serialized;
      setHasPendingRequest(true);
    }
    try {
      const saved = await createTrainingBenchmarkRepository(
        backend(),
        ownerId,
      ).save(input, pendingRequestId.current);
      if (!mountedRef.current) return;
      setHistory((items) =>
        [saved, ...items.filter(({ id }) => id !== saved.id)].sort((a, b) =>
          b.observedOn.localeCompare(a.observedOn),
        ),
      );
      pendingRequestId.current = null;
      pendingPayload.current = null;
      setHasPendingRequest(false);
      setReviewing(false);
      setDistance("");
      setElapsed("");
      setFtp("");
      setSavedMessage("Benchmark saved to your history.");
    } catch (error) {
      if (mountedRef.current) {
        if (error instanceof BenchmarkSaveRejectedError) {
          pendingRequestId.current = null;
          pendingPayload.current = null;
          setHasPendingRequest(false);
          setFormError(error.message);
        } else {
          setFormError(
            "Could not confirm the save. Retry when connected; this keeps the same request ID to avoid a duplicate.",
          );
        }
      }
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  }

  if (!ownerId)
    return (
      <Screen title="Performance benchmarks" demo={false}>
        <Body>
          {backendConfig.mode === "demo"
            ? "Benchmark history needs a connected, signed-in athlete account. Demo mode does not store private benchmark records."
            : "Sign in to view your private benchmark history."}
        </Body>
        <Action title="Back" variant="quiet" onPress={onBack} />
      </Screen>
    );
  if (!loaded)
    return (
      <Screen title="Performance benchmarks" demo={false}>
        <Body>Loading your private benchmark history…</Body>
      </Screen>
    );
  if (loadError)
    return (
      <Screen title="Performance benchmarks" demo={false}>
        <Notice>
          {backendConfig.mode === "demo"
            ? "Benchmark history is unavailable because this app has no Supabase connection configured. Sign in with a connected athlete account to use private benchmark storage."
            : loadError}
        </Notice>
        <Action
          title="Retry"
          onPress={() => {
            setLoaded(false);
            setLoadError("");
            setLoadAttempt((value) => value + 1);
          }}
        />
        <Action title="Back" variant="quiet" onPress={onBack} />
      </Screen>
    );

  return (
    <Screen
      title="Performance benchmarks"
      eyebrow="ATHLETE MEASUREMENTS"
      demo={false}
    >
      <Body>
        Record a measured run or swim effort, or your tested bike FTP. Each
        entry stays in your private history.
      </Body>
      <Body>
        Run and swim entries should be a continuous effort or race with the full
        distance and elapsed time.
      </Body>
      {!reviewing ? (
        <>
          <Card title="Add a benchmark">
            {(["run", "swim", "bike"] as const).map((choice) => (
              <Action
                key={choice}
                title={
                  choice === "run"
                    ? "Run"
                    : choice === "swim"
                      ? "Swim"
                      : "Bike FTP"
                }
                selected={kind === choice}
                variant={kind === choice ? "primary" : "secondary"}
                onPress={() => {
                  if (choice === kind) return;
                  setKind(choice);
                  setFormError("");
                  setDistance("");
                  setElapsed("");
                  setFtp("");
                }}
              />
            ))}
            <Field
              label="Measured on (YYYY-MM-DD)"
              value={observedOn}
              onChangeText={setObservedOn}
              placeholder="YYYY-MM-DD"
            />
            {kind === "bike" ? (
              <Field
                label="Tested FTP (watts)"
                value={ftp}
                onChangeText={setFtp}
                keyboardType="number-pad"
                placeholder="200"
              />
            ) : (
              <>
                <Field
                  label="Distance (meters)"
                  value={distance}
                  onChangeText={setDistance}
                  keyboardType="number-pad"
                  placeholder={kind === "run" ? "5000" : "400"}
                />
                <Field
                  label="Elapsed time (m:ss or h:mm:ss)"
                  value={elapsed}
                  onChangeText={setElapsed}
                  keyboardType="numbers-and-punctuation"
                  placeholder="25:00"
                />
                {kind === "swim" && (
                  <>
                    <Body>Pool length</Body>
                    {([25, 50] as const).map((meters) => (
                      <Action
                        key={meters}
                        title={`${meters} m pool`}
                        selected={poolLength === meters}
                        variant={
                          poolLength === meters ? "primary" : "secondary"
                        }
                        onPress={() => setPoolLength(meters)}
                      />
                    ))}
                  </>
                )}
              </>
            )}
            {kind === "swim" &&
              distance.trim() &&
              /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(distance.trim()) &&
              Number(distance.replace(/,/g, "")) % poolLength !== 0 && (
                <Body>
                  Distance must contain a whole number of {poolLength} m pool
                  lengths.
                </Body>
              )}
            <Notice>{formError}</Notice>
            <Action
              title="Review benchmark"
              onPress={() => {
                setFormError("");
                setReviewing(true);
              }}
            />
          </Card>
        </>
      ) : (
        <Card title="Review before saving">
          <Body>
            Recorded result ·{" "}
            {input
              ? benchmarkLabel({
                  ...input,
                  id: "preview",
                  createdAt: "",
                } as TrainingBenchmark)
              : "Measurements need attention"}
          </Body>
          <Body>Measured on · {observedOn}</Body>
          {kind === "swim" && <Body>{poolLength} m pool</Body>}
          <Body>
            Save adds this measured result to your history. It will not change
            your training plan.
          </Body>
          <Notice>{shownError}</Notice>
          <Action
            title={busy ? "Saving…" : "Save benchmark"}
            onPress={() => void save()}
            disabled={busy || !input}
          />
          <Action
            title="Edit measurements"
            variant="secondary"
            onPress={() => setReviewing(false)}
            disabled={busy || hasPendingRequest}
          />
          {hasPendingRequest && (
            <Body>
              Retry the save with these same measurements before starting
              another entry.
            </Body>
          )}
        </Card>
      )}
      <Notice>{savedMessage}</Notice>
      <Card title="Current references">
        {(["run", "swim", "bike"] as const).map((sport) => {
          const latest = history.find((entry) => entry.kind === sport) ?? null;
          const eligible =
            history.find(
              (entry) => entry.kind === sport && entry.observedOn <= today,
            ) ?? null;
          const reference = referenceForBenchmark(eligible, today);
          const name =
            sport === "run" ? "Run" : sport === "swim" ? "Swim" : "Bike";
          return (
            <Body key={sport}>
              {name} ·{" "}
              {eligible && reference.status === "unavailable"
                ? "Reference unavailable"
                : referenceLabel(reference)}
              {eligible
                ? ` · ${eligible.observedOn}`
                : latest
                  ? " · latest entry is dated in the future"
                  : ""}
            </Body>
          );
        })}
        <Body>
          References expire after 42 days. They are guide values, not training
          targets.
        </Body>
      </Card>
      <Card title="Benchmark history">
        {history.length ? (
          <>
            {history.map((item) => (
              <Body key={item.id}>
                {item.observedOn} · {benchmarkLabel(item)}
                {item.kind === "swim"
                  ? ` · ${item.poolLengthMeters} m pool`
                  : ""}
              </Body>
            ))}
            <Body>Loads up to 20 recent entries per sport.</Body>
          </>
        ) : (
          <Body>
            No benchmarks yet. Your history will appear here after you save a
            measured result.
          </Body>
        )}
      </Card>
      <Action title="Back" variant="quiet" onPress={onBack} />
    </Screen>
  );
}

function parseDuration(value: string): number {
  const parts = value.trim().split(":");
  if (
    parts.length < 2 ||
    parts.length > 3 ||
    parts.some((part) => !/^\d+$/.test(part))
  )
    return Number.NaN;
  const numbers = parts.map(Number);
  if (numbers.slice(1).some((part) => part > 59)) return Number.NaN;
  return numbers.length === 2
    ? numbers[0] * 60 + numbers[1]
    : numbers[0] * 3600 + numbers[1] * 60 + numbers[2];
}
