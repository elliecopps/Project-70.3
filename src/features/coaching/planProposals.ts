import { z } from "zod";
import { backend } from "../../lib/supabase";
import { timeZoneSchema } from "../account/model";
import {
  localDateSchema,
  mondayOf,
  shiftDate,
  todayInZone,
} from "../planner/schema";

const databaseTimeSchema = z
  .string()
  .regex(/^\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?$/);
const expectedStateSchema = z.object({
  title: z.string(),
  sport: z.string(),
  status: z.literal("planned"),
  time_zone: timeZoneSchema,
  scheduled_date: localDateSchema,
  scheduled_time: databaseTimeSchema.nullable(),
});
const candidateSchema = expectedStateSchema.extend({
  id: z.uuid(),
  updated_at: z.iso.datetime({ offset: true }),
  training_plan_id: z.uuid(),
});
const planSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  version: z.number().int().positive(),
});

const proposalSchema = z.object({
  id: z.uuid(),
  week_start: localDateSchema,
  base_plan_version: z.number().int().positive(),
  reason: z.string(),
  explanation: z.string(),
  status: z.enum(["pending", "approved", "rejected"]),
  rejection_reason: z.string().nullable(),
  changes: z.array(
    z.object({
      session_id: z.uuid(),
      expected_updated_at: z.iso.datetime({ offset: true }),
      source_snapshot: expectedStateSchema,
      patch: z
        .object({
          scheduled_date: localDateSchema.optional(),
          scheduled_time: databaseTimeSchema.nullable().optional(),
          status: z.literal("skipped").optional(),
        })
        .strict(),
    }),
  ),
});

export type PlanProposal = z.infer<typeof proposalSchema>;
export type ReviewCandidate = z.infer<typeof candidateSchema> & {
  plan: z.infer<typeof planSchema>;
};
const rejectedRecoverySchema = proposalSchema.pick({
  week_start: true,
  rejection_reason: true,
  changes: true,
});

export async function loadWeeklyReviewContext() {
  const { data: profile, error: profileError } = await backend()
    .from("athlete_profiles")
    .select("time_zone")
    .single();
  if (profileError) throw new Error("Could not load your training timezone.");
  const timeZone = timeZoneSchema.parse(profile.time_zone);
  const today = todayInZone(timeZone);
  const [plansResult, sessionsResult] = await Promise.all([
    backend()
      .from("training_plans")
      .select("id,name,version")
      .eq("status", "active"),
    backend()
      .from("planned_sessions")
      .select(
        "id,training_plan_id,title,sport,status,time_zone,scheduled_date,scheduled_time,updated_at",
      )
      .not("training_plan_id", "is", null)
      .eq("status", "planned")
      .gte("scheduled_date", shiftDate(today, -1))
      .lte("scheduled_date", shiftDate(today, 9))
      .order("scheduled_date")
      .order("id")
      .limit(50),
  ]);
  if (plansResult.error || sessionsResult.error)
    throw new Error("Could not load upcoming training.");
  const plans = z.array(planSchema).parse(plansResult.data);
  const candidates = z
    .array(candidateSchema)
    .parse(sessionsResult.data)
    .flatMap((session) => {
      const plan = plans.find(({ id }) => id === session.training_plan_id);
      const localToday = todayInZone(session.time_zone);
      return plan &&
        session.scheduled_date > localToday &&
        session.scheduled_date <= shiftDate(localToday, 7)
        ? [{ ...session, plan }]
        : [];
    });
  return { timeZone, today, candidates };
}

export async function loadRecoveryReviewContext() {
  const context = await loadWeeklyReviewContext();
  const declinedOptions = await loadDeclinedRecoveryOptions(context.candidates);
  return { ...context, declinedOptions };
}

async function loadDeclinedRecoveryOptions(candidates: ReviewCandidate[]) {
  if (candidates.length === 0) return [];
  const planIds = [...new Set(candidates.map(({ plan }) => plan.id))];
  const weekStarts = [
    ...new Set(
      candidates.map(({ scheduled_date }) => mondayOf(scheduled_date)),
    ),
  ];
  const batchSize = 100;
  const remaining = new Set(
    candidates.map(
      ({ id, scheduled_date }) => `${id}:${mondayOf(scheduled_date)}`,
    ),
  );
  const declined: {
    sessionId: string;
    weekStart: string;
    reason: string | null;
  }[] = [];
  let offset = 0;
  while (remaining.size > 0) {
    const { data, error } = await backend()
      .from("plan_proposals")
      .select("week_start,rejection_reason,changes")
      .eq("status", "rejected")
      .in("training_plan_id", planIds)
      .in("week_start", weekStarts)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + batchSize - 1);
    if (error) throw new Error("Could not load past recovery decisions.");
    const rows = z.array(rejectedRecoverySchema).parse(data);
    for (const row of rows) {
      for (const { session_id, patch } of row.changes) {
        if (
          patch.status === "skipped" &&
          remaining.delete(`${session_id}:${row.week_start}`)
        ) {
          declined.push({
            sessionId: session_id,
            weekStart: row.week_start,
            reason: row.rejection_reason,
          });
        }
      }
    }
    if (rows.length < batchSize) break;
    offset += batchSize;
  }
  return declined;
}

/** Persist a batch of athlete-selected moves as one reviewable proposal. */
export async function draftManualWeekProposal(
  candidates: ReviewCandidate[],
  moves: {
    sessionId: string;
    scheduledDate: string;
  }[],
  requestId: string,
) {
  if (candidates.length === 0 || moves.length === 0)
    throw new Error("Add at least one move.");
  if (moves.length > 14 || candidates.length !== moves.length)
    throw new Error("A proposal can include up to 14 matching moves.");
  const plan = candidates[0].plan;
  const weekStart = mondayOf(candidates[0].scheduled_date);
  const byId = new Map(
    candidates.map((candidate) => [candidate.id, candidate]),
  );
  if (
    candidates.some(
      (item) =>
        item.plan.id !== plan.id || mondayOf(item.scheduled_date) !== weekStart,
    )
  ) {
    throw new Error("Moves must belong to one plan and week.");
  }
  const seen = new Set<string>();
  const changes = moves.map((move) => {
    const candidate = byId.get(move.sessionId);
    if (!candidate || seen.has(move.sessionId))
      throw new Error("Each workout can be moved once.");
    seen.add(move.sessionId);
    const date = localDateSchema.parse(move.scheduledDate);
    if (
      date <= todayInZone(candidate.time_zone) ||
      date < weekStart ||
      date >= shiftDate(weekStart, 7) ||
      date === candidate.scheduled_date
    ) {
      throw new Error("Choose a different future date in this workout's week.");
    }
    return {
      session_id: candidate.id,
      expected_updated_at: candidate.updated_at,
      scheduled_date: date,
    };
  });
  const { error } = await backend().rpc("draft_manual_week_proposal", {
    p_request_id: requestId,
    p_plan_id: plan.id,
    p_base_version: plan.version,
    p_changes: changes,
  });
  if (error) throw error;
}

export async function draftRecoveryProposal(
  userId: string,
  candidate: ReviewCandidate,
  reason: string,
  context: string,
) {
  const { error } = await backend()
    .from("plan_proposals")
    .insert({
      user_id: z.uuid().parse(userId),
      training_plan_id: candidate.plan.id,
      week_start: mondayOf(candidate.scheduled_date),
      base_plan_version: candidate.plan.version,
      reason: z.string().trim().min(1).max(1000).parse(reason),
      explanation: `Proposed recovery option: skip one scheduled workout. You selected this session as a lower priority. Your recovery context: ${z.string().trim().min(1).max(1000).parse(context)}`,
      changes: [
        {
          session_id: candidate.id,
          patch: { status: "skipped" },
        },
      ],
    });
  if (error)
    throw new Error(
      "Could not confirm the draft. Refresh proposals before retrying.",
    );
}

export async function loadPlanProposals() {
  const fields =
    "id,week_start,base_plan_version,reason,explanation,status,rejection_reason,changes";
  const [pending, history] = await Promise.all([
    backend()
      .from("plan_proposals")
      .select(fields)
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
    backend()
      .from("plan_proposals")
      .select(fields)
      .neq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  if (pending.error || history.error)
    throw new Error("Could not load plan proposals.");
  const rows = z
    .array(proposalSchema)
    .parse([...pending.data, ...history.data]);
  return [...new Map(rows.map((row) => [row.id, row])).values()];
}

export async function approvePlanProposal(id: string) {
  const { error } = await backend().rpc("approve_plan_proposal", {
    p_proposal_id: z.uuid().parse(id),
  });
  if (error) {
    if (error.code === "40001") {
      throw new Error(
        "This proposal is stale. Refresh your calendar, reject this proposal, then prepare a new draft.",
      );
    }
    throw new Error(
      "Could not confirm approval. You can retry this approval or refresh to check the proposal status.",
    );
  }
}

export async function rejectPlanProposal(id: string, reason: string) {
  const { error } = await backend().rpc("reject_plan_proposal", {
    p_proposal_id: z.uuid().parse(id),
    p_reason: z.string().trim().min(1).max(1000).parse(reason),
  });
  if (error) {
    throw new Error("Could not confirm rejection. Refresh before retrying.");
  }
}
