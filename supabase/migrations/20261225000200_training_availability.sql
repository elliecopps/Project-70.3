create table public.training_availability (
  user_id uuid primary key references auth.users(id) on delete cascade,
  pool_weekdays smallint[] check (
    cardinality(pool_weekdays) <= 7
    and array_position(pool_weekdays, null) is null
    and pool_weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]
  ),
  work_trip_pool_access boolean,
  work_trip_bike_access boolean,
  share_with_coach boolean not null default false,
  updated_at timestamptz not null default now()
);
create trigger training_availability_set_updated_at
  before update on public.training_availability
  for each row execute function private.set_updated_at();

create table public.work_trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  starts_on date not null,
  ends_on date not null,
  pool_access boolean,
  bike_access boolean,
  created_at timestamptz not null default now(),
  check (ends_on between starts_on and starts_on + 365),
  unique (user_id, starts_on, ends_on)
);
create index work_trips_owner_end_idx on public.work_trips (user_id, ends_on);

alter table public.training_availability enable row level security;
alter table public.work_trips enable row level security;

create policy "athletes manage their availability settings"
  on public.training_availability for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "athletes manage their work trips"
  on public.work_trips for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.training_availability, public.work_trips from anon, authenticated;
grant select on public.training_availability, public.work_trips to authenticated;
grant insert (user_id, pool_weekdays, work_trip_pool_access, work_trip_bike_access, share_with_coach) on public.training_availability to authenticated;
grant update (user_id, pool_weekdays, work_trip_pool_access, work_trip_bike_access, share_with_coach) on public.training_availability to authenticated;
grant insert (user_id, starts_on, ends_on, pool_access, bike_access) on public.work_trips to authenticated;
grant delete on public.work_trips to authenticated;
