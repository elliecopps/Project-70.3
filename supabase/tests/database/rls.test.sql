begin;
select plan(16);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'm1-athlete-a@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '20000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'm1-athlete-b@example.test', '', now(), '{"provider":"email","providers":["email"]}', '{}', now(), now());

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);

insert into public.athlete_profiles (user_id, display_name, time_zone)
values ('10000000-0000-0000-0000-000000000001', 'Demo Athlete A', 'America/Chicago');
insert into public.race_goals (user_id, name, race_date, distance_label, is_primary)
values ('10000000-0000-0000-0000-000000000001', 'Demo 70.3', '2027-06-13', '70.3 miles', true);
select is((select count(*) from public.athlete_profiles), 1::bigint, 'athlete A can read their profile');
select is((select count(*) from public.athlete_profiles where user_id = '20000000-0000-0000-0000-000000000002'), 0::bigint, 'athlete A cannot read athlete B profile');
select throws_ok(
  $$insert into public.athlete_profiles (user_id, display_name) values ('20000000-0000-0000-0000-000000000002', 'Impersonated')$$,
  '42501', null, 'athlete A cannot create a profile for athlete B'
);

insert into public.training_plans (id, user_id, name, status)
values ('30000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'A demo plan', 'active');
insert into public.planned_sessions (id, user_id, training_plan_id, sport, title, scheduled_date, scheduled_time, time_zone, workout_steps)
values ('40000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003', 'swim', 'A demo swim', '2027-01-05', '07:00', 'America/Chicago', '[{"id":"warmup","distance_meters":200}]');
insert into public.completed_activities (id, user_id, planned_session_id, sport, started_at, time_zone, elapsed_seconds, distance_meters)
values ('50000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000004', 'swim', '2027-01-05T13:00:00Z', 'America/Chicago', 1800, 1000);
select is((select count(*) from public.planned_sessions), 1::bigint, 'athlete A can read their planned session');
select is((select count(*) from public.completed_activities), 1::bigint, 'athlete A can read their completed activity');

select set_config('request.jwt.claim.sub', '20000000-0000-0000-0000-000000000002', true);
insert into public.athlete_profiles (user_id, display_name)
values ('20000000-0000-0000-0000-000000000002', 'Demo Athlete B');
select is((select count(*) from public.race_goals), 0::bigint, 'athlete B cannot read athlete A race goal');
insert into public.training_plans (id, user_id, name)
values ('60000000-0000-0000-0000-000000000006', '20000000-0000-0000-0000-000000000002', 'B demo plan');
insert into public.planned_sessions (id, user_id, training_plan_id, sport, title, scheduled_date, scheduled_time, time_zone)
values ('70000000-0000-0000-0000-000000000007', '20000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000006', 'bike', 'B demo ride', '2027-01-06', '08:00', 'UTC');
select is((select count(*) from public.planned_sessions), 1::bigint, 'athlete B sees only their own planned session');
select is((select count(*) from public.completed_activities), 0::bigint, 'athlete B cannot read athlete A activity');
select throws_ok(
  $$insert into public.planned_sessions (user_id, sport, title, scheduled_date, time_zone) values ('10000000-0000-0000-0000-000000000001', 'run', 'Impersonated', '2027-01-07', 'UTC')$$,
  '42501', null, 'athlete B cannot create a planned session for athlete A'
);
select throws_ok(
  $$insert into public.completed_activities (user_id, sport, started_at, time_zone, elapsed_seconds) values ('10000000-0000-0000-0000-000000000001', 'run', now(), 'UTC', 1800)$$,
  '42501', null, 'athlete B cannot log an activity for athlete A'
);
select throws_ok(
  $$select public.reschedule_planned_session('40000000-0000-0000-0000-000000000004', '2027-01-08', '09:00', 'UTC')$$,
  'P0002', null, 'athlete B cannot reschedule athlete A session'
);
select throws_ok(
  $$update public.planned_sessions set scheduled_date = '2027-01-08' where id = '40000000-0000-0000-0000-000000000004'$$,
  '42501', null, 'athletes cannot bypass the reschedule audit'
);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
select is((select (public.reschedule_planned_session('40000000-0000-0000-0000-000000000004', '2027-01-08', '09:00', 'America/Chicago')).scheduled_date), '2027-01-08'::date, 'owner can reschedule their session');
select is((select count(*) from public.planned_session_changes), 1::bigint, 'owner reschedule writes an audit record');
select throws_ok(
  $$update public.completed_activities set notes = 'changed after completion' where id = '50000000-0000-0000-0000-000000000005'$$,
  '42501', null, 'completed activities cannot be edited'
);
select throws_ok(
  $$insert into public.planned_session_changes (user_id, planned_session_id, previous_date, previous_time_zone, new_date, new_time_zone) values ('10000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000004', '2027-01-05', 'UTC', '2027-01-09', 'UTC')$$,
  '42501', null, 'athletes cannot forge schedule history directly'
);

select * from finish();
rollback;
