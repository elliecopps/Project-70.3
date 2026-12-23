-- M1 records at most one manual completion per planned workout.
create unique index completed_activities_one_per_session on public.completed_activities(user_id, planned_session_id) where planned_session_id is not null;

create function public.undo_session_move(p_session_id uuid)
returns public.planned_sessions
language plpgsql
security definer
set search_path = ''
as $$
declare
  session public.planned_sessions;
  change public.planned_session_changes;
begin
  select * into session from public.planned_sessions where id = p_session_id and user_id = auth.uid() for update;
  if not found then raise exception 'Session not found' using errcode = 'P0002'; end if;
  select * into change from public.planned_session_changes where planned_session_id = p_session_id and user_id = auth.uid() order by changed_at desc, id desc limit 1;
  if not found then raise exception 'No move to undo' using errcode = 'P0002'; end if;
  return public.reschedule_planned_session(p_session_id, change.previous_date, change.previous_time, change.previous_time_zone);
end;
$$;
revoke all on function public.undo_session_move(uuid) from public;
grant execute on function public.undo_session_move(uuid) to authenticated;

-- Transaction timestamps can tie across multiple moves in one transaction.
alter table public.planned_session_changes alter column changed_at set default clock_timestamp();
