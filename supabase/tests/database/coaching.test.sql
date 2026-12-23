begin;
select plan(10);

insert into auth.users (id, email)
values
  ('11000000-0000-4000-8000-000000000001', 'coach-a@example.test'),
  ('22000000-0000-4000-8000-000000000002', 'coach-b@example.test');

set local role authenticated;
select set_config('request.jwt.claim.sub', '11000000-0000-4000-8000-000000000001', true);
insert into public.ai_coaching_consents (user_id, consent_version)
values ('11000000-0000-4000-8000-000000000001', 'coach-ai-v1');
insert into public.athlete_coaching_context (user_id, experience_and_baseline, weekly_availability)
values ('11000000-0000-4000-8000-000000000001', 'Athlete-reported: 800 m continuous swim.', 'Two weekday evenings and Sunday morning.');
insert into public.coaching_conversations (id, user_id, topic, title)
values ('33000000-0000-4000-8000-000000000003', '11000000-0000-4000-8000-000000000001', 'weekly_planning', 'Weekly Planning & Review');
insert into public.coaching_messages (id, user_id, conversation_id, role, content)
values ('44000000-0000-4000-8000-000000000004', '11000000-0000-4000-8000-000000000001', '33000000-0000-4000-8000-000000000003', 'user', 'Help me fit next week around travel.');
select is((select count(*) from public.coaching_conversations), 1::bigint, 'athlete A can read their conversation');
select is((select count(*) from public.coaching_messages), 1::bigint, 'athlete A can read their user message');
select is((select count(*) from public.athlete_coaching_context), 1::bigint, 'athlete A can read their coaching context');

select set_config('request.jwt.claim.sub', '22000000-0000-4000-8000-000000000002', true);
select is((select count(*) from public.coaching_conversations), 0::bigint, 'athlete B cannot read athlete A conversations');
select is((select count(*) from public.coaching_messages), 0::bigint, 'athlete B cannot read athlete A messages');
select is((select count(*) from public.ai_coaching_consents), 0::bigint, 'athlete B cannot read athlete A consent');
select throws_ok(
  $$insert into public.ai_coaching_consents (user_id, consent_version) values ('11000000-0000-4000-8000-000000000001', 'coach-ai-v1')$$,
  '42501', null, 'athlete B cannot forge athlete A AI consent'
);
select throws_ok(
  $$insert into public.coaching_messages (user_id, conversation_id, role, content, in_reply_to_message_id) values ('22000000-0000-4000-8000-000000000002', '33000000-0000-4000-8000-000000000003', 'user', 'Try another account', null)$$,
  '23503', null, 'owner foreign key blocks athlete B from athlete A conversation'
);
select set_config('request.jwt.claim.sub', '11000000-0000-4000-8000-000000000001', true);
select throws_ok(
  $$insert into public.coaching_messages (user_id, conversation_id, role, content, in_reply_to_message_id) values ('11000000-0000-4000-8000-000000000001', '33000000-0000-4000-8000-000000000003', 'assistant', 'Forged coach reply', '44000000-0000-4000-8000-000000000004')$$,
  '42501', null, 'athletes cannot insert their own assistant reply'
);
select throws_ok(
  $$select public.consume_coaching_request('22000000-0000-4000-8000-000000000002', 30)$$,
  '42501', null, 'athletes cannot invoke the server-only coach quota RPC'
);
select * from finish();
rollback;
