begin;
select plan(13);

insert into auth.users (instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
values
('00000000-0000-0000-0000-000000000000','10000000-0000-0000-0000-000000000001','authenticated','authenticated','export-a@example.test','',now(),'{}','{}',now(),now()),
('00000000-0000-0000-0000-000000000000','20000000-0000-0000-0000-000000000002','authenticated','authenticated','export-b@example.test','',now(),'{}','{}',now(),now());

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
select is((public.export_owner_training_data()->'data'->'planned_sessions'), '[]'::jsonb, 'new athlete receives an empty planned-session collection');
select is(jsonb_array_length(public.export_owner_training_data()->'data'->'completed_activities'), 0, 'new athlete receives an empty activity collection');

reset role;
insert into public.athlete_profiles(user_id,display_name,time_zone)
values ('10000000-0000-0000-0000-000000000001','Synthetic Export Athlete','UTC');
insert into public.race_goals(user_id,name,race_date,distance_label,is_primary)
values ('10000000-0000-0000-0000-000000000001','Synthetic Test Event','2027-06-13','70.3',true);
insert into public.training_plans(id,user_id,name,status)
values ('30000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','Synthetic legacy plan','active');
insert into public.planned_sessions(id,user_id,training_plan_id,sport,title,scheduled_date,time_zone,workout_steps)
values ('40000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000003','run','Synthetic easy run','2027-01-05','UTC','[{"id":"main","label":"Easy","instruction":"Run easily"}]');
insert into public.completed_activities(id,user_id,planned_session_id,sport,started_at,time_zone,elapsed_seconds,distance_meters,reported_fatigue,reported_pace_target,reported_effort,reported_discomfort,source)
values ('50000000-0000-0000-0000-000000000005','10000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000004','run','2027-01-05T10:00:00Z','UTC',1800,5000,'usual','met','as_expected','none','manual');
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
select public.reschedule_planned_session('40000000-0000-0000-0000-000000000004','2027-01-06',null,'UTC');

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
select is(public.export_owner_training_data()->>'schema_version','1','owner receives stable schema version one');
select is(jsonb_array_length(public.export_owner_training_data()->'data'->'athlete_profiles'),1,'legacy owner profile is included');
select is(jsonb_array_length(public.export_owner_training_data()->'data'->'race_goals'),1,'owner race goal is included');
select is(jsonb_array_length(public.export_owner_training_data()->'data'->'training_plans'),1,'owner legacy plan is included');
select is(jsonb_array_length(public.export_owner_training_data()->'data'->'planned_sessions'),1,'owner planned workout is included');
select is(jsonb_array_length(public.export_owner_training_data()->'data'->'planned_session_changes'),1,'owner schedule history is included');
select is((public.export_owner_training_data()->'data'->'completed_activities'->0->>'reported_discomfort'),'none','owner activity feedback is included');
select ok(not ((public.export_owner_training_data()->'data')::text like '%provider%'), 'provider credentials and raw records are absent from the exported data');

select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
select is(jsonb_array_length(public.export_owner_training_data()->'data'->'planned_sessions'),0,'second athlete cannot export the first athlete workout');
select is(jsonb_array_length(public.export_owner_training_data()->'data'->'completed_activities'),0,'second athlete cannot export the first athlete activity');
select ok(not has_function_privilege('anon','public.export_owner_training_data()','execute'),'anonymous role cannot execute export');

select * from finish();
rollback;
