create table public.ai_coaching_consents (
  user_id uuid primary key references auth.users (id) on delete cascade,
  consent_version text not null check (consent_version = 'coach-ai-v1'),
  consented_at timestamptz not null default now()
);

create table public.athlete_coaching_context (
  user_id uuid primary key references auth.users (id) on delete cascade,
  experience_and_baseline text check (experience_and_baseline is null or char_length(experience_and_baseline) <= 2000),
  weekly_availability text check (weekly_availability is null or char_length(weekly_availability) <= 2000),
  equipment_and_facility_access text check (equipment_and_facility_access is null or char_length(equipment_and_facility_access) <= 2000),
  training_preferences text check (training_preferences is null or char_length(training_preferences) <= 2000),
  recovery_constraints text check (recovery_constraints is null or char_length(recovery_constraints) <= 2000),
  updated_at timestamptz not null default now()
);

create trigger athlete_coaching_context_set_updated_at
before update on public.athlete_coaching_context
for each row execute function private.set_updated_at();

create table public.coaching_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  topic text not null check (topic in ('technique', 'workout_log', 'weekly_planning', 'nutrition')),
  title text not null check (char_length(title) between 1 and 120),
  created_at timestamptz not null default now(),
  unique (user_id, id)
);
create index coaching_conversations_owner_created_idx
  on public.coaching_conversations (user_id, created_at desc);

create table public.coaching_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  conversation_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 6000),
  in_reply_to_message_id uuid,
  provider_model text check (provider_model is null or char_length(provider_model) between 1 and 80),
  input_tokens integer check (input_tokens is null or input_tokens >= 0),
  output_tokens integer check (output_tokens is null or output_tokens >= 0),
  context_sources jsonb not null default '[]'::jsonb check (jsonb_typeof(context_sources) = 'array'),
  created_at timestamptz not null default now(),
  unique (user_id, conversation_id, id),
  foreign key (user_id, conversation_id)
    references public.coaching_conversations (user_id, id) on delete cascade,
  foreign key (user_id, conversation_id, in_reply_to_message_id)
    references public.coaching_messages (user_id, conversation_id, id),
  constraint coaching_messages_reply_shape check (
    (role = 'user' and in_reply_to_message_id is null) or
    (role = 'assistant' and in_reply_to_message_id is not null)
  ),
  constraint coaching_messages_provenance_shape check (
    (role = 'user' and provider_model is null and input_tokens is null and output_tokens is null and context_sources = '[]'::jsonb) or
    (role = 'assistant' and provider_model is not null and input_tokens is not null and output_tokens is not null)
  )
);
create unique index coaching_messages_one_reply_per_user_message
  on public.coaching_messages (user_id, in_reply_to_message_id)
  where in_reply_to_message_id is not null;
create index coaching_messages_owner_conversation_created_idx
  on public.coaching_messages (user_id, conversation_id, created_at);

alter table public.ai_coaching_consents enable row level security;
alter table public.athlete_coaching_context enable row level security;
alter table public.coaching_conversations enable row level security;
alter table public.coaching_messages enable row level security;

create policy "athletes manage own AI consent"
  on public.ai_coaching_consents for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "athletes manage own coaching context"
  on public.athlete_coaching_context for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "athletes manage own coaching conversations"
  on public.coaching_conversations for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "athletes read own coaching messages"
  on public.coaching_messages for select to authenticated
  using (user_id = (select auth.uid()));
create policy "athletes create own user messages"
  on public.coaching_messages for insert to authenticated
  with check (user_id = (select auth.uid()) and role = 'user' and in_reply_to_message_id is null);

revoke all on public.ai_coaching_consents, public.athlete_coaching_context,
  public.coaching_conversations, public.coaching_messages
  from anon, authenticated;
grant select, insert, update, delete on public.ai_coaching_consents,
  public.athlete_coaching_context to authenticated;
grant select, insert on public.coaching_conversations to authenticated;
grant select, insert on public.coaching_messages to authenticated;
grant select, insert on public.coaching_messages to service_role;

create table private.coaching_daily_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  usage_date date not null,
  request_count integer not null check (request_count > 0),
  primary key (user_id, usage_date)
);

create function public.consume_coaching_request(p_user_id uuid, p_daily_limit integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_count integer;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service role required' using errcode = '42501';
  end if;
  if p_daily_limit not between 1 and 1000 then
    raise exception 'Invalid daily limit' using errcode = '22023';
  end if;

  insert into private.coaching_daily_usage (user_id, usage_date, request_count)
  values (p_user_id, (now() at time zone 'UTC')::date, 1)
  on conflict (user_id, usage_date) do update
    set request_count = private.coaching_daily_usage.request_count + 1
    where private.coaching_daily_usage.request_count < p_daily_limit
  returning request_count into updated_count;

  return found;
end;
$$;
revoke all on function public.consume_coaching_request(uuid, integer) from public, anon, authenticated;
grant execute on function public.consume_coaching_request(uuid, integer) to service_role;
