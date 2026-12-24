create table public.plan_proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  unique (user_id, id),
  training_plan_id uuid not null,
  week_start date not null check (extract(isodow from week_start) = 1),
  base_plan_version integer not null check (base_plan_version > 0),
  reason text not null check (char_length(btrim(reason)) between 1 and 1000),
  explanation text not null check (char_length(btrim(explanation)) between 1 and 4000),
  changes jsonb not null check (jsonb_typeof(changes) = 'array' and jsonb_array_length(changes) between 1 and 14),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  rejection_reason text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (user_id, training_plan_id) references public.training_plans (user_id, id),
  constraint plan_proposals_decision_shape check (
    (status = 'pending' and decided_at is null and rejection_reason is null)
    or (status = 'approved' and decided_at is not null and rejection_reason is null)
    or (status = 'rejected' and decided_at is not null and rejection_reason is not null and char_length(btrim(rejection_reason)) between 1 and 1000)
  )
);
create index plan_proposals_owner_plan_idx on public.plan_proposals (user_id, training_plan_id, created_at desc);

create table public.plan_revision_changes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  proposal_id uuid not null,
  training_plan_id uuid not null,
  planned_session_id uuid not null,
  plan_version_before integer not null,
  plan_version_after integer not null,
  before_state jsonb not null,
  after_state jsonb not null,
  changed_at timestamptz not null default now(),
  foreign key (user_id, training_plan_id) references public.training_plans (user_id, id),
  foreign key (user_id, proposal_id) references public.plan_proposals (user_id, id) on delete cascade,
  unique (proposal_id, planned_session_id)
);
create index plan_revision_changes_plan_idx on public.plan_revision_changes (user_id, training_plan_id, plan_version_after);

alter table public.plan_proposals enable row level security;
alter table public.plan_revision_changes enable row level security;
create policy "athletes read own plan proposals" on public.plan_proposals for select to authenticated using (user_id = (select auth.uid()));
create policy "athletes create own plan proposals" on public.plan_proposals for insert to authenticated with check (user_id = (select auth.uid()) and status = 'pending' and decided_at is null and rejection_reason is null);
create policy "athletes read own plan revisions" on public.plan_revision_changes for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.plan_proposals, public.plan_revision_changes from anon, authenticated;
grant select on public.plan_proposals to authenticated;
grant insert (id, user_id, training_plan_id, week_start, base_plan_version, reason, explanation, changes) on public.plan_proposals to authenticated;
revoke insert on public.training_plans from authenticated;
grant insert (id, user_id, name, starts_on, ends_on, status, import_fingerprint) on public.training_plans to authenticated;
grant select on public.plan_revision_changes to authenticated;

create function private.guard_plan_proposal_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'pending' or new.id <> old.id or new.user_id <> old.user_id
    or new.training_plan_id <> old.training_plan_id or new.week_start <> old.week_start
    or new.base_plan_version <> old.base_plan_version or new.reason <> old.reason
    or new.explanation <> old.explanation or new.changes <> old.changes
    or new.created_at <> old.created_at or new.status = 'pending' then
    raise exception 'Proposal is immutable' using errcode = '23514';
  end if;
  return new;
end;
$$;

create function private.capture_plan_proposal_sources()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  item jsonb;
  target public.planned_sessions;
  plan public.training_plans;
  captured jsonb := '[]'::jsonb;
  patch jsonb;
begin
  if new.user_id is distinct from (select auth.uid()) then raise exception 'Proposal owner mismatch' using errcode = '42501'; end if;
  if new.status <> 'pending' or new.decided_at is not null or new.rejection_reason is not null then
    raise exception 'New proposal must be pending' using errcode = '23514';
  end if;
  select * into plan from public.training_plans
  where id = new.training_plan_id and user_id = new.user_id for share;
  if not found or plan.status <> 'active' or plan.version <> new.base_plan_version then
    raise exception 'Proposal plan is not active at the submitted version' using errcode = '40001';
  end if;
  for item in select value from jsonb_array_elements(new.changes) loop
    if jsonb_typeof(item) <> 'object' or not (item ? 'session_id' and item ? 'patch')
      or item ? 'expected_updated_at' or item ? 'source_snapshot' then
      raise exception 'Invalid proposal change shape' using errcode = '22023';
    end if;
    patch := item->'patch';
    if jsonb_typeof(patch) <> 'object' or patch = '{}'::jsonb
      or exists (select 1 from jsonb_object_keys(patch) as k(key) where key not in ('scheduled_date','scheduled_time','status'))
      or (patch ? 'status' and patch <> jsonb_build_object('status','skipped')) then
      raise exception 'Unsupported proposal patch' using errcode = '22023';
    end if;
    if patch ? 'scheduled_date' and (jsonb_typeof(patch->'scheduled_date') <> 'string' or patch->>'scheduled_date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') then raise exception 'Invalid scheduled_date' using errcode = '22023'; end if;
    if patch ? 'scheduled_time' and jsonb_typeof(patch->'scheduled_time') not in ('string','null') then raise exception 'Invalid scheduled_time' using errcode = '22023'; end if;
    if patch ? 'scheduled_time' and patch->>'scheduled_time' is not null and patch->>'scheduled_time' !~ '^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9]([.][0-9]{1,6})?)?$' then raise exception 'Invalid scheduled_time' using errcode = '22023'; end if;
    select * into target from public.planned_sessions
    where id = (item->>'session_id')::uuid and user_id = new.user_id and training_plan_id = new.training_plan_id for share;
    if not found or target.status <> 'planned' or target.scheduled_date <= (now() at time zone target.time_zone)::date
      or target.scheduled_date < new.week_start or target.scheduled_date >= new.week_start + 7
      or exists (select 1 from public.completed_activities a where a.user_id = target.user_id and a.planned_session_id = target.id) then
      raise exception 'Proposal target is not eligible' using errcode = '55000';
    end if;
    if patch ? 'scheduled_date' and ((patch->>'scheduled_date')::date < new.week_start or (patch->>'scheduled_date')::date >= new.week_start + 7 or (patch->>'scheduled_date')::date <= (now() at time zone target.time_zone)::date) then
      raise exception 'New date must be future and within proposal week' using errcode = '22023';
    end if;
    captured := captured || jsonb_build_array(jsonb_build_object(
      'session_id', target.id,
      'expected_updated_at', target.updated_at,
      'source_snapshot', jsonb_build_object('title',target.title,'sport',target.sport,'scheduled_date',target.scheduled_date,'scheduled_time',target.scheduled_time,'time_zone',target.time_zone,'status',target.status,'workout_steps',target.workout_steps),
      'patch', patch
    ));
  end loop;
  if (select count(distinct x.value->>'session_id') from jsonb_array_elements(captured) as x(value)) <> jsonb_array_length(captured) then
    raise exception 'Duplicate session targets' using errcode = '22023';
  end if;
  new.changes := captured;
  return new;
end;
$$;
create trigger plan_proposals_capture_sources before insert on public.plan_proposals
for each row execute function private.capture_plan_proposal_sources();
create trigger plan_proposals_immutable_payload before update on public.plan_proposals
for each row execute function private.guard_plan_proposal_update();

create function private.guard_plan_revision_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then raise exception 'Plan revision history is immutable' using errcode = '23514'; end if;
  return old;
end;
$$;
create trigger plan_revision_changes_no_update before update or delete on public.plan_revision_changes
for each row execute function private.guard_plan_revision_delete();

-- Serialize linking an actual activity with proposal approval's session lock.
create function private.lock_session_before_activity_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.planned_session_id is not null then
    perform 1 from public.planned_sessions
    where id = new.planned_session_id and user_id = new.user_id
    for update;
  end if;
  return new;
end;
$$;
create trigger completed_activities_lock_session before insert on public.completed_activities
for each row execute function private.lock_session_before_activity_insert();

create function public.approve_plan_proposal(p_proposal_id uuid)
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

create function public.reject_plan_proposal(p_proposal_id uuid, p_reason text)
returns public.plan_proposals
language plpgsql
security definer
set search_path = ''
as $$
declare proposal public.plan_proposals;
begin
  if p_reason is null or char_length(btrim(p_reason)) not between 1 and 1000 then raise exception 'Rejection reason is required' using errcode = '22023'; end if;
  select * into proposal from public.plan_proposals where id = p_proposal_id and user_id = (select auth.uid()) for update;
  if not found then raise exception 'Proposal not found' using errcode = 'P0002'; end if;
  if proposal.status <> 'pending' then raise exception 'Proposal already decided' using errcode = '55000'; end if;
  update public.plan_proposals set status = 'rejected', rejection_reason = btrim(p_reason), decided_at = now() where id = proposal.id returning * into proposal;
  return proposal;
end;
$$;

revoke all on function public.approve_plan_proposal(uuid), public.reject_plan_proposal(uuid,text) from public, anon, service_role;
grant execute on function public.approve_plan_proposal(uuid), public.reject_plan_proposal(uuid,text) to authenticated;
