-- Athlete initiated review of an already recorded actual activity.
create function public.link_activity_to_session(p_activity_id uuid, p_session_id uuid)
returns public.completed_activities
language plpgsql security definer set search_path = ''
as $$
declare activity public.completed_activities; target public.planned_sessions;
begin
  -- This lock order matches activity inserts and proposal approval.
  select * into target from public.planned_sessions
    where id = p_session_id and user_id = (select auth.uid()) for update;
  if not found then raise exception 'Session not found' using errcode = 'P0002'; end if;
  select * into activity from public.completed_activities
    where id = p_activity_id and user_id = (select auth.uid()) for update;
  if not found then raise exception 'Activity not found' using errcode = 'P0002'; end if;
  -- A committed exact retry remains successful even if the plan later changed.
  if activity.planned_session_id = target.id then return activity; end if;
  if activity.planned_session_id is not null then raise exception 'Activity is already linked' using errcode = '55000'; end if;
  if target.status <> 'planned' then raise exception 'Session is skipped' using errcode = '55000'; end if;
  if target.sport <> activity.sport then raise exception 'Sport does not match' using errcode = '22023'; end if;
  if (activity.started_at at time zone target.time_zone)::date <> target.scheduled_date then
    raise exception 'Activity date does not match session date' using errcode = '22023';
  end if;
  if exists (select 1 from public.completed_activities a where a.user_id = target.user_id and a.planned_session_id = target.id) then
    raise exception 'Session already has a completed activity' using errcode = '23505';
  end if;
  update public.completed_activities set planned_session_id = target.id
    where id = activity.id and user_id = activity.user_id returning * into activity;
  return activity;
end;
$$;

create function public.unlink_activity_from_session(p_activity_id uuid, p_expected_session_id uuid)
returns public.completed_activities
language plpgsql security definer set search_path = ''
as $$
declare activity public.completed_activities; target public.planned_sessions;
begin
  select * into target from public.planned_sessions
    where id = p_expected_session_id and user_id = (select auth.uid()) for update;
  if not found then raise exception 'Session not found' using errcode = 'P0002'; end if;
  select * into activity from public.completed_activities
    where id = p_activity_id and user_id = (select auth.uid()) for update;
  if not found then raise exception 'Activity not found' using errcode = 'P0002'; end if;
  if activity.planned_session_id is null then return activity; end if;
  if activity.planned_session_id <> target.id then raise exception 'Activity link changed' using errcode = '40001'; end if;
  update public.completed_activities set planned_session_id = null
    where id = activity.id and user_id = activity.user_id returning * into activity;
  return activity;
end;
$$;
revoke all on function public.link_activity_to_session(uuid,uuid), public.unlink_activity_from_session(uuid,uuid) from public, anon, service_role;
grant execute on function public.link_activity_to_session(uuid,uuid), public.unlink_activity_from_session(uuid,uuid) to authenticated;
