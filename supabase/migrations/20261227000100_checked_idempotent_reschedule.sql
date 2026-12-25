-- Calendar moves use an expected source schedule so a stale or retried client
-- cannot silently add duplicate history or overwrite a newer move.
create or replace function public.reschedule_planned_session(
  p_session_id uuid,
  p_scheduled_date date,
  p_scheduled_time time without time zone,
  p_time_zone text
)
returns public.planned_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_session public.planned_sessions;
  updated_session public.planned_sessions;
begin
  select * into current_session
  from public.planned_sessions
  where id = p_session_id and user_id = (select auth.uid())
  for update;

  if not found then
    raise exception 'Planned session not found' using errcode = 'P0002';
  end if;
  if char_length(p_time_zone) not between 1 and 100 then
    raise exception 'Time zone is required' using errcode = '22023';
  end if;

  -- A retry after a committed write is a read of the committed result.
  if current_session.scheduled_date = p_scheduled_date
    and current_session.scheduled_time is not distinct from p_scheduled_time
    and current_session.time_zone = p_time_zone then
    return current_session;
  end if;

  insert into public.planned_session_changes (
    user_id, planned_session_id, previous_date, previous_time, previous_time_zone,
    new_date, new_time, new_time_zone
  ) values (
    (select auth.uid()), current_session.id, current_session.scheduled_date,
    current_session.scheduled_time, current_session.time_zone,
    p_scheduled_date, p_scheduled_time, p_time_zone
  );
  update public.planned_sessions
  set scheduled_date = p_scheduled_date,
      scheduled_time = p_scheduled_time,
      time_zone = p_time_zone
  where id = current_session.id and user_id = (select auth.uid())
  returning * into updated_session;
  return updated_session;
end;
$$;

create function public.reschedule_planned_session_checked(
  p_session_id uuid,
  p_expected_date date,
  p_expected_time time without time zone,
  p_expected_time_zone text,
  p_scheduled_date date,
  p_scheduled_time time without time zone,
  p_time_zone text
)
returns public.planned_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_session public.planned_sessions;
begin
  select * into current_session
  from public.planned_sessions
  where id = p_session_id and user_id = (select auth.uid())
  for update;

  if not found then
    raise exception 'Planned session not found' using errcode = 'P0002';
  end if;
  if char_length(p_time_zone) not between 1 and 100 then
    raise exception 'Time zone is required' using errcode = '22023';
  end if;

  if current_session.scheduled_date = p_scheduled_date
    and current_session.scheduled_time is not distinct from p_scheduled_time
    and current_session.time_zone = p_time_zone then
    return current_session;
  end if;

  if current_session.scheduled_date is distinct from p_expected_date
    or current_session.scheduled_time is distinct from p_expected_time
    or current_session.time_zone is distinct from p_expected_time_zone then
    raise exception 'Workout schedule changed since it was opened. Refresh and review it before moving again.'
      using errcode = '40001';
  end if;

  -- Keep the existing RPC as the single owner of the history write. The row
  -- lock held above remains held for this transaction.
  return public.reschedule_planned_session(
    p_session_id, p_scheduled_date, p_scheduled_time, p_time_zone
  );
end;
$$;

revoke all on function public.reschedule_planned_session_checked(uuid, date, time without time zone, text, date, time without time zone, text) from public, anon, service_role;
grant execute on function public.reschedule_planned_session_checked(uuid, date, time without time zone, text, date, time without time zone, text) to authenticated;
