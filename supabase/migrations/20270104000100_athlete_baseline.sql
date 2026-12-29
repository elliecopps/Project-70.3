create table public.athlete_baselines (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null,
  revision integer not null check (revision > 0),
  updated_at timestamptz not null default now()
);
alter table public.athlete_baselines enable row level security;
create policy "athletes read own baseline" on public.athlete_baselines
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.athlete_baselines from anon, authenticated;
grant select on public.athlete_baselines to authenticated;

create or replace function public.save_athlete_baseline(p_payload jsonb, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  athlete uuid := auth.uid();
  existing_revision integer;
  existing_payload jsonb;
  saved_revision integer;
  sport text;
  metrics jsonb;
  metric_key text;
  metric_value jsonb;
  plan_id uuid;
begin
  if athlete is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_expected_revision <= 0 then
    raise exception 'Invalid baseline revision' using errcode = '22023';
  end if;
  if jsonb_typeof(p_payload) is distinct from 'object' then
    raise exception 'Invalid baseline payload shape' using errcode = '22023';
  end if;
  if (select array_agg(k order by k) from jsonb_object_keys(p_payload) k)
       is distinct from array['authoringSports','discipline','event','experience','planId','recentTraining','source']::text[] then
    raise exception 'Invalid baseline payload shape' using errcode = '22023';
  end if;
  if jsonb_typeof(p_payload->'source') <> 'string' or p_payload->>'source' not in ('existing_plan','guided')
     or jsonb_typeof(p_payload->'discipline') <> 'string' or p_payload->>'discipline' not in ('running','triathlon')
     or (p_payload->>'experience' is not null and p_payload->>'experience' not in ('new','returning','experienced'))
     or (p_payload->>'event' is not null and p_payload->>'event' not in ('run_5k','run_10k','run_half','run_marathon','tri_sprint','tri_olympic','tri_70_3'))
     or jsonb_typeof(p_payload->'authoringSports') <> 'array'
     or jsonb_typeof(p_payload->'recentTraining') <> 'object' then
    raise exception 'Invalid baseline values' using errcode = '22023';
  end if;
  if (p_payload->>'source' = 'guided' and p_payload->'planId' <> 'null'::jsonb)
     or (p_payload->>'source' = 'existing_plan' and (jsonb_typeof(p_payload->'planId') <> 'string' or p_payload->>'planId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')) then
    raise exception 'Baseline source and plan reference do not match' using errcode = '22023';
  end if;
  if p_payload->'event' <> 'null'::jsonb and
    ((p_payload->>'event' like 'run\_%' escape '\') <> (p_payload->>'discipline' = 'running')) then
    raise exception 'Event does not match discipline' using errcode = '22023';
  end if;
  if jsonb_array_length(p_payload->'authoringSports') > 4
     or exists (select 1 from jsonb_array_elements_text(p_payload->'authoringSports') s where s not in ('swim','bike','run','strength'))
     or (select count(*) from jsonb_array_elements_text(p_payload->'authoringSports')) <>
        (select count(distinct s) from jsonb_array_elements_text(p_payload->'authoringSports') s) then
    raise exception 'Invalid or duplicate authoring sports' using errcode = '22023';
  end if;
  for sport, metrics in select key, value from jsonb_each(p_payload->'recentTraining') loop
    if sport not in ('swim','bike','run','strength') or jsonb_typeof(metrics) <> 'object' then
      raise exception 'Invalid recent training data' using errcode = '22023';
    end if;
    if exists (select 1 from jsonb_object_keys(metrics) k where k not in ('sessions','minutes','distanceMeters','longestMinutes')) then
      raise exception 'Invalid recent training data' using errcode = '22023';
    end if;
    for metric_key, metric_value in select key, value from jsonb_each(metrics) loop
      if jsonb_typeof(metric_value) <> 'number' or (metric_value #>> '{}') !~ '^[0-9]+$'
         or (metric_value #>> '{}')::numeric > (case metric_key
           when 'sessions' then 100 when 'minutes' then 10080
           when 'distanceMeters' then 2000000 when 'longestMinutes' then 1440 end) then
        raise exception 'Recent training metrics must be bounded non-negative integers' using errcode = '22023';
      end if;
    end loop;
  end loop;
  -- Serialize the athlete's first save as well as changes to an existing row.
  perform pg_advisory_xact_lock(hashtextextended('athlete-baseline:' || athlete::text, 0));
  select revision, payload into existing_revision, existing_payload
    from public.athlete_baselines where user_id = athlete for update;
  if existing_revision = coalesce(p_expected_revision, 0)::bigint + 1
     and existing_payload = p_payload then
    return existing_payload || jsonb_build_object('revision', existing_revision);
  end if;
  if existing_revision is distinct from p_expected_revision then
    raise exception 'Baseline revision conflict' using errcode = '40001';
  end if;
  if p_payload->>'source' = 'existing_plan' then
    plan_id := (p_payload->>'planId')::uuid;
    perform 1 from public.training_plans where id = plan_id and user_id = athlete and status = 'active' for share;
    if not found then
      raise exception 'Choose one of your active plans before saving this baseline' using errcode = '23503';
    end if;
  end if;

  saved_revision := coalesce(existing_revision, 0) + 1;
  insert into public.athlete_baselines(user_id, payload, revision)
  values (athlete, p_payload, saved_revision)
  on conflict (user_id) do update set payload = excluded.payload, revision = excluded.revision, updated_at = now();
  return p_payload || jsonb_build_object('revision', saved_revision);
end;
$$;
revoke all on function public.save_athlete_baseline(jsonb,integer) from public, anon;
grant execute on function public.save_athlete_baseline(jsonb,integer) to authenticated;
