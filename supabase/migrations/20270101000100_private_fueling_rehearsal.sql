create function private.is_valid_fueling_items(items jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  entry jsonb;
  seen_ids text[] := array[]::text[];
begin
  if items is null
    or jsonb_typeof(items) <> 'array'
    or jsonb_array_length(items) > 100 then
    return false;
  end if;
  for entry in select value from jsonb_array_elements(items) as rows(value) loop
    if jsonb_typeof(entry) <> 'object'
      or (select count(*) from jsonb_object_keys(entry)) <> 9
      or not (entry ?& array[
        'id', 'product', 'segment', 'labelGrams', 'labelSource',
        'plannedTime', 'plannedServings', 'actualTime', 'consumedServings'
      ])
      or jsonb_typeof(entry->'id') <> 'string'
      or length(entry->>'id') not between 1 and 100
      or entry->>'id' = any(seen_ids)
      or jsonb_typeof(entry->'product') <> 'string'
      or length(entry->>'product') not between 1 and 200
      or jsonb_typeof(entry->'segment') <> 'string'
      or entry->>'segment' not in ('bike', 'transition', 'run', 'recovery')
      or jsonb_typeof(entry->'labelGrams') <> 'string'
      or length(entry->>'labelGrams') > 40
      or jsonb_typeof(entry->'labelSource') <> 'string'
      or length(entry->>'labelSource') > 200
      or jsonb_typeof(entry->'plannedTime') <> 'string'
      or length(entry->>'plannedTime') > 40
      or jsonb_typeof(entry->'plannedServings') <> 'string'
      or length(entry->>'plannedServings') > 40
      or jsonb_typeof(entry->'actualTime') <> 'string'
      or length(entry->>'actualTime') > 40
      or jsonb_typeof(entry->'consumedServings') <> 'string'
      or length(entry->>'consumedServings') > 40 then
      return false;
    end if;
    seen_ids := array_append(seen_ids, entry->>'id');
  end loop;
  return true;
end;
$$;

create table public.fueling_rehearsals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (private.is_valid_fueling_items(items))
);

create trigger fueling_rehearsals_set_updated_at
  before update on public.fueling_rehearsals
  for each row execute function private.set_updated_at();

alter table public.fueling_rehearsals enable row level security;
create policy "athletes manage own fueling rehearsal"
  on public.fueling_rehearsals for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.fueling_rehearsals from anon, authenticated;
grant select, insert (user_id, items), update (items) on public.fueling_rehearsals to authenticated;
