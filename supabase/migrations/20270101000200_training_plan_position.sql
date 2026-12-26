create table public.training_plan_positions (
  training_plan_id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  phase text not null check (phase in ('base', 'build', 'race_specific', 'taper', 'recovery')),
  anchor_date date not null check (extract(isodow from anchor_date) = 1),
  anchor_week_number integer not null check (anchor_week_number between 1 and 260),
  provenance text not null default 'athlete_confirmed' check (provenance = 'athlete_confirmed'),
  updated_at timestamptz not null default now(),
  foreign key (user_id, training_plan_id) references public.training_plans (user_id, id) on delete cascade
);

alter table public.training_plan_positions enable row level security;
create policy "athletes read own plan positions" on public.training_plan_positions
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.training_plan_positions from anon, authenticated;
grant select on public.training_plan_positions to authenticated;

create function public.save_training_plan_position(
  p_training_plan_id uuid,
  p_phase text,
  p_anchor_date date,
  p_anchor_week_number integer,
  p_expected_updated_at timestamptz
)
returns public.training_plan_positions
language plpgsql
security definer
set search_path = ''
as $$
declare
  plan public.training_plans;
  position public.training_plan_positions;
begin
  select * into plan from public.training_plans
  where id = p_training_plan_id and user_id = (select auth.uid())
  for update;
  if not found or plan.status <> 'active' then
    raise exception 'Active training plan not found' using errcode = 'P0002';
  end if;
  if p_phase is null or p_anchor_date is null or p_anchor_week_number is null
    or p_phase not in ('base', 'build', 'race_specific', 'taper', 'recovery')
    or extract(isodow from p_anchor_date) <> 1
    or p_anchor_week_number not between 1 and 260 then
    raise exception 'Invalid plan position' using errcode = '22023';
  end if;

  select * into position from public.training_plan_positions
  where training_plan_id = p_training_plan_id and user_id = (select auth.uid())
  for update;
  if found then
    if position.phase = p_phase and position.anchor_date = p_anchor_date
      and position.anchor_week_number = p_anchor_week_number then
      return position;
    end if;
    if p_expected_updated_at is null or position.updated_at is distinct from p_expected_updated_at then
      raise exception 'Plan position changed; reload before saving' using errcode = '40001';
    end if;
    update public.training_plan_positions set phase = p_phase, anchor_date = p_anchor_date,
      anchor_week_number = p_anchor_week_number, updated_at = greatest(clock_timestamp(), position.updated_at + interval '1 microsecond')
    where training_plan_id = p_training_plan_id returning * into position;
  else
    if p_expected_updated_at is not null then
      raise exception 'Plan position changed; reload before saving' using errcode = '40001';
    end if;
    insert into public.training_plan_positions (training_plan_id,user_id,phase,anchor_date,anchor_week_number)
    values (p_training_plan_id,(select auth.uid()),p_phase,p_anchor_date,p_anchor_week_number)
    returning * into position;
  end if;
  return position;
end;
$$;
revoke all on function public.save_training_plan_position(uuid,text,date,integer,timestamptz) from public, anon;
grant execute on function public.save_training_plan_position(uuid,text,date,integer,timestamptz) to authenticated;
