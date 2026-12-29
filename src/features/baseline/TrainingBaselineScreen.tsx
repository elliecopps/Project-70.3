import { useEffect, useMemo, useState } from "react";
import { Action, Notice } from "../../components/ui/Form";
import { Body, Card, Screen } from "../../components/ui/Screen";
import { useOptionalPlanner } from "../planner/PlannerProvider";
import { useAccount } from "../account/AccountProvider";
import {
  clearBaselineDraft,
  loadBaselineDraft,
  LocalBaselineDraft,
  saveBaselineDraft,
} from "./draft";
import { PlanImportForm } from "../planner/PlannerForms";
import { Baseline, baselineInputSchema, sports } from "./model";
import { loadBaseline, loadBaselinePlans, saveBaseline } from "./repository";
import { eventOptions, sportNames } from "./labels";
import { BaselineReview } from "./BaselineReview";
import { RecentTrainingFields } from "./RecentTrainingFields";

type Draft = LocalBaselineDraft["input"];

const emptyDraft: Draft = {
  source: "guided",
  planId: null,
  discipline: "running",
  event: null,
  experience: null,
  recentTraining: {},
  authoringSports: [],
};

export function TrainingBaselineScreen({ onBack }: { onBack: () => void }) {
  const planner = useOptionalPlanner();
  const { session } = useAccount();
  const sessions = planner?.sessions ?? [];
  const plannerLoading = planner?.loading ?? true;
  const plannerError = planner?.error ?? "";
  const reload = planner?.reload ?? (async () => {});
  const [baseline, setBaseline] = useState<Baseline | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [draftRevision, setDraftRevision] = useState<number | null>(null);
  const [restorableDraft, setRestorableDraft] =
    useState<LocalBaselineDraft | null>(null);
  const [draftNotice, setDraftNotice] = useState("");
  const [plans, setPlans] = useState<
    Awaited<ReturnType<typeof loadBaselinePlans>>
  >([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [loadIssue, setLoadIssue] = useState("");
  const [busy, setBusy] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [planRefreshIssue, setPlanRefreshIssue] = useState("");

  const ownerId = session?.user.id;
  const [loadAttempt, setLoadAttempt] = useState(0);
  useEffect(() => {
    if (!ownerId) return;
    let current = true;
    const deviceDraft = loadBaselineDraft(ownerId).then(
      (value) => ({ value, error: false }),
      () => ({ value: null, error: true }),
    );
    void Promise.all([loadBaseline(), loadBaselinePlans(), deviceDraft])
      .then(([saved, choices, local]) => {
        if (!current) return;
        setBaseline(saved);
        setDraft(saved ? toInput(saved) : emptyDraft);
        setDraftRevision(saved?.revision ?? null);
        setPlans(choices);
        setRestorableDraft(local.value);
        if (local.error) {
          setDraftNotice(
            "The device draft could not be loaded. Your saved baseline is available.",
          );
        }
      })
      .catch(() => {
        if (current) {
          setLoadIssue(
            "Your training baseline could not be loaded. Check your connection and retry.",
          );
        }
      })
      .finally(() => {
        if (current) setLoaded(true);
      });
    return () => {
      current = false;
    };
  }, [ownerId, loadAttempt]);

  function reloadBaseline() {
    setLoaded(false);
    setError("");
    setLoadIssue("");
    setDraftNotice("");
    setPlanRefreshIssue("");
    setShowImport(false);
    setReviewing(false);
    setLoadAttempt((previous) => previous + 1);
  }

  const selectedPlan = useMemo(
    () => plans.find((plan) => plan.id === draft.planId),
    [plans, draft.planId],
  );
  const setField = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setReviewing(false);
  };

  function setNumber(
    sport: (typeof sports)[number],
    key: "sessions" | "minutes" | "distanceMeters" | "longestMinutes",
    value: string,
  ) {
    const next = { ...draft.recentTraining };
    const training = { ...next[sport] };
    if (value.trim() === "") delete training[key];
    else {
      const parsed = Number(value);
      if (!Number.isFinite(parsed) || parsed < 0) return;
      training[key] = parsed;
    }
    if (Object.keys(training).length) next[sport] = training;
    else delete next[sport];
    setField("recentTraining", next);
  }

  async function save() {
    if (
      busy ||
      draftRevision !== (baseline?.revision ?? null) ||
      (draft.source === "existing_plan" && !selectedPlan)
    )
      return;
    setBusy(true);
    setError("");
    try {
      const input = baselineInputSchema.parse(draft);
      const result = await saveBaseline(input, draftRevision);
      setBaseline(result);
      setDraft(toInput(result));
      setDraftRevision(result.revision);
      setReviewing(false);
      setRestorableDraft(null);
      try {
        if (session?.user.id) await clearBaselineDraft(session.user.id);
        setDraftNotice("");
      } catch {
        setDraftNotice(
          "Baseline saved. The separate device draft could not be cleared; remove it from this device later.",
        );
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The baseline was not saved. Your draft is still here. Check your connection and retry.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (!planner)
    return (
      <Screen title="Training baseline unavailable" demo={false}>
        <Body>
          Your authenticated training context is not ready yet. Open this screen
          from your signed-in account.
        </Body>
        <Action title="Back to training" onPress={onBack} />
      </Screen>
    );
  if (!loaded)
    return (
      <Screen title="Training baseline" demo={false}>
        <Body>Loading your baseline…</Body>
      </Screen>
    );
  if (loadIssue)
    return (
      <Screen title="Training baseline" demo={false}>
        <Notice>{loadIssue}</Notice>
        <Action title="Retry loading" onPress={reloadBaseline} />
        <Action title="Back to training" variant="quiet" onPress={onBack} />
      </Screen>
    );

  if (reviewing)
    return (
      <BaselineReview
        draft={draft}
        sourceLabel={
          selectedPlan
            ? `${selectedPlan.name} · version ${selectedPlan.version}`
            : "Select an active plan"
        }
        needsRefresh={draftRevision !== (baseline?.revision ?? null)}
        canSave={draft.source === "guided" || selectedPlan !== undefined}
        busy={busy}
        error={error}
        onEdit={() => {
          setReviewing(false);
          setError("");
        }}
        onSave={() => void save()}
        onReload={reloadBaseline}
      />
    );

  return (
    <Screen
      title="Training baseline"
      eyebrow="YOUR STARTING POINT"
      demo={false}
    >
      <Action title="Back to training" variant="quiet" onPress={onBack} />
      {baseline && (
        <Card title="Last saved baseline">
          <Body>
            Saved revision {baseline.revision}. Your active plan and training
            phase are unchanged.
          </Body>
          <Action
            title="Restore last saved baseline"
            variant="secondary"
            onPress={() => {
              setDraft(toInput(baseline));
              setDraftRevision(baseline.revision);
              setReviewing(false);
              setError("");
            }}
          />
        </Card>
      )}
      {restorableDraft && (
        <Card title="Draft saved on this device">
          <Body>
            {restorableDraft.revision === (baseline?.revision ?? null)
              ? "A draft is available for this saved baseline revision."
              : "This draft was made from an older baseline revision. Restore it only if you still want to review those details."}
          </Body>
          <Action
            title="Restore saved draft"
            variant="secondary"
            onPress={() => {
              setDraft(restorableDraft.input);
              setDraftRevision(restorableDraft.revision);
              setReviewing(false);
              setRestorableDraft(null);
              setError("");
            }}
          />
          <Action
            title="Discard saved draft"
            variant="quiet"
            onPress={async () => {
              try {
                if (session?.user.id) await clearBaselineDraft(session.user.id);
                setRestorableDraft(null);
                setDraftNotice("");
              } catch {
                setDraftNotice(
                  "This device draft could not be removed. Retry when device storage is available.",
                );
              }
            }}
          />
        </Card>
      )}
      <Card title="Choose how to describe your baseline">
        <Body>
          Unknown answers are fine. This records context only; saving does not
          calculate training load or change your plan.
        </Body>
        <Action
          title="Start with recent training"
          selected={draft.source === "guided"}
          onPress={() => {
            setField("source", "guided");
            setField("planId", null);
          }}
        />
        <Action
          title="Use an existing active plan"
          variant="secondary"
          selected={draft.source === "existing_plan"}
          onPress={() => {
            setField("source", "existing_plan");
          }}
        />
      </Card>

      {draft.source === "existing_plan" ? (
        <>
          <Card title="Choose an active plan">
            {plans.length ? (
              plans.map((plan) => (
                <Action
                  key={plan.id}
                  title={`${plan.name} · version ${plan.version}`}
                  variant="secondary"
                  selected={draft.planId === plan.id}
                  onPress={() => setField("planId", plan.id)}
                />
              ))
            ) : (
              <Body>
                No active plan is available yet. Import and review one below, or
                use the guided path.
              </Body>
            )}
            {draft.planId && !selectedPlan && (
              <Notice>
                The previously selected plan is not available as an active plan.
                Refresh the list or choose another plan; nothing will be
                substituted.
              </Notice>
            )}
            {!!planRefreshIssue && (
              <>
                <Notice>{planRefreshIssue}</Notice>
                <Action
                  title="Retry plan list"
                  variant="secondary"
                  onPress={async () => {
                    try {
                      await reload();
                      setPlans(await loadBaselinePlans());
                      setPlanRefreshIssue("");
                    } catch {
                      setPlanRefreshIssue(
                        "Active plans are still unavailable. The imported plan ID remains selected.",
                      );
                    }
                  }}
                />
              </>
            )}
            {selectedPlan && (
              <Body>
                Selected: {selectedPlan.name}, version {selectedPlan.version}.
                This reference will not edit or replace the plan.
              </Body>
            )}
            <Action
              title={
                showImport ? "Close plan import" : "Import and review a plan"
              }
              variant="secondary"
              onPress={() => setShowImport((open) => !open)}
            />
          </Card>
          {showImport && planner ? (
            <PlanImportForm
              sessions={sessions}
              calendarReady={!plannerLoading && !plannerError}
              onImported={async (planId) => {
                setDraft((current) => ({
                  ...current,
                  source: "existing_plan",
                  planId,
                }));
                setReviewing(false);
                setShowImport(false);
                setPlanRefreshIssue("");
                try {
                  await reload();
                  setPlans(await loadBaselinePlans());
                } catch {
                  setPlanRefreshIssue(
                    "Import saved and its exact plan ID is selected, but active plans could not be refreshed. Retry before saving.",
                  );
                }
              }}
            />
          ) : (
            showImport && (
              <Notice>
                Plan import is available after your training calendar is ready.
              </Notice>
            )
          )}
          {!!plannerError && (
            <>
              <Notice>{plannerError}</Notice>
              <Action
                title="Retry calendar load"
                onPress={() => void reload()}
              />
            </>
          )}
        </>
      ) : null}

      <Card title="Experience">
        <Body>Pick one if it feels clear; you can leave it unknown.</Body>
        <Action
          title="New to this training"
          selected={draft.experience === "new"}
          onPress={() => setField("experience", "new")}
        />
        <Action
          title="Returning after time away"
          variant="secondary"
          selected={draft.experience === "returning"}
          onPress={() => setField("experience", "returning")}
        />
        <Action
          title="Experienced"
          variant="secondary"
          selected={draft.experience === "experienced"}
          onPress={() => setField("experience", "experienced")}
        />
        <Action
          title="Leave unknown"
          variant="quiet"
          onPress={() => setField("experience", null)}
        />
      </Card>
      <RecentTrainingFields
        training={draft.recentTraining}
        onChange={setNumber}
      />
      <Card title="Training focus">
        <Body>Choose the area that best describes your current goal.</Body>
        <Action
          title="Running"
          selected={draft.discipline === "running"}
          onPress={() => {
            setField("discipline", "running");
            if (draft.event?.startsWith("tri_")) setField("event", null);
          }}
        />
        <Action
          title="Triathlon"
          variant="secondary"
          selected={draft.discipline === "triathlon"}
          onPress={() => {
            setField("discipline", "triathlon");
            if (draft.event?.startsWith("run_")) setField("event", null);
          }}
        />
        <Body>Event (optional)</Body>
        {eventOptions
          .filter(([value]) =>
            value.startsWith(draft.discipline === "running" ? "run_" : "tri_"),
          )
          .map(([value, label]) => (
            <Action
              key={value}
              title={label}
              variant="secondary"
              selected={draft.event === value}
              onPress={() => setField("event", value)}
            />
          ))}
        <Action
          title="Clear event"
          variant="quiet"
          onPress={() => setField("event", null)}
        />
      </Card>
      <Card title="Sports you want Coach to author">
        <Body>
          Optional, and off by default. Turning one on means you want Coach to
          suggest new workouts and targets for that sport in future plan drafts.
          You must still review and explicitly approve every proposed plan or
          calendar change.
        </Body>
        {sports.map((sport) => {
          const selected = draft.authoringSports.includes(sport);
          return (
            <Action
              key={sport}
              title={`${selected ? "✓ Include" : "Include"} ${sportNames[sport]}`}
              variant="secondary"
              selected={selected}
              onPress={() =>
                setField(
                  "authoringSports",
                  selected
                    ? draft.authoringSports.filter((item) => item !== sport)
                    : [...draft.authoringSports, sport],
                )
              }
            />
          );
        })}
      </Card>
      <Card title="Draft on this device">
        <Body>
          Save an unfinished draft privately on this device. It is not sent to
          your account until you review and save the baseline.
        </Body>
        <Action
          title="Save for later on this device"
          variant="secondary"
          onPress={async () => {
            try {
              if (!session?.user.id) throw new Error("Account unavailable");
              await saveBaselineDraft(session.user.id, {
                revision: draftRevision,
                input: draft,
              });
              setDraftNotice("Draft saved on this device.");
            } catch {
              setDraftNotice(
                "Could not save this device draft. Your current edits remain on screen; retry when device storage is available.",
              );
            }
          }}
        />
        <Notice>{draftNotice}</Notice>
      </Card>
      <Action
        title="Review baseline"
        onPress={() => {
          const parsed = baselineInputSchema.safeParse(draft);
          if (!parsed.success) {
            setError(
              "Check your recent training entries. Use whole non-negative numbers within the field limits.",
            );
            return;
          }
          setError("");
          setReviewing(true);
        }}
        disabled={
          draft.source === "existing_plan" &&
          (!draft.planId || !selectedPlan || !!planRefreshIssue)
        }
      />
      <Notice>{error}</Notice>
      {!!error && (
        <Action
          title="Reload saved baseline and replace current edits"
          variant="secondary"
          onPress={reloadBaseline}
        />
      )}
    </Screen>
  );
}

function toInput(value: Baseline): Draft {
  return {
    source: value.source,
    planId: value.planId,
    discipline: value.discipline,
    event: value.event,
    experience: value.experience,
    recentTraining: value.recentTraining,
    authoringSports: [...value.authoringSports],
  };
}
