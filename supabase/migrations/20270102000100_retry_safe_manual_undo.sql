-- Existing schedule history predates source attribution and remains readable,
-- but cannot be safely classified as an undoable manual move.
alter table public.planned_session_changes
  add column change_order bigint generated always as identity,
  add column change_source text not null default 'legacy'
    check (change_source in ('legacy', 'manual', 'undo')),
  add column reverses_change_id uuid
    references public.planned_session_changes (id) on delete cascade;

create index planned_session_changes_latest_idx
  on public.planned_session_changes (user_id, planned_session_id, change_order desc);

-- Manual calendar moves continue to use the established history writer, now
-- with explicit provenance. Proposal approvals remain legacy/ambiguous and
-- therefore cannot be accidentally undone by the manual control.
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
  if not found then raise exception 'Planned session not found' using errcode = 'P0002'; end if;
  if char_length(p_time_zone) not between 1 and 100 then
    raise exception 'Time zone is required' using errcode = '22023';
  end if;

  if current_session.scheduled_date = p_scheduled_date
    and current_session.scheduled_time is not distinct from p_scheduled_time
    and current_session.time_zone = p_time_zone then
    return current_session;
  end if;

  insert into public.planned_session_changes (
    user_id, planned_session_id, previous_date, previous_time, previous_time_zone,
    new_date, new_time, new_time_zone, change_source
  ) values (
    (select auth.uid()), current_session.id, current_session.scheduled_date,
    current_session.scheduled_time, current_session.time_zone,
    p_scheduled_date, p_scheduled_time, p_time_zone, 'manual'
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

-- The former one-argument operation guessed the most recent audit row and
-- could undo the same move again after a lost response. Remove that API.
drop function public.undo_session_move(uuid);

create function public.undo_session_move(
  p_session_id uuid,
  p_change_id uuid,
  p_expected_date date,
  p_expected_time time without time zone,
  p_expected_time_zone text
)
returns public.planned_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_session public.planned_sessions;
  latest_change public.planned_session_changes;
  target_change public.planned_session_changes;
  updated_session public.planned_sessions;
begin
  select * into current_session
  from public.planned_sessions
  where id = p_session_id and user_id = (select auth.uid())
  for update;
  if not found then raise exception 'Planned session not found' using errcode = 'P0002'; end if;

  select * into latest_change
  from public.planned_session_changes
  where planned_session_id = p_session_id and user_id = (select auth.uid())
  order by change_order desc limit 1;
  if not found then raise exception 'No schedule change to undo' using errcode = 'P0002'; end if;

  -- Idempotent replay: only replay the undo linked to this exact move, and
  -- only while that undo remains the latest audit event and schedule.
  if latest_change.change_source = 'undo'
    and latest_change.reverses_change_id = p_change_id
    and latest_change.previous_date is not distinct from p_expected_date
    and latest_change.previous_time is not distinct from p_expected_time
    and latest_change.previous_time_zone is not distinct from p_expected_time_zone
    and current_session.scheduled_date = latest_change.new_date
    and current_session.scheduled_time is not distinct from latest_change.new_time
    and current_session.time_zone = latest_change.new_time_zone then
    return current_session;
  end if;

  if latest_change.id is distinct from p_change_id
    or latest_change.change_source <> 'manual' then
    raise exception 'Schedule changed since this undo was opened. Refresh and review it.'
      using errcode = '40001';
  end if;
  target_change := latest_change;
  if current_session.scheduled_date is distinct from p_expected_date
    or current_session.scheduled_time is distinct from p_expected_time
    or current_session.time_zone is distinct from p_expected_time_zone
    or current_session.scheduled_date is distinct from target_change.new_date
    or current_session.scheduled_time is distinct from target_change.new_time
    or current_session.time_zone is distinct from target_change.new_time_zone then
    raise exception 'Schedule changed since this undo was opened. Refresh and review it.'
      using errcode = '40001';
  end if;

  update public.planned_sessions
  set scheduled_date = target_change.previous_date,
      scheduled_time = target_change.previous_time,
      time_zone = target_change.previous_time_zone
  where id = current_session.id and user_id = (select auth.uid())
  returning * into updated_session;
  insert into public.planned_session_changes (
    user_id, planned_session_id, previous_date, previous_time, previous_time_zone,
    new_date, new_time, new_time_zone, change_source, reverses_change_id
  ) values (
    (select auth.uid()), current_session.id, current_session.scheduled_date,
    current_session.scheduled_time, current_session.time_zone,
    updated_session.scheduled_date, updated_session.scheduled_time,
    updated_session.time_zone, 'undo', target_change.id
  );
  return updated_session;
end;
$$;

revoke all on function public.undo_session_move(uuid, uuid, date, time without time zone, text) from public, anon, service_role;
grant execute on function public.undo_session_move(uuid, uuid, date, time without time zone, text) to authenticated;
