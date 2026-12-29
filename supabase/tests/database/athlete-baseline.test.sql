begin;
select plan(18);
insert into auth.users (id, email) values
  ('81000000-0000-4000-8000-000000000001', 'baseline-a@example.test'),
  ('81000000-0000-4000-8000-000000000002', 'baseline-b@example.test');
insert into public.training_plans (id,user_id,name,status) values
  ('82000000-0000-4000-8000-000000000001','81000000-0000-4000-8000-000000000001','A active','active'),
  ('82000000-0000-4000-8000-000000000002','81000000-0000-4000-8000-000000000001','A archived','archived'),
  ('82000000-0000-4000-8000-000000000003','81000000-0000-4000-8000-000000000002','B active','active');
insert into public.training_plan_positions(training_plan_id,user_id,phase,anchor_date,anchor_week_number)
values ('82000000-0000-4000-8000-000000000001','81000000-0000-4000-8000-000000000001','build','2027-01-04',8);
set local role authenticated;
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000001',true);
select is((public.save_athlete_baseline(
  '{"source":"existing_plan","planId":"82000000-0000-4000-8000-000000000001","discipline":"triathlon","event":"tri_70_3","experience":"experienced","recentTraining":{"bike":{"sessions":5,"minutes":600,"distanceMeters":200000,"longestMinutes":180}},"authoringSports":["swim","bike","run"]}', null)->>'revision')::int, 1, 'owner confirms active plan baseline and 200 km bike week');
select is((select revision from public.athlete_baselines), 1, 'baseline starts at revision one');
select is((select payload->>'planId' from public.athlete_baselines), '82000000-0000-4000-8000-000000000001', 'plan reference is stored');
select is((public.save_athlete_baseline(
  '{"source":"existing_plan","planId":"82000000-0000-4000-8000-000000000001","discipline":"triathlon","event":"tri_70_3","experience":"experienced","recentTraining":{"bike":{"sessions":5,"minutes":600,"distanceMeters":200000,"longestMinutes":180}},"authoringSports":["swim","bike","run"]}', null)->>'revision')::int, 1, 'exact network retry returns the previously saved revision');
select is((public.save_athlete_baseline(
  '{"source":"guided","planId":null,"discipline":"running","event":"run_5k","experience":null,"recentTraining":{"run":{"sessions":0}},"authoringSports":[]}', 1)->>'revision')::int, 2, 'the current revision allows a guided edit');
select is((public.save_athlete_baseline(
  '{"source":"guided","planId":null,"discipline":"running","event":"run_5k","experience":null,"recentTraining":{"run":{"sessions":0}},"authoringSports":[]}', 1)->>'revision')::int, 2, 'exact edit retry returns revision two');
select throws_ok($$select public.save_athlete_baseline('{}',2)$$, '22023', null, 'empty JSON object is rejected');
select is((select payload->'recentTraining'->'run'->>'sessions' from public.athlete_baselines), '0', 'known zero remains distinct from absent fields');
select is((select phase || ':' || anchor_week_number from public.training_plan_positions), 'build:8', 'baseline creation and edit preserve the imported plan position');
select throws_ok($$select public.save_athlete_baseline('{"source":"guided","planId":null,"discipline":"running","event":"run_5k","experience":null,"recentTraining":{},"authoringSports":[]}',1)$$, '40001', null, 'stale differing save conflicts');
select throws_ok($$select public.save_athlete_baseline('{"source":"existing_plan","planId":"82000000-0000-4000-8000-000000000002","discipline":"running","event":"run_5k","experience":null,"recentTraining":{},"authoringSports":[]}',2)$$, '23503', null, 'archived selected plan must be reselected');
select throws_ok($$select public.save_athlete_baseline('{"source":"existing_plan","planId":"82000000-0000-4000-8000-000000000003","discipline":"running","event":"run_5k","experience":null,"recentTraining":{},"authoringSports":[]}',2)$$, '23503', null, 'another athlete active plan is rejected');
select throws_ok($$select public.save_athlete_baseline('{"source":"guided","planId":null,"discipline":"running","event":"run_5k","experience":null,"recentTraining":{"bike":{"distanceMeters":2000001}},"authoringSports":[]}',1)$$, '22023', null, 'distance above bounds is rejected');
select throws_ok($$select public.save_athlete_baseline('{"planId":null,"discipline":"running","event":"run_5k","experience":null,"recentTraining":{},"authoringSports":[]}',1)$$, '22023', null, 'missing required source is rejected');
select throws_ok($$select public.save_athlete_baseline('{"source":null,"planId":null,"discipline":"running","event":"run_5k","experience":null,"recentTraining":{},"authoringSports":[]}',1)$$, '22023', null, 'null required source is rejected');
select throws_ok($$insert into public.athlete_baselines(user_id,payload,revision) values ('81000000-0000-4000-8000-000000000001','{}',1)$$, '42501', null, 'direct writes are revoked');
select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.athlete_baselines), 0::bigint, 'other athlete cannot read baseline');
select throws_ok($$select public.save_athlete_baseline('{"source":"guided","planId":null,"discipline":"running","event":"run_5k","experience":null,"recentTraining":{},"authoringSports":[]}',1)$$, '40001', null, 'other athlete cannot update an existing owner baseline');
select * from finish();
rollback;
