begin;
select plan(12);

insert into auth.users (instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
values
('00000000-0000-0000-0000-000000000000','10000000-0000-0000-0000-000000000001','authenticated','authenticated','position-a@example.test','',now(),'{}','{}',now(),now()),
('00000000-0000-0000-0000-000000000000','20000000-0000-0000-0000-000000000002','authenticated','authenticated','position-b@example.test','',now(),'{}','{}',now(),now());
insert into public.training_plans(id,user_id,name,status) values
('30000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','Legacy active plan','active'),
('60000000-0000-0000-0000-000000000006','20000000-0000-0000-0000-000000000002','Other active plan','active');

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
select is((select count(*) from public.training_plan_positions),0::bigint,'legacy active plan has no inferred position');
select throws_ok($$insert into public.training_plan_positions(training_plan_id,user_id,phase,anchor_date,anchor_week_number) values ('30000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001','base','2027-01-04',8)$$,'42501',null,'direct client insert is denied');
select is((public.save_training_plan_position('30000000-0000-0000-0000-000000000003','build','2027-01-04',8,null)).provenance,'athlete_confirmed','owner confirms position through RPC');
select is((select count(*) from public.training_plan_positions),1::bigint,'confirmed position is persisted');
select is((public.save_training_plan_position('30000000-0000-0000-0000-000000000003','taper','2027-01-11',9,(select updated_at from public.training_plan_positions limit 1))).anchor_week_number,9,'matching timestamp permits an explicit update');
select is((public.save_training_plan_position('30000000-0000-0000-0000-000000000003','taper','2027-01-11',9,null)).updated_at,(select updated_at from public.training_plan_positions limit 1),'an identical retry returns the original update');
select is((select version from public.training_plans where id='30000000-0000-0000-0000-000000000003'),1,'position confirmation preserves the workout plan version');
select throws_ok($$select public.save_training_plan_position('30000000-0000-0000-0000-000000000003','base','2027-01-04',7,null)$$,'40001',null,'stale concurrent create is rejected');
select throws_ok($$select public.save_training_plan_position('60000000-0000-0000-0000-000000000006','base','2027-01-04',1,null)$$,'P0002',null,'another athlete plan cannot be updated');
select throws_ok($$select public.save_training_plan_position('30000000-0000-0000-0000-000000000003','base','2027-01-05',1,(select updated_at from public.training_plan_positions limit 1))$$,'22023',null,'invalid anchor date is rejected');
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
select is((select count(*) from public.training_plan_positions),0::bigint,'another athlete cannot read the confirmed position');
select throws_ok($$select public.save_training_plan_position('30000000-0000-0000-0000-000000000003','base','2027-01-04',8,null)$$,'P0002',null,'another athlete cannot update the position');
select * from finish();
rollback;
