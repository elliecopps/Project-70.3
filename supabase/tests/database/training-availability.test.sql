begin;
select plan(23);

insert into auth.users (id, email) values
  ('40000000-0000-4000-8000-000000000001', 'availability-a@example.test'),
  ('40000000-0000-4000-8000-000000000002', 'availability-b@example.test');
set local role authenticated;
select set_config('request.jwt.claim.sub', '40000000-0000-4000-8000-000000000001', true);

insert into public.training_availability (user_id, pool_weekdays, work_trip_pool_access, work_trip_bike_access, hard_workout_spacing_days, protected_rest_weekdays)
values ('40000000-0000-4000-8000-000000000001', array[1,6]::smallint[], false, false, 0, array[7]::smallint[]);
insert into public.work_trips (user_id, starts_on, ends_on, pool_access, bike_access)
values ('40000000-0000-4000-8000-000000000001', '2030-01-01', '2030-01-03', false, false);

select is((select pool_weekdays from public.training_availability), array[1,6]::smallint[], 'owner reads recurring pool days');
select is((select share_with_coach from public.training_availability), false, 'weekly coach sharing defaults off');
select is((select hard_workout_spacing_days from public.training_availability), 0::smallint, 'zero full days remains distinct from unknown');
select is((select protected_rest_weekdays from public.training_availability), array[7]::smallint[], 'owner reads confirmed protected rest weekdays');
select is((select weekly_training_minutes from public.training_availability), null::smallint[], 'weekly time is unknown until the athlete records it');
select is((select count(*) from public.work_trips), 1::bigint, 'owner reads confirmed trip');
update public.training_availability
set weekly_training_minutes = array[0, 7, null, 30, 60, 120, 1440]::smallint[];
select is((select weekly_training_minutes from public.training_availability), array[0, 7, null, 30, 60, 120, 1440]::smallint[], 'seven Monday through Sunday values preserve zero, null and the cap');
update public.training_availability set share_with_coach = true;
select is((select weekly_training_minutes from public.training_availability), array[0, 7, null, 30, 60, 120, 1440]::smallint[], 'ordinary availability updates preserve weekly training time');
update public.training_availability set share_with_coach = false;
select throws_ok(
  $$update public.training_availability set weekly_training_minutes = array[1,2,3,4,5,6]::smallint[]$$,
  '23514', null, 'weekly training time requires seven weekday slots'
);
select throws_ok(
  $$update public.training_availability set weekly_training_minutes = '{}'::smallint[]$$,
  '23514', null, 'empty arrays are not treated as seven unknown days'
);
select throws_ok(
  $$update public.training_availability set weekly_training_minutes = array[1,2,3,4,5,6,1441]::smallint[]$$,
  '23514', null, 'daily training time is capped at 1440 minutes'
);
select throws_ok(
  $$update public.training_availability set pool_weekdays = array[0]::smallint[]$$,
  '23514', null, 'only ISO weekday numbers are accepted'
);
select throws_ok(
  $$update public.training_availability set hard_workout_spacing_days = 7$$,
  '23514', null, 'hard workout spacing is bounded to six days'
);
select throws_ok(
  $$insert into public.work_trips(user_id, starts_on, ends_on) values ('40000000-0000-4000-8000-000000000001','2030-02-03','2030-02-01')$$,
  '23514', null, 'trip ends on or after its start'
);
select throws_ok(
  $$insert into public.training_availability (user_id, share_with_coach) values ('40000000-0000-4000-8000-000000000001', true)$$,
  '23505', null, 'a stale first save cannot replace existing privacy settings'
);
with stale_write as (
  update public.training_availability
  set hard_workout_spacing_days = 2, share_with_coach = true
  where user_id = '40000000-0000-4000-8000-000000000001'
    and updated_at = now() - interval '1 second'
  returning updated_at
)
select is((select count(*) from stale_write), 0::bigint, 'a stale settings revision matches no writable row');
select is((select share_with_coach from public.training_availability), false, 'stale saves leave coach sharing off');
select is((select weekly_training_minutes from public.training_availability), array[0, 7, null, 30, 60, 120, 1440]::smallint[], 'stale ordinary settings saves leave training time intact');
select set_config('request.jwt.claim.sub', '40000000-0000-4000-8000-000000000002', true);
select is((select count(*) from public.training_availability), 0::bigint, 'other athlete cannot read defaults');
select is((select count(*) from public.training_availability where weekly_training_minutes is not null), 0::bigint, 'other athlete cannot read weekly training time');
with other_athlete_write as (
  update public.training_availability
  set weekly_training_minutes = null
  where user_id = '40000000-0000-4000-8000-000000000001'
  returning user_id
)
select is((select count(*) from other_athlete_write), 0::bigint, 'other athlete cannot clear weekly training time for the owner');
select is((select count(*) from public.work_trips), 0::bigint, 'other athlete cannot read trips');
select throws_ok(
  $$insert into public.work_trips(user_id, starts_on, ends_on) values ('40000000-0000-4000-8000-000000000001','2030-02-01','2030-02-03')$$,
  '42501', null, 'other athlete cannot create a trip for the owner'
);

select * from finish();
rollback;
