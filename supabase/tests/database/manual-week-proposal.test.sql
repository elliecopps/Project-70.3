begin;
select plan(17);
select set_config('test.batch_week',(date_trunc('week',current_date)::date + 7)::text,true);

insert into auth.users(id,email) values
  ('17000000-0000-4000-8000-000000000001','batch-a@example.test'),
  ('17000000-0000-4000-8000-000000000002','batch-b@example.test');
insert into public.training_plans(id,user_id,name,status) values
  ('17000000-0000-4000-8000-000000000003','17000000-0000-4000-8000-000000000001','Fictional batch plan','active'),
  ('17000000-0000-4000-8000-000000000013','17000000-0000-4000-8000-000000000002','Other fictional plan','active');
insert into public.planned_sessions(id,user_id,training_plan_id,sport,title,scheduled_date,scheduled_time,time_zone,workout_steps) values
  ('17000000-0000-4000-8000-000000000004','17000000-0000-4000-8000-000000000001','17000000-0000-4000-8000-000000000003','bike','Fictional ride one',current_setting('test.batch_week')::date,'08:00','UTC','[]'),
  ('17000000-0000-4000-8000-000000000005','17000000-0000-4000-8000-000000000001','17000000-0000-4000-8000-000000000003','run','Fictional run two',current_setting('test.batch_week')::date + 2,'08:00','UTC','[]'),
  ('17000000-0000-4000-8000-000000000014','17000000-0000-4000-8000-000000000002','17000000-0000-4000-8000-000000000013','swim','Other athlete session',current_setting('test.batch_week')::date,'08:00','UTC','[]');
select set_config('test.batch_snapshot1',(select updated_at::text from public.planned_sessions where id='17000000-0000-4000-8000-000000000004'),true);
select set_config('test.batch_snapshot2',(select updated_at::text from public.planned_sessions where id='17000000-0000-4000-8000-000000000005'),true);
select set_config('test.batch_other_snapshot',(select updated_at::text from public.planned_sessions where id='17000000-0000-4000-8000-000000000014'),true);

set local role authenticated;
select set_config('request.jwt.claim.sub','17000000-0000-4000-8000-000000000001',true);

select throws_ok($$select public.draft_manual_week_proposal('fixture-batch-null','17000000-0000-4000-8000-000000000003',1,null)$$,'22023',null,'null changes are rejected');
select throws_ok($$select public.draft_manual_week_proposal('fixture-batch-dup','17000000-0000-4000-8000-000000000003',1,
  jsonb_build_array(
    jsonb_build_object('session_id','17000000-0000-4000-8000-000000000004','expected_updated_at',current_setting('test.batch_snapshot1'),'scheduled_date',current_setting('test.batch_week')::date+1,'scheduled_time','09:00'),
    jsonb_build_object('session_id','17000000-0000-4000-8000-000000000004','expected_updated_at',current_setting('test.batch_snapshot1'),'scheduled_date',current_setting('test.batch_week')::date+2,'scheduled_time','09:00')))
  $$,'22023',null,'duplicate targets are rejected');
select throws_ok($$select public.draft_manual_week_proposal('fixture-batch-bad','17000000-0000-4000-8000-000000000003',1,
  jsonb_build_array(
    jsonb_build_object('session_id','17000000-0000-4000-8000-000000000004','expected_updated_at',current_setting('test.batch_snapshot1'),'scheduled_date',current_setting('test.batch_week')::date+1,'scheduled_time','09:00'),
    jsonb_build_object('session_id','17000000-0000-4000-8000-000000000005','expected_updated_at','2000-01-01T00:00:00Z','scheduled_date',current_setting('test.batch_week')::date+3,'scheduled_time','09:00')))
  $$,'40001',null,'a stale member rejects the whole batch');
select is((select count(*) from public.plan_proposals),0::bigint,'failed batch creates no proposal');
select set_config('test.batch_proposal',public.draft_manual_week_proposal('fixture-batch-good','17000000-0000-4000-8000-000000000003',1,
  jsonb_build_array(
    jsonb_build_object('session_id','17000000-0000-4000-8000-000000000004','expected_updated_at',current_setting('test.batch_snapshot1'),'scheduled_date',current_setting('test.batch_week')::date+1,'scheduled_time','09:00'),
    jsonb_build_object('session_id','17000000-0000-4000-8000-000000000005','expected_updated_at',current_setting('test.batch_snapshot2'),'scheduled_date',current_setting('test.batch_week')::date+3,'scheduled_time','10:00')))::text,true);
select is((select jsonb_array_length(changes) from public.plan_proposals where id=current_setting('test.batch_proposal')::uuid),2,'batch creates one proposal with both changes');
select is((select changes->0->'patch' from public.plan_proposals where id=current_setting('test.batch_proposal')::uuid),
  jsonb_build_object('scheduled_date',current_setting('test.batch_week')::date + 1),'proposal persistence strips legacy start times');
select is((select count(*) from public.plan_proposals where status='pending'),1::bigint,'batch proposal is pending');
select throws_ok($$select public.draft_manual_schedule_proposal('fixture-batch-good','17000000-0000-4000-8000-000000000003',1,
  '17000000-0000-4000-8000-000000000004',current_setting('test.batch_snapshot1')::timestamptz,
  current_setting('test.batch_week')::date+1,null)$$,
  '22023',null,'single-session requests cannot replay a whole batch receipt');
select throws_ok($$insert into public.plan_proposals(user_id,training_plan_id,week_start,base_plan_version,reason,explanation,changes)
  values ('17000000-0000-4000-8000-000000000001','17000000-0000-4000-8000-000000000003',
    current_setting('test.batch_week')::date,1,'Legacy fixture','Try a retired clock patch',
    '[{"session_id":"17000000-0000-4000-8000-000000000004","patch":{"scheduled_time":"10:00"}}]')$$,
  '22023',null,'a time-only patch cannot create a proposal');
select is(public.draft_manual_week_proposal('fixture-batch-good','17000000-0000-4000-8000-000000000003',1,
  jsonb_build_array(
    jsonb_build_object('session_id','17000000-0000-4000-8000-000000000005','expected_updated_at',current_setting('test.batch_snapshot2'),'scheduled_date',current_setting('test.batch_week')::date+3,'scheduled_time','10:00'),
    jsonb_build_object('session_id','17000000-0000-4000-8000-000000000004','expected_updated_at',current_setting('test.batch_snapshot1'),'scheduled_date',current_setting('test.batch_week')::date+1,'scheduled_time','09:00'))),current_setting('test.batch_proposal')::uuid,'reordered replay returns original receipt');
select throws_ok($$select public.draft_manual_week_proposal('fixture-batch-cross','17000000-0000-4000-8000-000000000003',1,
  jsonb_build_array(
    jsonb_build_object('session_id','17000000-0000-4000-8000-000000000004','expected_updated_at',current_setting('test.batch_snapshot1'),'scheduled_date',current_setting('test.batch_week')::date+1,'scheduled_time','09:00'),
    jsonb_build_object('session_id','17000000-0000-4000-8000-000000000014','expected_updated_at',current_setting('test.batch_other_snapshot'),'scheduled_date',current_setting('test.batch_week')::date+2,'scheduled_time','09:00')))
  $$,'P0002',null,'another athlete session cannot be included');
select is((select count(*) from public.plan_proposals),1::bigint,'cross-owner attempt has no partial proposal');
insert into public.completed_activities(id,user_id,planned_session_id,sport,started_at,time_zone,elapsed_seconds)
values ('17000000-0000-4000-8000-000000000006','17000000-0000-4000-8000-000000000001','17000000-0000-4000-8000-000000000005','run',now(),'UTC',1200);
select throws_ok($$select public.approve_plan_proposal(current_setting('test.batch_proposal')::uuid)$$,'55000',null,'a newly linked activity rejects approving the batch');
select is((select scheduled_date from public.planned_sessions where id='17000000-0000-4000-8000-000000000004'),current_setting('test.batch_week')::date,'the failure rolls back the earlier eligible move');
delete from public.completed_activities where id='17000000-0000-4000-8000-000000000006';
select is(public.approve_plan_proposal(current_setting('test.batch_proposal')::uuid),2,'normal approval applies the whole batch');
select is(
  (select array_agg(scheduled_date::text order by id) from public.planned_sessions
    where id in ('17000000-0000-4000-8000-000000000004','17000000-0000-4000-8000-000000000005')),
  array[(current_setting('test.batch_week')::date+1)::text,
    (current_setting('test.batch_week')::date+3)::text],
  'approval applies both dates at day granularity'
);
select is(public.draft_manual_week_proposal('fixture-batch-good','17000000-0000-4000-8000-000000000003',1,
  jsonb_build_array(
    jsonb_build_object('session_id','17000000-0000-4000-8000-000000000004','expected_updated_at',current_setting('test.batch_snapshot1'),'scheduled_date',current_setting('test.batch_week')::date+1,'scheduled_time','09:00'),
    jsonb_build_object('session_id','17000000-0000-4000-8000-000000000005','expected_updated_at',current_setting('test.batch_snapshot2'),'scheduled_date',current_setting('test.batch_week')::date+3,'scheduled_time','10:00'))),current_setting('test.batch_proposal')::uuid,'replay after approval returns the original receipt');

select * from finish();
rollback;
