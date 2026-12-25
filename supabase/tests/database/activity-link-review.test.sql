begin;
select plan(12);
insert into auth.users(id,email) values
 ('a1000000-0000-0000-0000-000000000001','link-a@example.test'),
 ('b1000000-0000-0000-0000-000000000002','link-b@example.test');
insert into public.planned_sessions(id,user_id,title,sport,scheduled_date,time_zone,status) values
 ('c1000000-0000-0000-0000-000000000001','a1000000-0000-0000-0000-000000000001','Chicago run','run','2027-01-04','America/Chicago','planned'),
 ('c1000000-0000-0000-0000-000000000002','a1000000-0000-0000-0000-000000000001','Other run','run','2027-01-04','America/Chicago','planned'),
 ('c1000000-0000-0000-0000-000000000003','a1000000-0000-0000-0000-000000000001','Wrong sport','swim','2027-01-04','America/Chicago','planned'),
 ('c1000000-0000-0000-0000-000000000004','a1000000-0000-0000-0000-000000000001','Skipped run','run','2027-01-04','America/Chicago','skipped'),
 ('c1000000-0000-0000-0000-000000000005','b1000000-0000-0000-0000-000000000002','Other athlete','run','2027-01-04','America/Chicago','planned'),
 ('c1000000-0000-0000-0000-000000000006','a1000000-0000-0000-0000-000000000001','Next day run','run','2027-01-05','America/Chicago','planned');
insert into public.completed_activities(id,user_id,sport,started_at,time_zone,elapsed_seconds,distance_meters) values
 ('d1000000-0000-0000-0000-000000000001','a1000000-0000-0000-0000-000000000001','run','2027-01-05T02:00:00Z','UTC',1800,5000),
 ('d1000000-0000-0000-0000-000000000002','a1000000-0000-0000-0000-000000000001','run','2027-01-05T03:00:00Z','UTC',1800,null),
 ('d1000000-0000-0000-0000-000000000003','b1000000-0000-0000-0000-000000000002','run','2027-01-05T02:00:00Z','UTC',1800,null);
set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true);
select throws_ok($$update public.completed_activities set planned_session_id='c1000000-0000-0000-0000-000000000001' where id='d1000000-0000-0000-0000-000000000001'$$,'42501',null,'client cannot directly update an activity link');
select is((public.link_activity_to_session('d1000000-0000-0000-0000-000000000001','c1000000-0000-0000-0000-000000000001')).planned_session_id,'c1000000-0000-0000-0000-000000000001'::uuid,'same sport and Chicago local date link');
select is((public.link_activity_to_session('d1000000-0000-0000-0000-000000000001','c1000000-0000-0000-0000-000000000001')).distance_meters,5000::numeric,'same-target retry returns saved row and preserves metrics');
select throws_ok($$select public.link_activity_to_session('d1000000-0000-0000-0000-000000000001','c1000000-0000-0000-0000-000000000002')$$,'55000',null,'activity cannot be retargeted while linked');
select throws_ok($$select public.link_activity_to_session('d1000000-0000-0000-0000-000000000002','c1000000-0000-0000-0000-000000000001')$$,'23505',null,'claimed session conflict is rejected');
select throws_ok($$select public.link_activity_to_session('d1000000-0000-0000-0000-000000000002','c1000000-0000-0000-0000-000000000003')$$,'22023',null,'wrong sport rejected');
select throws_ok($$select public.link_activity_to_session('d1000000-0000-0000-0000-000000000002','c1000000-0000-0000-0000-000000000004')$$,'55000',null,'skipped target rejected');
select throws_ok($$select public.link_activity_to_session('d1000000-0000-0000-0000-000000000002','c1000000-0000-0000-0000-000000000005')$$,'P0002',null,'cross-owner session denied');
select throws_ok($$select public.link_activity_to_session('d1000000-0000-0000-0000-000000000003','c1000000-0000-0000-0000-000000000002')$$,'P0002',null,'cross-owner activity denied');
-- 02:00Z is Jan 4 in Chicago, while the UTC calendar date is Jan 5.
select throws_ok($$select public.link_activity_to_session('d1000000-0000-0000-0000-000000000002','c1000000-0000-0000-0000-000000000006')$$,'22023',null,'wrong local date is rejected in target timezone');
select is((public.unlink_activity_from_session('d1000000-0000-0000-0000-000000000001','c1000000-0000-0000-0000-000000000001')).distance_meters,5000::numeric,'unlink keeps metrics');
select is((public.unlink_activity_from_session('d1000000-0000-0000-0000-000000000001','c1000000-0000-0000-0000-000000000001')).planned_session_id,null::uuid,'unlink retry is idempotent');
select * from finish();
rollback;
