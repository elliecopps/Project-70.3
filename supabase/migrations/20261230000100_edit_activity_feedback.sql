-- Feedback is editable independently from the immutable activity measurements
-- and the separately reviewed planned-session link.
alter table public.completed_activities
  add column reported_effort text check (reported_effort in ('easier', 'as_expected', 'harder')),
  add column reported_discomfort text check (reported_discomfort in ('none', 'mild', 'moderate', 'severe'));

create function public.update_activity_feedback(
  p_activity_id uuid,
  p_reported_fatigue text,
  p_reported_pace_target text,
  p_reported_effort text,
  p_reported_discomfort text,
  p_expected_fatigue text,
  p_expected_pace_target text,
  p_expected_effort text,
  p_expected_discomfort text
)
returns public.completed_activities
language plpgsql
security definer
set search_path = ''
as $$
declare activity public.completed_activities;
begin
  if p_reported_fatigue is not null and p_reported_fatigue not in ('usual', 'unusually_tired') then
    raise exception 'Invalid fatigue feedback' using errcode = '22023';
  end if;
  if p_reported_pace_target is not null and p_reported_pace_target not in ('met', 'missed', 'no_target') then
    raise exception 'Invalid pace feedback' using errcode = '22023';
  end if;
  if p_reported_effort is not null and p_reported_effort not in ('easier', 'as_expected', 'harder') then
    raise exception 'Invalid effort feedback' using errcode = '22023';
  end if;
  if p_reported_discomfort is not null and p_reported_discomfort not in ('none', 'mild', 'moderate', 'severe') then
    raise exception 'Invalid discomfort feedback' using errcode = '22023';
  end if;

  select * into activity
  from public.completed_activities
  where id = p_activity_id and user_id = (select auth.uid())
  for update;
  if not found then
    raise exception 'Activity not found' using errcode = 'P0002';
  end if;
  if activity.reported_fatigue is not distinct from p_reported_fatigue
     and activity.reported_pace_target is not distinct from p_reported_pace_target
     and activity.reported_effort is not distinct from p_reported_effort
     and activity.reported_discomfort is not distinct from p_reported_discomfort then
    return activity;
  end if;
  if activity.reported_fatigue is distinct from p_expected_fatigue
     or activity.reported_pace_target is distinct from p_expected_pace_target
     or activity.reported_effort is distinct from p_expected_effort
     or activity.reported_discomfort is distinct from p_expected_discomfort then
    raise exception 'Activity feedback changed; refresh before editing' using errcode = '40001';
  end if;

  update public.completed_activities
  set reported_fatigue = p_reported_fatigue,
      reported_pace_target = p_reported_pace_target,
      reported_effort = p_reported_effort,
      reported_discomfort = p_reported_discomfort
  where id = activity.id and user_id = (select auth.uid())
  returning * into activity;
  return activity;
end;
$$;

revoke all on function public.update_activity_feedback(uuid, text, text, text, text, text, text, text, text) from public, anon, service_role;
grant execute on function public.update_activity_feedback(uuid, text, text, text, text, text, text, text, text) to authenticated;
