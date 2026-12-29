create table public.training_benchmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  observed_on date not null,
  kind text not null check (kind in ('run','swim','bike')),
  distance_meters integer,
  elapsed_seconds integer,
  pool_length_meters integer,
  ftp_watts integer,
  created_at timestamptz not null default now(),
  unique (user_id, request_id),
  constraint training_benchmarks_values check (
    (kind = 'run' and distance_meters is not null and elapsed_seconds is not null
      and distance_meters between 400 and 100000 and elapsed_seconds between 60 and 86400
      and pool_length_meters is null and ftp_watts is null)
    or (kind = 'swim' and distance_meters is not null and elapsed_seconds is not null
      and distance_meters between 100 and 20000 and elapsed_seconds between 30 and 43200
      and pool_length_meters is not null and pool_length_meters in (25,50)
      and distance_meters % pool_length_meters = 0 and ftp_watts is null)
    or (kind = 'bike' and distance_meters is null and elapsed_seconds is null
      and pool_length_meters is null and ftp_watts is not null and ftp_watts between 30 and 2000)
  )
);
create index training_benchmarks_owner_kind_date_idx
  on public.training_benchmarks(user_id, kind, observed_on desc, created_at desc);
alter table public.training_benchmarks enable row level security;
create policy "athletes read own benchmarks" on public.training_benchmarks
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.training_benchmarks from anon, authenticated;
grant select on public.training_benchmarks to authenticated;

create or replace function public.save_training_benchmark(p_request_id uuid, p_benchmark jsonb, p_expected_owner uuid)
returns public.training_benchmarks
language plpgsql security definer set search_path = '' as $$
declare
  athlete uuid := auth.uid();
  kind_value text;
  observed_value date;
  distance_value integer;
  elapsed_value integer;
  pool_value integer;
  ftp_value integer;
  existing public.training_benchmarks;
  saved public.training_benchmarks;
  athlete_zone text;
  athlete_today date;
  expected_keys text[];
  metric_value numeric;
begin
  if athlete is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_expected_owner is distinct from athlete then
    raise exception 'Authenticated account changed' using errcode = '42501';
  end if;
  if p_request_id is null or jsonb_typeof(p_benchmark) is distinct from 'object' then
    raise exception 'Invalid benchmark request' using errcode = '22023';
  end if;
  kind_value := p_benchmark->>'kind';
  expected_keys := case kind_value
    when 'run' then array['distanceMeters','elapsedSeconds','kind','observedOn']
    when 'swim' then array['distanceMeters','elapsedSeconds','kind','observedOn','poolLengthMeters']
    when 'bike' then array['ftpWatts','kind','observedOn']
    else null end;
  if expected_keys is null or
    (select array_agg(k order by k) from jsonb_object_keys(p_benchmark) k) is distinct from expected_keys then
    raise exception 'Invalid benchmark shape' using errcode = '22023';
  end if;
  if jsonb_typeof(p_benchmark->'observedOn') is distinct from 'string' or
     (p_benchmark->>'observedOn') !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'Invalid benchmark date' using errcode = '22023';
  end if;
  begin
    observed_value := (p_benchmark->>'observedOn')::date;
  exception when others then
    raise exception 'Invalid benchmark date' using errcode = '22023';
  end;
  if kind_value in ('run','swim') then
    if jsonb_typeof(p_benchmark->'distanceMeters') is distinct from 'number' or
       jsonb_typeof(p_benchmark->'elapsedSeconds') is distinct from 'number' or
       (p_benchmark->>'distanceMeters') !~ '^[0-9]+$' or (p_benchmark->>'elapsedSeconds') !~ '^[0-9]+$' then
      raise exception 'Benchmark metrics must be integer values' using errcode = '22023';
    end if;
    if (p_benchmark->>'distanceMeters')::numeric not between (case when kind_value = 'run' then 400 else 100 end) and (case when kind_value = 'run' then 100000 else 20000 end)
       or (p_benchmark->>'elapsedSeconds')::numeric not between (case when kind_value = 'run' then 60 else 30 end) and (case when kind_value = 'run' then 86400 else 43200 end) then
      raise exception 'Benchmark values are outside supported bounds' using errcode = '22023';
    end if;
    distance_value := (p_benchmark->>'distanceMeters')::integer;
    elapsed_value := (p_benchmark->>'elapsedSeconds')::integer;
    if kind_value = 'swim' then
      if jsonb_typeof(p_benchmark->'poolLengthMeters') is distinct from 'number' or
         (p_benchmark->>'poolLengthMeters') not in ('25','50') then
        raise exception 'Pool length must be 25 or 50 meters' using errcode = '22023';
      end if;
      pool_value := (p_benchmark->>'poolLengthMeters')::integer;
      if distance_value % pool_value <> 0 then
        raise exception 'Continuous swim distance must contain whole pool lengths' using errcode = '22023';
      end if;
    end if;
  elsif kind_value = 'bike' then
    if jsonb_typeof(p_benchmark->'ftpWatts') is distinct from 'number' or
       (p_benchmark->>'ftpWatts') !~ '^[0-9]+$' then
      raise exception 'FTP must be an integer number of watts' using errcode = '22023';
    end if;
    metric_value := (p_benchmark->>'ftpWatts')::numeric;
    if metric_value not between 30 and 2000 then
      raise exception 'FTP is outside supported bounds' using errcode = '22023';
    end if;
    ftp_value := metric_value::integer;
  end if;
  if (kind_value = 'run' and (distance_value not between 400 and 100000 or elapsed_value not between 60 and 86400)) or
     (kind_value = 'swim' and (distance_value not between 100 and 20000 or elapsed_value not between 30 and 43200)) or
     (kind_value = 'bike' and ftp_value not between 30 and 2000) then
    raise exception 'Benchmark values are outside supported bounds' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('training-benchmark:' || athlete::text || ':' || p_request_id::text, 0));
  select * into existing from public.training_benchmarks
    where user_id = athlete and request_id = p_request_id;
  if found then
    if existing.kind <> kind_value or existing.observed_on <> observed_value or
       existing.distance_meters is distinct from distance_value or
       existing.elapsed_seconds is distinct from elapsed_value or
       existing.pool_length_meters is distinct from pool_value or existing.ftp_watts is distinct from ftp_value then
      raise exception 'Request ID was already used for a different benchmark' using errcode = '22023';
    end if;
    return existing;
  end if;
  select time_zone into athlete_zone from public.athlete_profiles where user_id = athlete;
  athlete_zone := coalesce(athlete_zone, 'UTC');
  begin
    athlete_today := (now() at time zone athlete_zone)::date;
  exception when invalid_parameter_value then
    raise exception 'Athlete timezone is invalid' using errcode = '22023';
  end;
  if observed_value > athlete_today then
    raise exception 'Benchmark date cannot be in the future' using errcode = '22023';
  end if;
  insert into public.training_benchmarks(user_id,request_id,observed_on,kind,distance_meters,elapsed_seconds,pool_length_meters,ftp_watts)
  values (athlete,p_request_id,observed_value,kind_value,distance_value,elapsed_value,pool_value,ftp_value)
  returning * into saved;
  return saved;
end;
$$;
revoke all on function public.save_training_benchmark(uuid,jsonb,uuid) from public, anon;
grant execute on function public.save_training_benchmark(uuid,jsonb,uuid) to authenticated;

-- History rows are immutable. The RPC is the only authenticated write path.
