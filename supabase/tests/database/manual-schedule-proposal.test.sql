begin;
select plan(10);
select set_config('test.manual_week',(date_trunc('week',current_date)::date + 7)::text,true);

insert into auth.users(id,email) values
  ('16000000-0000-4000-8000-000000000001','manual-a@example.test'),
  ('16000000-0000-4000-8000-000000000002','manual-b@example.test');
insert into public.training_plans(id,user_id,name,status)
values ('16000000-0000-4000-8000-000000000003','16000000-0000-4000-8000-000000000001','Fictional plan','active');
insert into public.planned_sessions(id,user_id,training_plan_id,sport,title,scheduled_date,scheduled_time,time_zone,workout_steps)
values ('16000000-0000-4000-8000-000000000004','16000000-0000-4000-8000-000000000001','16000000-0000-4000-8000-000000000003','bike','Fictional ride',current_setting('test.manual_week')::date,'08:00','UTC','[]');
select set_config('test.manual_snapshot',(select updated_at::text from public.planned_sessions where id='16000000-0000-4000-8000-000000000004'),true);

set local role authenticated;
select set_config('request.jwt.claim.sub','16000000-0000-4000-8000-000000000001',true);

select throws_ok($$select public.draft_manual_schedule_proposal('fixture-manual-1','16000000-0000-4000-8000-000000000003',1,'16000000-0000-4000-8000-000000000004',null,current_setting('test.manual_week')::date + 1,'09:00')$$,'40001',null,'missing or stale workout snapshot is refused');
select throws_ok($$select public.draft_manual_schedule_proposal('fixture-manual-1','16000000-0000-4000-8000-000000000003',1,'16000000-0000-4000-8000-000000000004',current_setting('test.manual_snapshot')::timestamptz,current_setting('test.manual_week')::date,'08:00')$$,'22023',null,'unchanged schedule produces no proposal');
select set_config('test.manual_proposal', public.draft_manual_schedule_proposal('fixture-manual-1','16000000-0000-4000-8000-000000000003',1,'16000000-0000-4000-8000-000000000004',current_setting('test.manual_snapshot')::timestamptz,current_setting('test.manual_week')::date + 1,'09:00')::text,true);
select is((select count(*) from public.plan_proposals where status='pending'),1::bigint,'draft is pending');
select is(public.draft_manual_schedule_proposal('fixture-manual-1','16000000-0000-4000-8000-000000000003',1,'16000000-0000-4000-8000-000000000004',current_setting('test.manual_snapshot')::timestamptz,current_setting('test.manual_week')::date + 1,'09:00'),current_setting('test.manual_proposal')::uuid,'same request returns the pending draft');
select is(public.draft_manual_schedule_proposal('fixture-manual-1','16000000-0000-4000-8000-000000000003',1,'16000000-0000-4000-8000-000000000004',current_setting('test.manual_snapshot')::timestamptz,current_setting('test.manual_week')::date + 1,'10:00'),current_setting('test.manual_proposal')::uuid,'legacy time does not change the canonical date-only request');
select is((select scheduled_date from public.planned_sessions where id='16000000-0000-4000-8000-000000000004'),current_setting('test.manual_week')::date,'drafting preserves Calendar');
select set_config('request.jwt.claim.sub','16000000-0000-4000-8000-000000000002',true);
select throws_ok($$select public.draft_manual_schedule_proposal('fixture-manual-1','16000000-0000-4000-8000-000000000003',1,'16000000-0000-4000-8000-000000000004',current_setting('test.manual_snapshot')::timestamptz,current_setting('test.manual_week')::date + 1,'09:00')$$,'P0002',null,'another athlete cannot draft or recover the owner proposal');
select set_config('request.jwt.claim.sub','16000000-0000-4000-8000-000000000001',true);
select is(public.approve_plan_proposal(current_setting('test.manual_proposal')::uuid),2,'the normal approval path applies the authored move');

select is(public.draft_manual_schedule_proposal('fixture-manual-1','16000000-0000-4000-8000-000000000003',1,'16000000-0000-4000-8000-000000000004',current_setting('test.manual_snapshot')::timestamptz,current_setting('test.manual_week')::date + 1,'09:00'),current_setting('test.manual_proposal')::uuid,'save replay after approval returns original proposal');
select is((select count(*) from public.plan_proposals),1::bigint,'save replay after approval creates no additional draft');

select * from finish();
rollback;
