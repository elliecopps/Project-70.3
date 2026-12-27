create or replace function public.export_owner_training_data()
returns jsonb
language plpgsql
security invoker
stable
set search_path = ''
as $$
declare
  owner_id uuid := (select auth.uid());
  row_limit constant integer := 5000;
  byte_limit constant integer := 4194304;
  profile_data jsonb;
  goals_data jsonb;
  plans_data jsonb;
  sessions_data jsonb;
  changes_data jsonb;
  activities_data jsonb;
  export_data jsonb;
begin
  if owner_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if (select count(*) from (select 1 from public.athlete_profiles where user_id = owner_id limit row_limit + 1) bounded_rows)
    + (select count(*) from (select 1 from public.race_goals where user_id = owner_id limit row_limit + 1) bounded_rows)
    + (select count(*) from (select 1 from public.training_plans where user_id = owner_id limit row_limit + 1) bounded_rows)
    + (select count(*) from (select 1 from public.planned_sessions where user_id = owner_id limit row_limit + 1) bounded_rows)
    + (select count(*) from (select 1 from public.planned_session_changes where user_id = owner_id limit row_limit + 1) bounded_rows)
    + (select count(*) from (select 1 from public.completed_activities where user_id = owner_id limit row_limit + 1) bounded_rows) > row_limit then
    raise exception 'Export exceeds the supported total limit of 5000 rows' using errcode = '54000';
  end if;

  if (select coalesce(sum(octet_length(s.workout_steps::text)), 0)
      from public.planned_sessions s where s.user_id = owner_id) > byte_limit then
    raise exception 'Export exceeds the supported workout-step size limit' using errcode = '54000';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id', p.user_id, 'display_name', p.display_name, 'time_zone', p.time_zone,
    'unit_system', p.unit_system, 'pool_length_m', p.pool_length_m,
    'created_at', p.created_at, 'updated_at', p.updated_at
  )), '[]'::jsonb) into profile_data
  from public.athlete_profiles p where p.user_id = owner_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', g.id, 'name', g.name, 'race_date', g.race_date,
    'distance_label', g.distance_label, 'target_finish_seconds', g.target_finish_seconds,
    'is_primary', g.is_primary, 'created_at', g.created_at, 'updated_at', g.updated_at
  ) order by g.created_at, g.id), '[]'::jsonb) into goals_data
  from public.race_goals g where g.user_id = owner_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'name', p.name, 'starts_on', p.starts_on, 'ends_on', p.ends_on,
    'status', p.status, 'version', p.version, 'created_at', p.created_at, 'updated_at', p.updated_at
  ) order by p.created_at, p.id), '[]'::jsonb) into plans_data
  from public.training_plans p where p.user_id = owner_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id, 'training_plan_id', s.training_plan_id, 'sport', s.sport, 'title', s.title,
    'scheduled_date', s.scheduled_date, 'scheduled_time', s.scheduled_time,
    'time_zone', s.time_zone, 'status', s.status, 'workout_steps', s.workout_steps,
    'created_at', s.created_at, 'updated_at', s.updated_at
  ) order by s.scheduled_date, s.scheduled_time nulls first, s.id), '[]'::jsonb) into sessions_data
  from public.planned_sessions s where s.user_id = owner_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'planned_session_id', c.planned_session_id,
    'previous_date', c.previous_date, 'previous_time', c.previous_time,
    'previous_time_zone', c.previous_time_zone, 'new_date', c.new_date,
    'new_time', c.new_time, 'new_time_zone', c.new_time_zone, 'changed_at', c.changed_at
  ) order by c.changed_at, c.id), '[]'::jsonb) into changes_data
  from public.planned_session_changes c where c.user_id = owner_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'planned_session_id', a.planned_session_id, 'sport', a.sport,
    'started_at', a.started_at, 'time_zone', a.time_zone,
    'elapsed_seconds', a.elapsed_seconds, 'distance_meters', a.distance_meters,
    'average_heart_rate_bpm', a.average_heart_rate_bpm,
    'average_power_watts', a.average_power_watts, 'notes', a.notes,
    'reported_fatigue', a.reported_fatigue, 'reported_pace_target', a.reported_pace_target,
    'reported_effort', a.reported_effort, 'reported_discomfort', a.reported_discomfort,
    'source', a.source, 'created_at', a.created_at
  ) order by a.started_at, a.id), '[]'::jsonb) into activities_data
  from public.completed_activities a where a.user_id = owner_id;

  export_data := jsonb_build_object(
    'athlete_profiles', profile_data,
    'race_goals', goals_data,
    'training_plans', plans_data,
    'planned_sessions', sessions_data,
    'planned_session_changes', changes_data,
    'completed_activities', activities_data
  );

  if octet_length(export_data::text) > byte_limit then
    raise exception 'Export exceeds the supported 4 MiB data limit' using errcode = '54000';
  end if;

  return jsonb_build_object(
    'schema_version', 1,
    'exported_at', now(),
    'owner_user_id', owner_id,
    'scope', 'first_party_training_records',
    'data', export_data,
    'excluded', jsonb_build_array(
      'authentication credentials and tokens',
      'provider account data and raw uploaded files',
      'coaching conversations and proposals',
      'nutrition, inventory, fueling, and availability records'
    )
  );
end;
$$;

revoke all on function public.export_owner_training_data() from public, anon, service_role;
grant execute on function public.export_owner_training_data() to authenticated;
