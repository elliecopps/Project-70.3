begin;
select plan(8);

insert into auth.users (id, email) values
  ('40000000-0000-4000-8000-000000000001', 'availability-a@example.test'),
  ('40000000-0000-4000-8000-000000000002', 'availability-b@example.test');
set local role authenticated;
select set_config('request.jwt.claim.sub', '40000000-0000-4000-8000-000000000001', true);

insert into public.training_availability (user_id, pool_weekdays, work_trip_pool_access, work_trip_bike_access)
values ('40000000-0000-4000-8000-000000000001', array[1,6]::smallint[], false, false);
insert into public.work_trips (user_id, starts_on, ends_on, pool_access, bike_access)
values ('40000000-0000-4000-8000-000000000001', '2030-01-01', '2030-01-03', false, false);

select is((select pool_weekdays from public.training_availability), array[1,6]::smallint[], 'owner reads recurring pool days');
select is((select share_with_coach from public.training_availability), false, 'weekly coach sharing defaults off');
select is((select count(*) from public.work_trips), 1::bigint, 'owner reads confirmed trip');
select throws_ok(
  $$update public.training_availability set pool_weekdays = array[0]::smallint[]$$,
  '23514', null, 'only ISO weekday numbers are accepted'
);
select throws_ok(
  $$insert into public.work_trips(user_id, starts_on, ends_on) values ('40000000-0000-4000-8000-000000000001','2030-02-03','2030-02-01')$$,
  '23514', null, 'trip ends on or after its start'
);
select set_config('request.jwt.claim.sub', '40000000-0000-4000-8000-000000000002', true);
select is((select count(*) from public.training_availability), 0::bigint, 'other athlete cannot read defaults');
select is((select count(*) from public.work_trips), 0::bigint, 'other athlete cannot read trips');
select throws_ok(
  $$insert into public.work_trips(user_id, starts_on, ends_on) values ('40000000-0000-4000-8000-000000000001','2030-02-01','2030-02-03')$$,
  '42501', null, 'other athlete cannot create a trip for the owner'
);

select * from finish();
rollback;
