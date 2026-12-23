-- Retrying an unchanged import never adds a second copy or overwrites edits.
alter table public.training_plans add column import_fingerprint text;
create unique index training_plans_import_once on public.training_plans(user_id, import_fingerprint) where import_fingerprint is not null;
create unique index completed_activities_same_start_once on public.completed_activities(user_id, sport, started_at);

-- A plan and its reviewed workouts are committed together, under the caller's RLS identity.
create or replace function public.import_training_plan(p_name text, p_sessions jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  plan_id uuid;
  fingerprint text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if jsonb_typeof(p_sessions) is distinct from 'array' or jsonb_array_length(p_sessions) not between 1 and 366 then
    raise exception 'Expected 1 to 366 sessions' using errcode = '22023';
  end if;
  fingerprint := encode(sha256(convert_to(p_name || p_sessions::text, 'UTF8')), 'hex');
  insert into public.training_plans(user_id, name, status, import_fingerprint)
  values(auth.uid(), p_name, 'active', fingerprint)
  on conflict (user_id, import_fingerprint) where import_fingerprint is not null do nothing
  returning id into plan_id;
  if plan_id is null then
    select id into plan_id from public.training_plans where user_id = auth.uid() and import_fingerprint = fingerprint;
    return plan_id;
  end if;
  insert into public.planned_sessions(user_id, training_plan_id, title, sport, scheduled_date, scheduled_time, time_zone, workout_steps)
  select auth.uid(), plan_id, s.title, s.sport, s.scheduled_date, s.scheduled_time, s.time_zone, s.workout_steps
  from jsonb_to_recordset(p_sessions) as s(title text, sport text, scheduled_date date, scheduled_time time, time_zone text, workout_steps jsonb);
  return plan_id;
end;
$$;
revoke all on function public.import_training_plan(text, jsonb) from public;
grant execute on function public.import_training_plan(text, jsonb) to authenticated;
