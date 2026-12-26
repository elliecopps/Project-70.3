create or replace function public.approve_plan_proposal(p_proposal_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  proposal public.plan_proposals;
  plan public.training_plans;
  item jsonb;
  patch jsonb;
  target public.planned_sessions;
  before_json jsonb;
  after_json jsonb;
  changed_count integer := 0;
begin
  select * into proposal from public.plan_proposals
  where id = p_proposal_id and user_id = (select auth.uid()) for update;
  if not found then raise exception 'Proposal not found' using errcode = 'P0002'; end if;
  -- The original approval moves the plan from base version to base version + 1.
  -- Read the locked proposal after ownership checks and replay that result even
  -- if another approval has since advanced the current plan.
  if proposal.status = 'approved' then
    return proposal.base_plan_version + 1;
  end if;
  if proposal.status <> 'pending' then raise exception 'Proposal already decided' using errcode = '55000'; end if;

  select * into plan from public.training_plans
  where id = proposal.training_plan_id and user_id = proposal.user_id for update;
  if not found then raise exception 'Training plan not found' using errcode = 'P0002'; end if;
  if plan.status <> 'active' then raise exception 'Only active plans can be approved' using errcode = '55000'; end if;
  if plan.version <> proposal.base_plan_version then raise exception 'Proposal is stale: plan version changed' using errcode = '40001'; end if;

  for item in select value from jsonb_array_elements(proposal.changes) loop
    patch := item->'patch';
    select * into target from public.planned_sessions
    where id = (item->>'session_id')::uuid and user_id = proposal.user_id and training_plan_id = plan.id for update;
    if not found then raise exception 'Proposal target not found' using errcode = 'P0002'; end if;
    before_json := jsonb_build_object('title',target.title,'sport',target.sport,'scheduled_date',target.scheduled_date,'scheduled_time',target.scheduled_time,'time_zone',target.time_zone,'status',target.status,'workout_steps',target.workout_steps);
    if target.updated_at is distinct from (item->>'expected_updated_at')::timestamptz or before_json is distinct from item->'source_snapshot' then raise exception 'Proposal is stale: session changed' using errcode = '40001'; end if;
    if target.status <> 'planned' or target.scheduled_date <= (now() at time zone target.time_zone)::date
      or exists (select 1 from public.completed_activities a where a.user_id = target.user_id and a.planned_session_id = target.id) then
      raise exception 'Target session is no longer eligible' using errcode = '55000';
    end if;
    if target.scheduled_date < proposal.week_start or target.scheduled_date >= proposal.week_start + 7 then raise exception 'Target is outside proposal week' using errcode = '22023'; end if;
    if patch ? 'scheduled_date' and ((patch->>'scheduled_date')::date < proposal.week_start or (patch->>'scheduled_date')::date >= proposal.week_start + 7 or (patch->>'scheduled_date')::date <= (now() at time zone target.time_zone)::date) then
      raise exception 'New date must be future and within proposal week' using errcode = '22023';
    end if;
    update public.planned_sessions set
      scheduled_date = case when patch ? 'scheduled_date' then (patch->>'scheduled_date')::date else target.scheduled_date end,
      scheduled_time = case when patch ? 'scheduled_time' then (patch->>'scheduled_time')::time else target.scheduled_time end,
      status = case when patch ? 'status' then 'skipped' else target.status end
    where id = target.id and user_id = proposal.user_id
    returning jsonb_build_object('title',title,'sport',sport,'scheduled_date',scheduled_date,'scheduled_time',scheduled_time,'time_zone',time_zone,'status',status,'workout_steps',workout_steps) into after_json;
    if patch ? 'scheduled_date' or patch ? 'scheduled_time' then
      insert into public.planned_session_changes(user_id,planned_session_id,previous_date,previous_time,previous_time_zone,new_date,new_time,new_time_zone)
      values(proposal.user_id,target.id,target.scheduled_date,target.scheduled_time,target.time_zone,
        case when patch ? 'scheduled_date' then (patch->>'scheduled_date')::date else target.scheduled_date end,
        case when patch ? 'scheduled_time' then (patch->>'scheduled_time')::time else target.scheduled_time end,target.time_zone);
    end if;
    insert into public.plan_revision_changes(user_id,proposal_id,training_plan_id,planned_session_id,plan_version_before,plan_version_after,before_state,after_state)
    values(proposal.user_id,proposal.id,plan.id,target.id,plan.version,plan.version + 1,before_json,after_json);
    changed_count := changed_count + 1;
  end loop;
  if changed_count <> jsonb_array_length(proposal.changes) then raise exception 'Duplicate session targets' using errcode = '22023'; end if;
  update public.training_plans set version = version + 1 where id = plan.id and user_id = proposal.user_id;
  update public.plan_proposals set status = 'approved', decided_at = now() where id = proposal.id;
  return plan.version + 1;
end;
$$;
