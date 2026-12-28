begin;
select plan(27);

insert into auth.users (id, email)
values
  ('a1000000-0000-4000-8000-000000000001', 'proposal-a@example.test'),
  ('b2000000-0000-4000-8000-000000000002', 'proposal-b@example.test');
select set_config('test.week_start',(date_trunc('week',current_date)::date + 7)::text,true);

insert into public.training_plans (id,user_id,name,status)
values
  ('c3000000-0000-4000-8000-000000000003','a1000000-0000-4000-8000-000000000001','A active plan','active'),
  ('d4000000-0000-4000-8000-000000000004','b2000000-0000-4000-8000-000000000002','B active plan','active');

insert into public.planned_sessions (id,user_id,training_plan_id,sport,title,scheduled_date,scheduled_time,time_zone,workout_steps)
values
  ('e5000000-0000-4000-8000-000000000005','a1000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000003','bike','A ride one',current_setting('test.week_start')::date + 1,'08:00','UTC','[]'),
  ('f6000000-0000-4000-8000-000000000006','a1000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000003','swim','A swim two',current_setting('test.week_start')::date + 2,'08:00','UTC','[]'),
  ('a7000000-0000-4000-8000-000000000007','a1000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000003','bike','Completed prior week',current_setting('test.week_start')::date - 7,'08:00','UTC','[]');
insert into public.completed_activities(id,user_id,planned_session_id,sport,started_at,time_zone,elapsed_seconds)
values ('a8000000-0000-4000-8000-000000000008','a1000000-0000-4000-8000-000000000001','a7000000-0000-4000-8000-000000000007','bike',(current_setting('test.week_start')::date - 7)::timestamp at time zone 'UTC','UTC',1800);

set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);

insert into public.plan_proposals(id,user_id,training_plan_id,week_start,base_plan_version,reason,explanation,changes)
values ('11100000-0000-4000-8000-000000000011','a1000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000003',current_setting('test.week_start')::date,1,'Travel','Move the ride to Friday.',jsonb_build_array(jsonb_build_object('session_id','e5000000-0000-4000-8000-000000000005','patch',jsonb_build_object('scheduled_date',current_setting('test.week_start')::date + 4))));
select is((select scheduled_date from public.planned_sessions where id='e5000000-0000-4000-8000-000000000005'),current_setting('test.week_start')::date + 1,'proposal creation does not mutate the plan');
select is((select count(*) from public.plan_revision_changes),0::bigint,'proposal creation does not write revision history');
select throws_ok($$insert into public.plan_proposals(user_id,training_plan_id,week_start,base_plan_version,reason,explanation,changes) values('b2000000-0000-4000-8000-000000000002','c3000000-0000-4000-8000-000000000003',current_setting('test.week_start')::date,1,'Cross account','No','[{"session_id":"e5000000-0000-4000-8000-000000000005","patch":{"status":"skipped"}}]')$$,'42501',null,'owner cannot create proposal for another athlete');
select set_config('request.jwt.claim.sub','b2000000-0000-4000-8000-000000000002',true);
select throws_ok($$select public.approve_plan_proposal('11100000-0000-4000-8000-000000000011')$$,'P0002',null,'other athlete cannot approve proposal');
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
select is(public.approve_plan_proposal('11100000-0000-4000-8000-000000000011'),2,'owner approval increments plan version');
select is((select scheduled_date from public.planned_sessions where id='e5000000-0000-4000-8000-000000000005'),current_setting('test.week_start')::date + 4,'approval applies reviewed date change');
select is((select count(*) from public.plan_revision_changes),1::bigint,'approval appends a revision snapshot');
select is((select count(*) from public.planned_session_changes),1::bigint,'approved move enters existing undo ledger');
select is(public.approve_plan_proposal('11100000-0000-4000-8000-000000000011'),2,'approval retry returns the original applied version');
select is((select count(*) from public.plan_revision_changes),1::bigint,'approval retry does not append a revision');
select is((select count(*) from public.planned_session_changes),1::bigint,'approval retry does not append an undo entry');
select set_config('request.jwt.claim.sub','b2000000-0000-4000-8000-000000000002',true);
select throws_ok($$select public.approve_plan_proposal('11100000-0000-4000-8000-000000000011')$$,'P0002',null,'another athlete cannot replay an approved proposal');
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
select is((select scheduled_date from public.planned_sessions where id='a7000000-0000-4000-8000-000000000007'),current_setting('test.week_start')::date - 7,'later-week approval leaves earlier completed plan session unchanged');
select is((select planned_session_id from public.completed_activities where id='a8000000-0000-4000-8000-000000000008'),'a7000000-0000-4000-8000-000000000007'::uuid,'later-week approval preserves the earlier actual link');
select is((select change_source from public.planned_session_changes where planned_session_id='e5000000-0000-4000-8000-000000000005'),'legacy','proposal history remains visible without inferred manual provenance');
select throws_ok($$select public.undo_session_move('e5000000-0000-4000-8000-000000000005',(select id from public.planned_session_changes where planned_session_id='e5000000-0000-4000-8000-000000000005'),current_setting('test.week_start')::date + 4,'08:00','UTC')$$,'40001',null,'manual undo cannot overwrite an approval move');

insert into public.plan_proposals(id,user_id,training_plan_id,week_start,base_plan_version,reason,explanation,changes)
values ('22200000-0000-4000-8000-000000000022','a1000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000003',current_setting('test.week_start')::date,2,'Reduce load','Rest instead of the swim.','[{"session_id":"f6000000-0000-4000-8000-000000000006","patch":{"status":"skipped"}}]');
select is(((public.reject_plan_proposal('22200000-0000-4000-8000-000000000022','Keep my swim')).status),'rejected','owner can reject with a reason');
select throws_ok($$select public.reject_plan_proposal('22200000-0000-4000-8000-000000000022',null)$$,'22023',null,'rejection requires a non-null reason');

insert into public.plan_proposals(id,user_id,training_plan_id,week_start,base_plan_version,reason,explanation,changes)
values ('33300000-0000-4000-8000-000000000033','a1000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000003',current_setting('test.week_start')::date,2,'Update','Two changes, one became stale.',jsonb_build_array(
  jsonb_build_object('session_id','e5000000-0000-4000-8000-000000000005','patch',jsonb_build_object('scheduled_date',current_setting('test.week_start')::date + 5)),
  jsonb_build_object('session_id','f6000000-0000-4000-8000-000000000006','patch',jsonb_build_object('status','skipped'))));
update public.planned_sessions set title='Edited after proposal' where id='f6000000-0000-4000-8000-000000000006';
select throws_ok($$select public.approve_plan_proposal('33300000-0000-4000-8000-000000000033')$$,'40001',null,'stale session snapshot blocks approval');
select is((select scheduled_date from public.planned_sessions where id='e5000000-0000-4000-8000-000000000005'),current_setting('test.week_start')::date + 4,'stale failure rolls back the earlier date change');
select is((select version from public.training_plans where id='c3000000-0000-4000-8000-000000000003'),2,'stale failure does not increment plan version');
insert into public.plan_proposals(id,user_id,training_plan_id,week_start,base_plan_version,reason,explanation,changes)
values ('44400000-0000-4000-8000-000000000044','a1000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000003',current_setting('test.week_start')::date,2,'Reduce load','Skip the selected swim.','[{"session_id":"f6000000-0000-4000-8000-000000000006","patch":{"status":"skipped"}}]');
select is(public.approve_plan_proposal('44400000-0000-4000-8000-000000000044'),3,'owner can approve a single skipped-session patch');
select is((select status from public.planned_sessions where id='f6000000-0000-4000-8000-000000000006'),'skipped','approved rest option marks only its target skipped');
select is(public.approve_plan_proposal('11100000-0000-4000-8000-000000000011'),2,'replay still returns the original version after the next approval');
select throws_ok($$select public.approve_plan_proposal('22200000-0000-4000-8000-000000000022')$$,'55000',null,'a rejected proposal cannot be approved');
select throws_ok($$insert into public.plan_proposals(user_id,training_plan_id,week_start,base_plan_version,reason,explanation,changes) values('a1000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000003',current_setting('test.week_start')::date,3,'Malformed','Bad time','[{"session_id":"e5000000-0000-4000-8000-000000000005","patch":{"scheduled_time":"24:00"}}]')$$,'22023',null,'noncanonical schedule input is rejected');
select throws_ok($$insert into public.plan_proposals(user_id,training_plan_id,week_start,base_plan_version,reason,explanation,changes,status) values('a1000000-0000-4000-8000-000000000001','c3000000-0000-4000-8000-000000000003',current_setting('test.week_start')::date,3,'Forged','Forged decision','[{"session_id":"e5000000-0000-4000-8000-000000000005","patch":{"status":"skipped"}}]','approved')$$,'42501',null,'client cannot forge an approved proposal');
select * from finish();
rollback;
