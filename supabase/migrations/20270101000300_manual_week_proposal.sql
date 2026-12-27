create function public.draft_manual_week_proposal(
  p_request_id text,
  p_plan_id uuid,
  p_base_version integer,
  p_changes jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  athlete uuid := (select auth.uid());
  plan public.training_plans;
  existing public.plan_proposals;
  target public.planned_sessions;
  item jsonb;
  change_patch jsonb;
  proposal_week date;
  proposal_id uuid;
  normalized jsonb := '[]'::jsonb;
  target_ids uuid[];
  item_count integer;
begin
  if athlete is null then raise exception 'Sign in to draft a proposal' using errcode = '42501'; end if;
  if p_request_id is null or p_request_id !~ '^[a-z0-9-]{12,100}$' then
    raise exception 'Invalid request ID' using errcode = '22023';
  end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'array' or jsonb_array_length(p_changes) not between 1 and 14 then
    raise exception 'Changes must contain 1 to 14 workouts' using errcode = '22023';
  end if;

  select * into plan from public.training_plans
  where id = p_plan_id and user_id = athlete for update;
  if not found then raise exception 'Active training plan not found' using errcode = 'P0002'; end if;

  -- Validate and normalize the submitted request before locking workout rows.
  for item in select value from jsonb_array_elements(p_changes) loop
    if jsonb_typeof(item) <> 'object'
      or (select array_agg(k order by k) from jsonb_object_keys(item) as x(k))
        is distinct from array['expected_updated_at','scheduled_date','scheduled_time','session_id']::text[]
      or jsonb_typeof(item->'session_id') <> 'string'
      or jsonb_typeof(item->'expected_updated_at') <> 'string'
      or jsonb_typeof(item->'scheduled_date') <> 'string'
      or jsonb_typeof(item->'scheduled_time') not in ('string','null')
      or item->>'session_id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or item->>'scheduled_date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      or (item->>'scheduled_time' is not null and item->>'scheduled_time' !~ '^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9]([.][0-9]{1,6})?)?$') then
      raise exception 'Invalid workout change shape' using errcode = '22023';
    end if;
    begin
      perform (item->>'session_id')::uuid, (item->>'expected_updated_at')::timestamptz,
        (item->>'scheduled_date')::date, nullif(item->>'scheduled_time','')::time;
    exception when others then
      raise exception 'Invalid workout change value' using errcode = '22023';
    end;
  end loop;

  if exists (
    select 1 from jsonb_array_elements(p_changes) with ordinality a(value, ord)
    join jsonb_array_elements(p_changes) with ordinality b(value, ord)
      on (a.value->>'session_id')::uuid = (b.value->>'session_id')::uuid
    where a.ord < b.ord
  ) then raise exception 'Duplicate session targets' using errcode = '22023'; end if;

  -- A request ID is a durable receipt, including after approval or rejection.
  select * into existing from public.plan_proposals
  where user_id = athlete and manual_request_id = p_request_id;
  if found then
    if existing.training_plan_id = p_plan_id and existing.base_plan_version = p_base_version
      and jsonb_array_length(existing.changes) = jsonb_array_length(p_changes)
      and not exists (
        select 1 from jsonb_array_elements(p_changes) submitted(value)
        where not exists (
          select 1 from jsonb_array_elements(existing.changes) saved(value)
          where (saved.value->>'session_id')::uuid = (submitted.value->>'session_id')::uuid
            and saved.value->'patch' = jsonb_build_object(
              'scheduled_date', submitted.value->'scheduled_date',
              'scheduled_time', submitted.value->'scheduled_time')
            and (saved.value->>'expected_updated_at')::timestamptz = (submitted.value->>'expected_updated_at')::timestamptz
        )
      ) then return existing.id; end if;
    raise exception 'Request details changed' using errcode = '22023';
  end if;
  if plan.status <> 'active' or plan.version is distinct from p_base_version then
    raise exception 'Training plan changed; refresh before drafting' using errcode = '40001';
  end if;

  select array_agg((value->>'session_id')::uuid order by (value->>'session_id')::uuid)
    into target_ids from jsonb_array_elements(p_changes);
  -- Lock every session in stable UUID order to serialize approval/activity linking safely.
  perform s.id from public.planned_sessions s
  where s.id = any(target_ids) and s.user_id = athlete and s.training_plan_id = plan.id
  order by s.id for update;
  if (select count(*) from public.planned_sessions s where s.id = any(target_ids)
      and s.user_id = athlete and s.training_plan_id = plan.id) <> cardinality(target_ids) then
    raise exception 'Planned workout no longer eligible' using errcode = 'P0002';
  end if;

  for item in select value from jsonb_array_elements(p_changes) order by (value->>'session_id')::uuid loop
    select * into target from public.planned_sessions
    where id = (item->>'session_id')::uuid and user_id = athlete and training_plan_id = plan.id;
    if target.status <> 'planned' or target.scheduled_date <= (now() at time zone target.time_zone)::date
      or exists (select 1 from public.completed_activities a where a.user_id = athlete and a.planned_session_id = target.id) then
      raise exception 'Planned workout no longer eligible' using errcode = 'P0002';
    end if;
    if target.updated_at is distinct from (item->>'expected_updated_at')::timestamptz then
      raise exception 'Workout changed; refresh before drafting' using errcode = '40001';
    end if;
    if proposal_week is null then proposal_week := date_trunc('week', target.scheduled_date)::date;
    elsif proposal_week <> date_trunc('week', target.scheduled_date)::date then
      raise exception 'All workouts must be in the same week' using errcode = '22023';
    end if;
    if (item->>'scheduled_date')::date <= (now() at time zone target.time_zone)::date
      or (item->>'scheduled_date')::date = target.scheduled_date
        and nullif(item->>'scheduled_time','')::time is not distinct from target.scheduled_time then
      raise exception 'Choose a different future date or time' using errcode = '22023';
    end if;
    change_patch := jsonb_build_object('scheduled_date', item->'scheduled_date', 'scheduled_time', item->'scheduled_time');
    normalized := normalized || jsonb_build_array(jsonb_build_object(
      'session_id', target.id, 'patch', change_patch));
  end loop;

  select * into existing from public.plan_proposals
  where user_id = athlete and training_plan_id = plan.id
    and week_start = proposal_week and status = 'pending'
  order by created_at desc limit 1;
  if found then raise exception 'Review the pending proposal before drafting another' using errcode = '55000'; end if;

  insert into public.plan_proposals(
    user_id, training_plan_id, week_start, base_plan_version, reason, explanation, changes, manual_request_id
  ) values (
    athlete, plan.id, proposal_week, plan.version,
    'Athlete-selected weekly schedule change',
    'You selected these schedule changes. The calendar changes after approval.', normalized, p_request_id
  ) returning id into proposal_id;
  return proposal_id;
end;
$$;

revoke all on function public.draft_manual_week_proposal(text, uuid, integer, jsonb) from public, anon, service_role;
grant execute on function public.draft_manual_week_proposal(text, uuid, integer, jsonb) to authenticated;
