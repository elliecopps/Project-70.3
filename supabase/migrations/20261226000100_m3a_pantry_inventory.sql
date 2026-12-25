create table public.pantry_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  quantity_text text check (quantity_text is null or char_length(quantity_text) <= 80),
  storage_location text not null check (storage_location in ('pantry', 'fridge', 'freezer')),
  use_by_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, id)
);
create index pantry_items_owner_name_idx on public.pantry_items (user_id, name);

create trigger pantry_items_set_updated_at
  before update on public.pantry_items
  for each row execute function private.set_updated_at();

alter table public.pantry_items enable row level security;
create policy "athletes manage own pantry items"
  on public.pantry_items for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.pantry_items from anon, authenticated;
grant select, delete on public.pantry_items to authenticated;
grant insert (user_id, name, quantity_text, storage_location, use_by_date)
  on public.pantry_items to authenticated;
grant update (name, quantity_text, storage_location, use_by_date)
  on public.pantry_items to authenticated;
