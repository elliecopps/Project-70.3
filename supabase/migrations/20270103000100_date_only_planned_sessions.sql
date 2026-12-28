-- Planned workouts are civil dates in an athlete's saved timezone. Keep the
-- legacy column and RPC arguments for deployed clients, but never persist a
-- planned clock time. Completed activity timestamps are untouched.
update public.planned_sessions set scheduled_time = null
where scheduled_time is not null;

create function private.clear_planned_session_time()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.scheduled_time := null;
  return new;
end;
$$;
create trigger planned_sessions_date_only
before insert or update on public.planned_sessions
for each row execute function private.clear_planned_session_time();

-- Compatibility callers may still submit a legacy time in an audit insert.
-- The previous_* columns retain historical state; every new state is a date.
create function private.clear_new_planned_session_change_time()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.new_time := null;
  return new;
end;
$$;
create trigger planned_session_changes_date_only
before insert on public.planned_session_changes
for each row execute function private.clear_new_planned_session_change_time();

-- Keep the hardened batch validator, locks and retry receipt implementation.
-- A compatibility wrapper fills the retired clock field with null, even when
-- an older client submits one, before delegating to that existing function.
alter function public.draft_manual_week_proposal(text, uuid, integer, jsonb)
  rename to draft_manual_week_proposal_legacy;
revoke all on function public.draft_manual_week_proposal_legacy(text, uuid, integer, jsonb)
  from public, anon, authenticated, service_role;
create function public.draft_manual_week_proposal(
  p_request_id text, p_plan_id uuid, p_base_version integer, p_changes jsonb
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  athlete uuid := (select auth.uid());
  normalized jsonb := '[]'::jsonb;
  item jsonb;
  existing public.plan_proposals;
begin
  if athlete is null then raise exception 'Sign in to draft a proposal' using errcode = '42501'; end if;
  if p_request_id is null or p_request_id !~ '^[a-z0-9-]{12,100}$' then
    raise exception 'Invalid request ID' using errcode = '22023';
  end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'array'
    or jsonb_array_length(p_changes) not between 1 and 14 then
    raise exception 'Changes must contain 1 to 14 workouts' using errcode = '22023';
  end if;
  for item in select value from jsonb_array_elements(p_changes) loop
    if jsonb_typeof(item) <> 'object'
      or (select array_agg(key order by key) from jsonb_object_keys(item) as keys(key))
        not in (array['expected_updated_at','scheduled_date','session_id']::text[],
                array['expected_updated_at','scheduled_date','scheduled_time','session_id']::text[])
      or jsonb_typeof(item->'session_id') <> 'string'
      or item->>'session_id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or jsonb_typeof(item->'expected_updated_at') <> 'string'
      or jsonb_typeof(item->'scheduled_date') <> 'string'
      or item->>'scheduled_date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or (item ? 'scheduled_time' and (
        jsonb_typeof(item->'scheduled_time') not in ('string', 'null')
        or (jsonb_typeof(item->'scheduled_time') = 'string'
          and item->>'scheduled_time' !~ '^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9]([.][0-9]{1,6})?)?$')
      )) then
      raise exception 'Invalid workout change shape' using errcode = '22023';
    end if;
    begin
      perform (item->>'session_id')::uuid, (item->>'expected_updated_at')::timestamptz,
        (item->>'scheduled_date')::date;
    exception when others then
      raise exception 'Invalid workout change value' using errcode = '22023';
    end;
    normalized := normalized || jsonb_build_array(
      jsonb_set(item - 'scheduled_time', '{scheduled_time}', 'null'::jsonb, true)
    );
  end loop;
  if exists (
    select 1 from jsonb_array_elements(normalized) with ordinality a(value, ordinal)
    join jsonb_array_elements(normalized) with ordinality b(value, ordinal)
      on (a.value->>'session_id')::uuid = (b.value->>'session_id')::uuid and a.ordinal < b.ordinal
  ) then raise exception 'Duplicate session targets' using errcode = '22023'; end if;
  -- Serialize receipt lookup with both old and new submissions on this plan.
  perform id from public.training_plans where id = p_plan_id and user_id = athlete for update;
  if not found then raise exception 'Active training plan not found' using errcode = 'P0002'; end if;
  select * into existing from public.plan_proposals
  where user_id = athlete and manual_request_id = p_request_id;
  if found then
    if existing.training_plan_id = p_plan_id and existing.base_plan_version = p_base_version
      and jsonb_array_length(existing.changes) = jsonb_array_length(normalized)
      and not exists (
        select 1 from jsonb_array_elements(normalized) submitted(value)
        where not exists (
          select 1 from jsonb_array_elements(existing.changes) saved(value)
          where (saved.value->>'session_id')::uuid = (submitted.value->>'session_id')::uuid
            and (saved.value->>'expected_updated_at')::timestamptz = (submitted.value->>'expected_updated_at')::timestamptz
            and ((saved.value->'patch') - 'scheduled_time') = jsonb_build_object('scheduled_date', submitted.value->'scheduled_date')
        )
      ) then return existing.id; end if;
    raise exception 'Request details changed' using errcode = '22023';
  end if;
  return public.draft_manual_week_proposal_legacy(
    p_request_id, p_plan_id, p_base_version, normalized
  );
end;
$$;
revoke all on function public.draft_manual_week_proposal(text, uuid, integer, jsonb)
  from public, anon, service_role;
grant execute on function public.draft_manual_week_proposal(text, uuid, integer, jsonb)
  to authenticated;

-- Keep the earlier single-session proposal endpoint compatible with old
-- clients while persisting a date-only patch and matching retries by date.
create or replace function public.draft_manual_schedule_proposal(
  p_request_id text, p_plan_id uuid, p_base_version integer, p_session_id uuid,
  p_expected_updated_at timestamptz, p_scheduled_date date,
  p_scheduled_time time without time zone
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  athlete uuid := (select auth.uid());
  plan public.training_plans;
  target public.planned_sessions;
  existing public.plan_proposals;
  proposal_week date;
  date_patch jsonb;
  proposal_id uuid;
begin
  if athlete is null then raise exception 'Sign in to draft a proposal' using errcode = '42501'; end if;
  if p_request_id is null or p_request_id !~ '^[a-z0-9-]{12,100}$' then
    raise exception 'Invalid request ID' using errcode = '22023';
  end if;
  if p_scheduled_date is null then raise exception 'Choose a destination date' using errcode = '22023'; end if;
  date_patch := jsonb_build_object('scheduled_date', p_scheduled_date);
  select * into plan from public.training_plans where id = p_plan_id and user_id = athlete for update;
  if not found then raise exception 'Active training plan not found' using errcode = 'P0002'; end if;
  select * into existing from public.plan_proposals
  where user_id = athlete and manual_request_id = p_request_id;
  if found then
    if existing.training_plan_id = p_plan_id and existing.base_plan_version = p_base_version
      and jsonb_array_length(existing.changes) = 1
      and existing.changes->0->>'session_id' = p_session_id::text
      and ((existing.changes->0->'patch') - 'scheduled_time'::text) = date_patch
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
    or exists (select 1 from public.completed_activities where user_id = athlete and planned_session_id = target.id) then
    raise exception 'Planned workout no longer eligible' using errcode = 'P0002';
  end if;
  if target.updated_at is distinct from p_expected_updated_at then
    raise exception 'Workout changed; refresh before drafting' using errcode = '40001';
  end if;
  if p_scheduled_date = target.scheduled_date then
    raise exception 'Choose a different future date' using errcode = '22023';
  end if;
  proposal_week := date_trunc('week', target.scheduled_date)::date;
  select * into existing from public.plan_proposals
  where user_id = athlete and training_plan_id = plan.id
    and week_start = proposal_week and status = 'pending' order by created_at desc limit 1;
  if found then raise exception 'Review the pending proposal before drafting another' using errcode = '55000'; end if;
  insert into public.plan_proposals(
    user_id, training_plan_id, week_start, base_plan_version, reason, explanation, changes, manual_request_id
  ) values (athlete, plan.id, proposal_week, plan.version,
    'Athlete-selected weekly schedule change',
    'You selected this schedule change. The calendar changes after approval.',
    jsonb_build_array(jsonb_build_object('session_id', target.id, 'patch', date_patch)), p_request_id)
  returning id into proposal_id;
  return proposal_id;
end;
$$;

-- Database callers that still submit a strict legacy time field receive the
-- same source locking, but the persisted proposal contains only its date.
create function private.clear_proposal_patch_times()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1 from jsonb_array_elements(new.changes) change(value)
    where ((change.value->'patch') - 'scheduled_time') = '{}'::jsonb
      or (not ((change.value->'patch') ? 'status')
        and (change.value->'patch'->>'scheduled_date') = (change.value->'source_snapshot'->>'scheduled_date'))
  ) then
    raise exception 'Choose a different day to move a workout' using errcode = '22023';
  end if;
  select coalesce(jsonb_agg(
    jsonb_set(change.value, '{patch}', (change.value->'patch') - 'scheduled_time')
    order by change.ordinality
  ), '[]'::jsonb) into new.changes
  from jsonb_array_elements(new.changes) with ordinality as change(value, ordinality);
  return new;
end;
$$;
create trigger plan_proposals_date_only_patch
before insert on public.plan_proposals
for each row execute function private.clear_proposal_patch_times();

-- A historic pending proposal may retain an old clock patch. Keep its decision
-- state readable, but require the athlete to review a fresh date-only draft.
create or replace function public.approve_plan_proposal(p_proposal_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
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
  if proposal.status = 'approved' then return proposal.base_plan_version + 1; end if;
  if proposal.status <> 'pending' then raise exception 'Proposal already decided' using errcode = '55000'; end if;
  select * into plan from public.training_plans
  where id = proposal.training_plan_id and user_id = proposal.user_id for update;
  if not found then raise exception 'Training plan not found' using errcode = 'P0002'; end if;
  if plan.status <> 'active' then raise exception 'Only active plans can be approved' using errcode = '55000'; end if;
  if plan.version <> proposal.base_plan_version then raise exception 'Proposal is stale: plan version changed' using errcode = '40001'; end if;
  for item in select value from jsonb_array_elements(proposal.changes) loop
    patch := item->'patch';
    if patch ? 'scheduled_time' then
      raise exception 'Proposal is stale: schedule now uses dates. Prepare a new date-only review.' using errcode = '40001';
    end if;
    select * into target from public.planned_sessions
    where id = (item->>'session_id')::uuid and user_id = proposal.user_id and training_plan_id = plan.id for update;
    if not found then raise exception 'Proposal target not found' using errcode = 'P0002'; end if;
    before_json := jsonb_build_object('title',target.title,'sport',target.sport,'scheduled_date',target.scheduled_date,'scheduled_time',target.scheduled_time,'time_zone',target.time_zone,'status',target.status,'workout_steps',target.workout_steps);
    if target.updated_at is distinct from (item->>'expected_updated_at')::timestamptz
      or before_json is distinct from item->'source_snapshot' then
      raise exception 'Proposal is stale: session changed' using errcode = '40001';
    end if;
    if target.status <> 'planned' or target.scheduled_date <= (now() at time zone target.time_zone)::date
      or exists (select 1 from public.completed_activities a where a.user_id = target.user_id and a.planned_session_id = target.id) then
      raise exception 'Target session is no longer eligible' using errcode = '55000';
    end if;
    if target.scheduled_date < proposal.week_start or target.scheduled_date >= proposal.week_start + 7 then
      raise exception 'Target is outside proposal week' using errcode = '22023';
    end if;
    if patch ? 'scheduled_date' and ((patch->>'scheduled_date')::date < proposal.week_start
      or (patch->>'scheduled_date')::date >= proposal.week_start + 7
      or (patch->>'scheduled_date')::date <= (now() at time zone target.time_zone)::date) then
      raise exception 'New date must be future and within proposal week' using errcode = '22023';
    end if;
    update public.planned_sessions set
      scheduled_date = case when patch ? 'scheduled_date' then (patch->>'scheduled_date')::date else target.scheduled_date end,
      scheduled_time = null,
      status = case when patch ? 'status' then 'skipped' else target.status end
    where id = target.id and user_id = proposal.user_id
    returning jsonb_build_object('title',title,'sport',sport,'scheduled_date',scheduled_date,'scheduled_time',scheduled_time,'time_zone',time_zone,'status',status,'workout_steps',workout_steps) into after_json;
    if patch ? 'scheduled_date' then
      insert into public.planned_session_changes(user_id,planned_session_id,previous_date,previous_time,previous_time_zone,new_date,new_time,new_time_zone)
      values(proposal.user_id,target.id,target.scheduled_date,target.scheduled_time,target.time_zone,
        (patch->>'scheduled_date')::date,null,target.time_zone);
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

-- New plan import fingerprints ignore the retired clock field. First check the
-- previous raw fingerprint so exact retries from older app builds still return
-- their existing plan without creating another one.
create or replace function public.import_training_plan(p_name text, p_sessions jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  raw_fingerprint text;
  canonical_fingerprint text;
  canonical_sessions jsonb;
  plan_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if jsonb_typeof(p_sessions) is distinct from 'array'
    or jsonb_array_length(p_sessions) not between 1 and 366 then
    raise exception 'Expected 1 to 366 sessions' using errcode = '22023';
  end if;
  raw_fingerprint := encode(sha256(convert_to(p_name || p_sessions::text, 'UTF8')), 'hex');
  select id into plan_id from public.training_plans
  where user_id = (select auth.uid()) and import_fingerprint = raw_fingerprint;
  if plan_id is not null then return plan_id; end if;
  select coalesce(jsonb_agg(value - 'scheduled_time' order by ordinality), '[]'::jsonb)
    into canonical_sessions
  from jsonb_array_elements(p_sessions) with ordinality as sessions(value, ordinality);
  canonical_fingerprint := encode(sha256(convert_to(p_name || canonical_sessions::text, 'UTF8')), 'hex');
  select id into plan_id from public.training_plans
  where user_id = (select auth.uid()) and import_fingerprint = canonical_fingerprint;
  if plan_id is not null then return plan_id; end if;
  insert into public.training_plans(user_id, name, status, import_fingerprint)
  values((select auth.uid()), p_name, 'active', canonical_fingerprint)
  on conflict (user_id, import_fingerprint) where import_fingerprint is not null do nothing
  returning id into plan_id;
  if plan_id is null then
    select id into plan_id from public.training_plans
    where user_id = (select auth.uid()) and import_fingerprint = canonical_fingerprint;
    return plan_id;
  end if;
  insert into public.planned_sessions(user_id, training_plan_id, title, sport, scheduled_date, scheduled_time, time_zone, workout_steps)
  select (select auth.uid()), plan_id, s.title, s.sport, s.scheduled_date, null, s.time_zone, s.workout_steps
  from jsonb_to_recordset(p_sessions) as s(title text, sport text, scheduled_date date, scheduled_time time, time_zone text, workout_steps jsonb);
  return plan_id;
end;
$$;

-- The checked operation still validates the exact source snapshot for stale
-- writes. A same-date request is a no-op regardless of legacy time/timezone.
create or replace function public.reschedule_planned_session_checked(
  p_session_id uuid, p_expected_date date, p_expected_time time without time zone,
  p_expected_time_zone text, p_scheduled_date date, p_scheduled_time time without time zone,
  p_time_zone text
)
returns public.planned_sessions language plpgsql security definer set search_path = '' as $$
declare
  current_session public.planned_sessions;
  updated_session public.planned_sessions;
  latest_change public.planned_session_changes;
begin
  select * into current_session from public.planned_sessions
  where id = p_session_id and user_id = (select auth.uid()) for update;
  if not found then raise exception 'Planned session not found' using errcode = 'P0002'; end if;
  if current_session.scheduled_date = p_scheduled_date
    and current_session.scheduled_time is null
    and current_session.time_zone = p_time_zone then
    select * into latest_change from public.planned_session_changes
    where planned_session_id = p_session_id and user_id = (select auth.uid())
    order by change_order desc limit 1;
    if latest_change.change_source = 'manual'
      and latest_change.previous_date is not distinct from p_expected_date
      and latest_change.previous_time is not distinct from p_expected_time
      and latest_change.previous_time_zone is not distinct from p_expected_time_zone
      and latest_change.new_date = p_scheduled_date
      and (latest_change.new_time is null or latest_change.new_time = p_scheduled_time)
      and latest_change.new_time_zone = p_time_zone then
      return current_session;
    end if;
  end if;
  if current_session.scheduled_date is distinct from p_expected_date
    or current_session.scheduled_time is distinct from p_expected_time
    or current_session.time_zone is distinct from p_expected_time_zone then
    raise exception 'Schedule changed. Refresh and try again.' using errcode = '40001';
  end if;
  if p_scheduled_date is null or p_time_zone is null or char_length(p_time_zone) not between 1 and 100 then
    raise exception 'A valid scheduled date and timezone are required' using errcode = '22023';
  end if;
  if current_session.scheduled_date = p_scheduled_date then return current_session; end if;
  insert into public.planned_session_changes(
    user_id, planned_session_id, previous_date, previous_time, previous_time_zone,
    new_date, new_time, new_time_zone, change_source
  ) values (
    (select auth.uid()), current_session.id, current_session.scheduled_date,
    current_session.scheduled_time, current_session.time_zone,
    p_scheduled_date, null, p_time_zone, 'manual'
  );
  update public.planned_sessions set scheduled_date = p_scheduled_date,
    scheduled_time = null, time_zone = p_time_zone
  where id = current_session.id and user_id = (select auth.uid()) returning * into updated_session;
  return updated_session;
end;
$$;

-- Preserve the older non-checked RPC for deployed clients while making a
-- same-date request a no-op and keeping its audit result date-only.
create or replace function public.reschedule_planned_session(
  p_session_id uuid, p_scheduled_date date,
  p_scheduled_time time without time zone, p_time_zone text
)
returns public.planned_sessions language plpgsql security definer set search_path = '' as $$
declare
  current_session public.planned_sessions;
  updated_session public.planned_sessions;
begin
  select * into current_session from public.planned_sessions
  where id = p_session_id and user_id = (select auth.uid()) for update;
  if not found then raise exception 'Planned session not found' using errcode = 'P0002'; end if;
  if p_scheduled_date is null or p_time_zone is null or char_length(p_time_zone) not between 1 and 100 then
    raise exception 'A valid scheduled date and timezone are required' using errcode = '22023';
  end if;
  if current_session.scheduled_date = p_scheduled_date then return current_session; end if;
  insert into public.planned_session_changes(
    user_id, planned_session_id, previous_date, previous_time, previous_time_zone,
    new_date, new_time, new_time_zone, change_source
  ) values ((select auth.uid()), current_session.id, current_session.scheduled_date,
    current_session.scheduled_time, current_session.time_zone, p_scheduled_date,
    null, p_time_zone, 'manual');
  update public.planned_sessions set scheduled_date = p_scheduled_date,
    scheduled_time = null, time_zone = p_time_zone
  where id = current_session.id and user_id = (select auth.uid()) returning * into updated_session;
  return updated_session;
end;
$$;

-- Undo restores the previous local date and zone, while date-only storage
-- means the historical clock value is never restored to the live session.
create or replace function public.undo_session_move(
  p_session_id uuid, p_change_id uuid, p_expected_date date,
  p_expected_time time without time zone, p_expected_time_zone text
)
returns public.planned_sessions language plpgsql security definer set search_path = '' as $$
declare
  current_session public.planned_sessions;
  latest_change public.planned_session_changes;
  target_change public.planned_session_changes;
  updated_session public.planned_sessions;
begin
  select * into current_session from public.planned_sessions
  where id = p_session_id and user_id = (select auth.uid()) for update;
  if not found then raise exception 'Planned session not found' using errcode = 'P0002'; end if;
  select * into latest_change from public.planned_session_changes
  where planned_session_id = p_session_id and user_id = (select auth.uid())
  order by change_order desc limit 1;
  if not found then raise exception 'No schedule change to undo' using errcode = 'P0002'; end if;
  if latest_change.change_source = 'undo' and latest_change.reverses_change_id = p_change_id
    and latest_change.previous_date is not distinct from p_expected_date
    and latest_change.previous_time_zone is not distinct from p_expected_time_zone
    and current_session.scheduled_date = latest_change.new_date
    and current_session.scheduled_time is null
    and current_session.time_zone = latest_change.new_time_zone then return current_session; end if;
  if latest_change.id is distinct from p_change_id or latest_change.change_source <> 'manual'
    or current_session.scheduled_date is distinct from p_expected_date
    or current_session.scheduled_time is not null
    or current_session.time_zone is distinct from p_expected_time_zone
    or current_session.scheduled_date is distinct from latest_change.new_date
    or current_session.time_zone is distinct from latest_change.new_time_zone then
    raise exception 'Schedule changed since this undo was opened. Refresh and review it.' using errcode = '40001';
  end if;
  target_change := latest_change;
  update public.planned_sessions set scheduled_date = target_change.previous_date,
    scheduled_time = null, time_zone = target_change.previous_time_zone
  where id = current_session.id and user_id = (select auth.uid()) returning * into updated_session;
  insert into public.planned_session_changes(
    user_id, planned_session_id, previous_date, previous_time, previous_time_zone,
    new_date, new_time, new_time_zone, change_source, reverses_change_id
  ) values ((select auth.uid()), current_session.id, current_session.scheduled_date,
    current_session.scheduled_time, current_session.time_zone, updated_session.scheduled_date,
    null, updated_session.time_zone, 'undo', target_change.id);
  return updated_session;
end;
$$;
