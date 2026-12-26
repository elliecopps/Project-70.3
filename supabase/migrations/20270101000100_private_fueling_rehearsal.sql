create table public.fueling_rehearsals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 100)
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
