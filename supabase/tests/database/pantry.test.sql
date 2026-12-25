begin;
select plan(13);

insert into auth.users (id, email)
values
  ('71000000-0000-4000-8000-000000000001', 'pantry-a@example.test'),
  ('72000000-0000-4000-8000-000000000002', 'pantry-b@example.test');

set local role authenticated;
select set_config('request.jwt.claim.sub', '71000000-0000-4000-8000-000000000001', true);
insert into public.pantry_items (user_id, name, quantity_text, storage_location, use_by_date)
values ('71000000-0000-4000-8000-000000000001', 'Oats', 'half a bag', 'pantry', null);
select is((select count(*) from public.pantry_items), 1::bigint, 'owner can read own item with no package date');
select set_config('pantry_test.first_item_id', (select id::text from public.pantry_items limit 1), true);
select is((select quantity_text from public.pantry_items limit 1), 'half a bag', 'owner quantity text is retained');
update public.pantry_items set name = 'Rolled oats', use_by_date = '2027-01-15' where name = 'Oats';
select is((select name from public.pantry_items limit 1), 'Rolled oats', 'owner can edit own item');
select is((select use_by_date from public.pantry_items limit 1), '2027-01-15'::date, 'package date is retained');
select throws_ok(
  $$update public.pantry_items set updated_at = '2000-01-01T00:00:00Z' where name = 'Rolled oats'$$,
  '42501', null, 'athlete cannot mutate server-managed timestamps'
);

select set_config('request.jwt.claim.sub', '72000000-0000-4000-8000-000000000002', true);
select is((select count(*) from public.pantry_items), 0::bigint, 'second athlete cannot read first athlete inventory');
insert into public.pantry_items (user_id, name, storage_location)
values ('72000000-0000-4000-8000-000000000002', 'Rice', 'pantry');
select is((select count(*) from public.pantry_items), 1::bigint, 'second athlete sees only own inventory');
select throws_ok(
  $$insert into public.pantry_items (user_id, name, storage_location) values ('71000000-0000-4000-8000-000000000001', 'Forged', 'pantry')$$,
  '42501', null, 'second athlete cannot create an item for first athlete'
);
select is((select count(*) from public.pantry_items where name = 'Forged'), 0::bigint, 'forged item is not visible');
with changed as (
  update public.pantry_items set name = 'Stolen edit'
  where id = current_setting('pantry_test.first_item_id')::uuid
  returning id
)
select is((select count(*) from changed), 0::bigint, 'second athlete cannot update first athlete item');
with removed as (
  delete from public.pantry_items
  where id = current_setting('pantry_test.first_item_id')::uuid
  returning id
)
select is((select count(*) from removed), 0::bigint, 'second athlete cannot delete first athlete item');
select set_config('request.jwt.claim.sub', '71000000-0000-4000-8000-000000000001', true);
select is((select count(*) from public.pantry_items where name = 'Rolled oats'), 1::bigint, 'first athlete item survives second athlete mutation attempts');
delete from public.pantry_items where name = 'Rolled oats';
select is((select count(*) from public.pantry_items), 0::bigint, 'owner can delete own item');
select * from finish();
rollback;
