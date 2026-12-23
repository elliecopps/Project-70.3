-- A plan and its reviewed workouts are committed together, under the caller's RLS identity.
create function public.import_training_plan(p_name text, p_sessions jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  plan_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if jsonb_typeof(p_sessions) is distinct from 'array' or jsonb_array_length(p_sessions) not between 1 and 366 then
    raise exception 'Expected 1 to 366 sessions' using errcode = '22023';
  end if;
  insert into public.training_plans(user_id, name, status)
  values(auth.uid(), p_name, 'active') returning id into plan_id;
  insert into public.planned_sessions(user_id, training_plan_id, title, sport, scheduled_date, scheduled_time, time_zone, workout_steps)
  select auth.uid(), plan_id, s.title, s.sport, s.scheduled_date, s.scheduled_time, s.time_zone, s.workout_steps
  from jsonb_to_recordset(p_sessions) as s(title text, sport text, scheduled_date date, scheduled_time time, time_zone text, workout_steps jsonb);
  return plan_id;
end;
$$;
revoke all on function public.import_training_plan(text, jsonb) from public;
grant execute on function public.import_training_plan(text, jsonb) to authenticated;
