begin;
select plan(11);
insert into auth.users(id,email) values
  ('a1000000-0000-0000-0000-000000000001','feedback-a@example.test'),
  ('b1000000-0000-0000-0000-000000000002','feedback-b@example.test');
insert into public.completed_activities(id,user_id,sport,started_at,time_zone,elapsed_seconds,distance_meters,reported_fatigue)
values
  ('d1000000-0000-0000-0000-000000000001','a1000000-0000-0000-0000-000000000001','run','2027-01-05T02:00:00Z','UTC',1800,5000,'usual'),
  ('d1000000-0000-0000-0000-000000000002','b1000000-0000-0000-0000-000000000002','bike','2027-01-05T02:00:00Z','UTC',3600,20000,null);
set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true);
select is((public.update_activity_feedback('d1000000-0000-0000-0000-000000000001','unusually_tired','missed','harder','mild','usual',null,null,null)).distance_meters,5000::numeric,'feedback update preserves recorded distance');
select is((public.update_activity_feedback('d1000000-0000-0000-0000-000000000001','unusually_tired','missed','harder','mild','usual',null,null,null)).reported_effort,'harder','retry of an already saved update is idempotent');
select is((select reported_fatigue from public.completed_activities where id='d1000000-0000-0000-0000-000000000001'),'unusually_tired','owner can revise fatigue feedback');
select is((select reported_pace_target from public.completed_activities where id='d1000000-0000-0000-0000-000000000001'),'missed','owner can add pace feedback');
select is((select reported_effort from public.completed_activities where id='d1000000-0000-0000-0000-000000000001'),'harder','owner can record effort');
select is((select reported_discomfort from public.completed_activities where id='d1000000-0000-0000-0000-000000000001'),'mild','owner can record discomfort');
select is((public.update_activity_feedback('d1000000-0000-0000-0000-000000000001',null,null,null,null,'unusually_tired','missed','harder','mild')).reported_fatigue,null::text,'owner can clear optional feedback');
select throws_ok($$select public.update_activity_feedback('d1000000-0000-0000-0000-000000000002','usual',null,null,null,null,null,null,null)$$,'P0002',null,'cross-account feedback update is denied');
select throws_ok($$update public.completed_activities set reported_fatigue='usual' where id='d1000000-0000-0000-0000-000000000001'$$,'42501',null,'feedback cannot bypass owner-scoped operation');
select throws_ok($$select public.update_activity_feedback('d1000000-0000-0000-0000-000000000001','invalid',null,null,null,null,null,null,null)$$,'22023',null,'invalid feedback is rejected');
select throws_ok($$select public.update_activity_feedback('d1000000-0000-0000-0000-000000000001','usual',null,null,null,'unusually_tired',null,null,null)$$,'40001',null,'stale feedback cannot overwrite a concurrent edit');
select * from finish();
rollback;
