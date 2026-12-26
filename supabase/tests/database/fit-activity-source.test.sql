begin;
select plan(3);

insert into auth.users(id,email)
values ('a1000000-0000-4000-8000-000000000001','fit-a@example.test');
set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);

insert into public.completed_activities(user_id, sport, started_at, time_zone, elapsed_seconds, source)
values ('a1000000-0000-4000-8000-000000000001','bike','2027-01-07T09:00:00Z','UTC',1800,'fit');

select is((select source from public.completed_activities), 'fit', 'FIT summary keeps its provenance');
select is((select planned_session_id from public.completed_activities), null::uuid, 'FIT import remains unlinked');
select throws_ok(
  $$insert into public.completed_activities(user_id, sport, started_at, time_zone, elapsed_seconds, source)
    values ('a1000000-0000-4000-8000-000000000001','bike','2027-01-07T04:00:00-05:00','UTC',1800,'tcx')$$,
  '23505', null, 'the same activity start is deduplicated across file formats'
);
select * from finish();
rollback;
