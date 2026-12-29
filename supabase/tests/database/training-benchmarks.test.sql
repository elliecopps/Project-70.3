begin;
select plan(16);
insert into auth.users (id, email) values
  ('93000000-0000-4000-8000-000000000001', 'benchmark-a@example.test'),
  ('93000000-0000-4000-8000-000000000002', 'benchmark-b@example.test');
select set_config('test.benchmark_date', to_char(now() at time zone 'UTC' - interval '1 day', 'YYYY-MM-DD'), true);
set local role authenticated;
select set_config('request.jwt.claim.sub','93000000-0000-4000-8000-000000000001',true);

select is((to_jsonb(public.save_training_benchmark(
  '94000000-0000-4000-8000-000000000001',
  jsonb_build_object('kind','run','observedOn',current_setting('test.benchmark_date'),'distanceMeters',5000,'elapsedSeconds',1500),
  '93000000-0000-4000-8000-000000000001'
))->>'kind'), 'run', 'owner saves a run benchmark');
select is((select count(*) from public.training_benchmarks), 1::bigint, 'one immutable history row is created');
select is((to_jsonb(public.save_training_benchmark(
  '94000000-0000-4000-8000-000000000001',
  jsonb_build_object('kind','run','observedOn',current_setting('test.benchmark_date'),'distanceMeters',5000,'elapsedSeconds',1500),
  '93000000-0000-4000-8000-000000000001'
))->>'id'), (select id::text from public.training_benchmarks limit 1), 'same request retry returns the original row');
select is((select count(*) from public.training_benchmarks), 1::bigint, 'retry does not duplicate history');
select throws_ok(format($q$select public.save_training_benchmark('94000000-0000-4000-8000-000000000001',jsonb_build_object('kind','run','observedOn',%L,'distanceMeters',4000,'elapsedSeconds',1200),'93000000-0000-4000-8000-000000000001')$q$, current_setting('test.benchmark_date')),
  '22023', null, 'reusing a request ID with different data is rejected');
select is((to_jsonb(public.save_training_benchmark(
  '94000000-0000-4000-8000-000000000002',
  jsonb_build_object('kind','swim','observedOn',current_setting('test.benchmark_date'),'distanceMeters',1500,'elapsedSeconds',1800,'poolLengthMeters',25),
  '93000000-0000-4000-8000-000000000001'
))->>'kind'), 'swim', 'owner can save a swim measurement with pool length');
select is((to_jsonb(public.save_training_benchmark(
  '94000000-0000-4000-8000-000000000003',
  jsonb_build_object('kind','bike','observedOn',current_setting('test.benchmark_date'),'ftpWatts',220),
  '93000000-0000-4000-8000-000000000001'
))->>'ftp_watts'), '220', 'owner can save tested FTP');
select throws_ok(format($q$select public.save_training_benchmark('94000000-0000-4000-8000-000000000004',jsonb_build_object('kind','swim','observedOn',%L,'distanceMeters',1500,'elapsedSeconds',1800,'poolLengthMeters',33),'93000000-0000-4000-8000-000000000001')$q$, current_setting('test.benchmark_date')),
  '22023', null, 'invalid pool length is rejected');
select throws_ok(format($q$select public.save_training_benchmark('94000000-0000-4000-8000-000000000005',jsonb_build_object('kind','run','observedOn',%L,'distanceMeters',0,'elapsedSeconds',1500),'93000000-0000-4000-8000-000000000001')$q$, current_setting('test.benchmark_date')),
  '22023', null, 'invalid distance is rejected');
select throws_ok(format($q$select public.save_training_benchmark('94000000-0000-4000-8000-000000000006', jsonb_build_object('kind','bike','observedOn',to_char(now() at time zone 'UTC' + interval '1 day','YYYY-MM-DD'),'ftpWatts',200),'93000000-0000-4000-8000-000000000001')$q$),
  '22023', null, 'future date in athlete timezone is rejected');
reset role;
select throws_ok($$
  insert into public.training_benchmarks(user_id, request_id, observed_on, kind, distance_meters, elapsed_seconds)
  values ('93000000-0000-4000-8000-000000000001','94000000-0000-4000-8000-000000000010',current_date,'swim',400,480)
$$, '23514', null, 'the table requires a pool length for a swim even under a privileged write');
insert into public.athlete_profiles(user_id,time_zone)
values ('93000000-0000-4000-8000-000000000001','Pacific/Pago_Pago')
on conflict (user_id) do update set time_zone = excluded.time_zone;
insert into public.training_benchmarks(user_id,request_id,observed_on,kind,ftp_watts)
values ('93000000-0000-4000-8000-000000000001','94000000-0000-4000-8000-000000000009',current_date + 1,'bike',200);
set local role authenticated;
select is((to_jsonb(public.save_training_benchmark(
  '94000000-0000-4000-8000-000000000009',
  jsonb_build_object('kind','bike','observedOn',(current_date + 1)::text,'ftpWatts',200),
  '93000000-0000-4000-8000-000000000001'
))->>'ftp_watts'), '200', 'exact retry remains idempotent if timezone later makes its date future');
select throws_ok(format($q$select public.save_training_benchmark('94000000-0000-4000-8000-000000000008', jsonb_build_object('kind','bike','observedOn',current_setting('test.benchmark_date'),'ftpWatts',200),'93000000-0000-4000-8000-000000000002')$q$),
  '42501', null, 'save request for a different captured owner is rejected');
select throws_ok($$insert into public.training_benchmarks(user_id,request_id,observed_on,kind,distance_meters,elapsed_seconds) values ('93000000-0000-4000-8000-000000000001','94000000-0000-4000-8000-000000000007','2027-01-05','run',5000,1500)$$,
  '42501', null, 'direct inserts are revoked');
select throws_ok($$update public.training_benchmarks set elapsed_seconds = 1400$$,
  '42501', null, 'history cannot be updated directly');
select set_config('request.jwt.claim.sub','93000000-0000-4000-8000-000000000002',true);
select is((select count(*) from public.training_benchmarks), 0::bigint, 'another athlete cannot read benchmark history');
select * from finish();
rollback;
