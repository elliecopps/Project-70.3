-- A request ID identifies an explicit save across uncertain responses and decisions.
alter table public.plan_proposals add column manual_request_id text
  check (manual_request_id ~ '^[a-z0-9-]{12,100}$');
create unique index plan_proposals_owner_manual_request
  on public.plan_proposals(user_id, manual_request_id) where manual_request_id is not null;
create function public.draft_manual_schedule_proposal(
  p_request_id text,
  p_plan_id uuid,
  p_base_version integer,
  p_session_id uuid,
  p_expected_updated_at timestamptz,
  p_scheduled_date date,
  p_scheduled_time time without time zone
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  athlete uuid := auth.uid();
  plan public.training_plans;
  target public.planned_sessions;
  existing public.plan_proposals;
  proposal_week date;
  change_patch jsonb;
  proposal_id uuid;
begin
  if athlete is null then
    raise exception 'Sign in to draft a proposal' using errcode = '42501';
  end if;
  select * into plan from public.training_plans
  where id = p_plan_id and user_id = athlete for update;
  if not found then
    raise exception 'Active training plan not found' using errcode = 'P0002';
  end if;
  if p_request_id is null or p_request_id !~ '^[a-z0-9-]{12,100}$' then
    raise exception 'Invalid request ID' using errcode = '22023';
  end if;

  change_patch := jsonb_build_object('scheduled_date', p_scheduled_date, 'scheduled_time', p_scheduled_time);
  select * into existing from public.plan_proposals
  where user_id = athlete and manual_request_id = p_request_id;
  if found then
    if existing.training_plan_id = p_plan_id
      and existing.base_plan_version = p_base_version
      and existing.changes->0->>'session_id' = p_session_id::text
      and existing.changes->0->'patch' = change_patch
      and (existing.changes->0->>'expected_updated_at')::timestamptz = p_expected_updated_at then
      return existing.id;
    end if;
    raise exception 'Request details changed' using errcode = '22023';
  end if;
  if plan.status <> 'active' or plan.version is distinct from p_base_version then
    raise exception 'Training plan changed; refresh before drafting' using errcode = '40001';
  end if;

  select * into target from public.planned_sessions
  where id = p_session_id and user_id = athlete and training_plan_id = plan.id for share;
  if not found or target.status <> 'planned'
    or target.scheduled_date <= (now() at time zone target.time_zone)::date
    or exists (
      select 1 from public.completed_activities where user_id = athlete
        and planned_session_id = target.id
    ) then
    raise exception 'Planned workout no longer eligible' using errcode = 'P0002';
  end if;
  if target.updated_at is distinct from p_expected_updated_at then
    raise exception 'Workout changed; refresh before drafting' using errcode = '40001';
  end if;
  if p_scheduled_date is null or
    (p_scheduled_date = target.scheduled_date and p_scheduled_time is not distinct from target.scheduled_time) then
    raise exception 'Choose a different date or time' using errcode = '22023';
  end if;

  proposal_week := date_trunc('week', target.scheduled_date)::date;
  select * into existing from public.plan_proposals
  where user_id = athlete and training_plan_id = plan.id
    and week_start = proposal_week and status = 'pending'
  order by created_at desc limit 1;
  if found then
    raise exception 'Review the pending proposal before drafting another' using errcode = '55000';
  end if;

  insert into public.plan_proposals(
    user_id, training_plan_id, week_start, base_plan_version, reason, explanation, changes, manual_request_id
  ) values (
    athlete, plan.id, proposal_week, plan.version,
    'Athlete-selected weekly schedule change',
    'You selected this schedule change. The calendar changes after approval.',
    jsonb_build_array(jsonb_build_object('session_id', target.id, 'patch', change_patch)), p_request_id
  ) returning id into proposal_id;
  return proposal_id;
end;
$$;

revoke all on function public.draft_manual_schedule_proposal(text, uuid, integer, uuid, timestamptz, date, time without time zone) from public, anon, service_role;
grant execute on function public.draft_manual_schedule_proposal(text, uuid, integer, uuid, timestamptz, date, time without time zone) to authenticated;
