create schema if not exists private;

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.athlete_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  time_zone text not null default 'UTC',
  unit_system text not null default 'metric' check (unit_system in ('metric', 'imperial')),
  pool_length_m smallint check (pool_length_m in (25, 50)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint athlete_profiles_display_name_length check (display_name is null or char_length(display_name) between 1 and 100),
  constraint athlete_profiles_time_zone_length check (char_length(time_zone) between 1 and 100)
);

create table public.race_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  race_date date not null,
  distance_label text not null check (char_length(distance_label) between 1 and 80),
  target_finish_seconds integer check (target_finish_seconds is null or target_finish_seconds > 0),
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id)
);
create unique index race_goals_one_primary_per_user on public.race_goals (user_id) where is_primary;

create table public.training_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  starts_on date,
  ends_on date,
  status text not null default 'draft' check (status in ('draft', 'active', 'archived')),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  constraint training_plans_date_order check (starts_on is null or ends_on is null or ends_on >= starts_on)
);

create table public.planned_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  training_plan_id uuid,
  sport text not null check (sport in ('swim', 'bike', 'run', 'strength', 'other')),
  title text not null check (char_length(title) between 1 and 160),
  scheduled_date date not null,
  scheduled_time time without time zone,
  time_zone text not null,
  status text not null default 'planned' check (status in ('planned', 'skipped')),
  workout_steps jsonb not null default '[]'::jsonb check (jsonb_typeof(workout_steps) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id),
  foreign key (user_id, training_plan_id) references public.training_plans (user_id, id) on delete set null (training_plan_id),
  constraint planned_sessions_time_zone_length check (char_length(time_zone) between 1 and 100)
);
create index planned_sessions_owner_date_idx on public.planned_sessions (user_id, scheduled_date, scheduled_time);

create table public.planned_session_changes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  planned_session_id uuid not null,
  previous_date date not null,
  previous_time time without time zone,
  previous_time_zone text not null,
  new_date date not null,
  new_time time without time zone,
  new_time_zone text not null,
  changed_at timestamptz not null default now(),
  foreign key (user_id, planned_session_id) references public.planned_sessions (user_id, id) on delete cascade
);
create index planned_session_changes_session_idx on public.planned_session_changes (user_id, planned_session_id, changed_at);

create table public.completed_activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  planned_session_id uuid,
  sport text not null check (sport in ('swim', 'bike', 'run', 'strength', 'other')),
  started_at timestamptz not null,
  time_zone text not null,
  elapsed_seconds integer not null check (elapsed_seconds > 0),
  distance_meters numeric(12, 2) check (distance_meters is null or distance_meters > 0),
  average_heart_rate_bpm smallint check (average_heart_rate_bpm is null or average_heart_rate_bpm between 25 and 250),
  average_power_watts integer check (average_power_watts is null or average_power_watts between 0 and 3000),
  notes text check (notes is null or char_length(notes) <= 2000),
  source text not null default 'manual' check (source = 'manual'),
  created_at timestamptz not null default now(),
  foreign key (user_id, planned_session_id) references public.planned_sessions (user_id, id) on delete set null (planned_session_id),
  constraint completed_activities_time_zone_length check (char_length(time_zone) between 1 and 100)
);
create index completed_activities_owner_started_idx on public.completed_activities (user_id, started_at desc);

create trigger athlete_profiles_set_updated_at before update on public.athlete_profiles for each row execute function private.set_updated_at();
create trigger race_goals_set_updated_at before update on public.race_goals for each row execute function private.set_updated_at();
create trigger training_plans_set_updated_at before update on public.training_plans for each row execute function private.set_updated_at();
create trigger planned_sessions_set_updated_at before update on public.planned_sessions for each row execute function private.set_updated_at();

alter table public.athlete_profiles enable row level security;
alter table public.race_goals enable row level security;
alter table public.training_plans enable row level security;
alter table public.planned_sessions enable row level security;
alter table public.planned_session_changes enable row level security;
alter table public.completed_activities enable row level security;

create policy "athletes manage own profile" on public.athlete_profiles for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "athletes manage own goals" on public.race_goals for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "athletes manage own plans" on public.training_plans for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "athletes manage own planned sessions" on public.planned_sessions for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "athletes read own session changes" on public.planned_session_changes for select to authenticated using (user_id = (select auth.uid()));
create policy "athletes read own activities" on public.completed_activities for select to authenticated using (user_id = (select auth.uid()));
create policy "athletes create own activities" on public.completed_activities for insert to authenticated with check (user_id = (select auth.uid()));
create policy "athletes delete own activities" on public.completed_activities for delete to authenticated using (user_id = (select auth.uid()));

create function public.reschedule_planned_session(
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
  where id = p_session_id
    and user_id = (select auth.uid())
  for update;

  if not found then
    raise exception 'Planned session not found' using errcode = 'P0002';
  end if;

  if char_length(p_time_zone) not between 1 and 100 then
    raise exception 'Time zone is required' using errcode = '22023';
  end if;

  insert into public.planned_session_changes (
    user_id, planned_session_id,
    previous_date, previous_time, previous_time_zone,
    new_date, new_time, new_time_zone
  ) values (
    (select auth.uid()), current_session.id,
    current_session.scheduled_date, current_session.scheduled_time, current_session.time_zone,
    p_scheduled_date, p_scheduled_time, p_time_zone
  );

  update public.planned_sessions
  set scheduled_date = p_scheduled_date,
      scheduled_time = p_scheduled_time,
      time_zone = p_time_zone
  where id = current_session.id
    and user_id = (select auth.uid())
  returning * into updated_session;

  return updated_session;
end;
$$;

revoke all on function public.reschedule_planned_session(uuid, date, time without time zone, text) from public;
grant execute on function public.reschedule_planned_session(uuid, date, time without time zone, text) to authenticated;

revoke all on public.athlete_profiles, public.race_goals, public.training_plans,
  public.planned_sessions, public.planned_session_changes, public.completed_activities
  from anon, authenticated;

grant select, insert, delete on public.athlete_profiles to authenticated;
grant update (display_name, time_zone, unit_system, pool_length_m) on public.athlete_profiles to authenticated;
grant select, insert, delete on public.race_goals to authenticated;
grant update (name, race_date, distance_label, target_finish_seconds, is_primary) on public.race_goals to authenticated;
grant select, insert, delete on public.training_plans to authenticated;
grant update (name, starts_on, ends_on, status) on public.training_plans to authenticated;
grant select, insert, delete on public.planned_sessions to authenticated;
grant update (training_plan_id, sport, title, status, workout_steps) on public.planned_sessions to authenticated;
grant select on public.planned_session_changes to authenticated;
grant select, insert, delete on public.completed_activities to authenticated;
