begin;
select plan(10);

insert into auth.users (id, email)
values
  ('71000000-0000-4000-8000-000000000001', 'fuel-a@example.test'),
  ('72000000-0000-4000-8000-000000000002', 'fuel-b@example.test');

set local role authenticated;
select set_config('request.jwt.claim.sub', '71000000-0000-4000-8000-000000000001', true);
insert into public.fueling_rehearsals (user_id, items) values (
  '71000000-0000-4000-8000-000000000001',
  '[{"id":"drink-1","product":"Mix","segment":"bike","labelGrams":"20","labelSource":"package","plannedServings":"2","plannedTime":"30","actualTime":"","consumedServings":""}]'
);
select is((select count(*) from public.fueling_rehearsals), 1::bigint, 'owner can read private rehearsal');
select is((select items->0->>'labelGrams' from public.fueling_rehearsals), '20', 'raw field text is retained');
select throws_ok(
  $$insert into public.fueling_rehearsals (user_id, items) values ('71000000-0000-4000-8000-000000000001', '[1]')$$,
  '23514', null, 'item must be a structured object'
);
select throws_ok(
  $$insert into public.fueling_rehearsals (user_id, items) values ('71000000-0000-4000-8000-000000000001', '[{"id":"x","product":"Mix"}]')$$,
  '23514', null, 'item must include all expected string fields'
);
select set_config('fueling_test.id', (select id::text from public.fueling_rehearsals), true);
update public.fueling_rehearsals set items = '[]' where user_id = '71000000-0000-4000-8000-000000000001';
select is((select jsonb_array_length(items) from public.fueling_rehearsals), 0, 'owner can update own rehearsal');

select set_config('request.jwt.claim.sub', '72000000-0000-4000-8000-000000000002', true);
select is((select count(*) from public.fueling_rehearsals), 0::bigint, 'second athlete cannot read first rehearsal');
select throws_ok(
  $$insert into public.fueling_rehearsals (user_id, items) values ('71000000-0000-4000-8000-000000000001', '[]')$$,
  '42501', null, 'second athlete cannot forge rehearsal owner'
);
with changed as (
  update public.fueling_rehearsals set items = '[]'
  where id = current_setting('fueling_test.id')::uuid returning id
)
select is((select count(*) from changed), 0::bigint, 'second athlete cannot update first rehearsal');
insert into public.fueling_rehearsals (user_id, items)
values ('72000000-0000-4000-8000-000000000002', '[]');
select is((select count(*) from public.fueling_rehearsals), 1::bigint, 'second athlete can create own rehearsal');
select throws_ok(
  $$insert into public.fueling_rehearsals (user_id, items) values ('72000000-0000-4000-8000-000000000002', '[]')$$,
  '23505', null, 'one rehearsal per athlete'
);
select * from finish();
rollback;
