begin;
select plan(4);
insert into auth.users(id,email) values ('a0000000-0000-0000-0000-000000000001','tcx-a@example.test');
set local role authenticated;
select set_config('request.jwt.claim.sub','a0000000-0000-0000-0000-000000000001',true);
insert into public.completed_activities(user_id,sport,started_at,time_zone,elapsed_seconds)
values ('a0000000-0000-0000-0000-000000000001','run','2027-01-05T09:00:00Z','UTC',1200);
insert into public.completed_activities(user_id,sport,started_at,time_zone,elapsed_seconds,distance_meters,source)
values ('a0000000-0000-0000-0000-000000000001','bike','2027-01-06T09:00:00Z','UTC',3600,null,'tcx');
select is((select source from public.completed_activities where sport='run'),'manual','existing source default remains manual');
select is((select source from public.completed_activities where sport='bike'),'tcx','TCX source is explicitly recorded');
select is((select distance_meters from public.completed_activities where sport='bike'),null::numeric,'unknown imported distance remains null');
select is((select planned_session_id from public.completed_activities where sport='bike'),null::uuid,'imported activity remains unlinked until reviewed');
select * from finish();
rollback;
