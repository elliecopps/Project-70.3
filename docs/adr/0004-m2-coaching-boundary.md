# ADR 0004 — M2 private coaching boundary

Date: 2026-12-24

## Context

The Coach tab needs topic-specific conversations that can use structured athlete context and recent training records. Messages and training history are personal data. The mobile app must not contain the OpenAI secret, an athlete must opt in before any context is sent, and generated replies must never mutate a plan or calendar.

## Decision

Store athlete context, consent, conversations, and messages in owner-scoped Supabase tables protected by RLS. The client can create user messages but cannot create assistant messages. A JWT-verified Supabase Edge Function reads only the signed-in athlete's context and selected conversation, sends a bounded recent message window and topic-relevant context to OpenAI, validates the structured response, and stores the assistant reply with a server-only service key. Each reply records provider model, input/output token counts, and IDs/timestamps for context sources. A unique reply link makes retries idempotent. Limit each athlete to 30 coaching requests per UTC day by default; allow an operator override through a validated function secret.

Ask for explicit, versioned consent before sending messages or training context to the provider. Keep topic histories separate; share only saved structured context across topics. Send only a bounded slice of the selected topic history and topic-relevant records. Treat all athlete-authored/imported content as untrusted data. The first M2 slice supports conversation and context only; plan changes require a later proposal and version-history workflow with explicit athlete approval.

## Alternatives considered

- Calling OpenAI from the mobile app would expose the provider credential and prevent reliable server-side authorization and quota enforcement.
- Sending the entire athlete history would increase privacy exposure and token use without improving every topic.
- Allowing client-written assistant messages would let an athlete forge coach history; only the Edge Function can write replies.
- Applying generated workouts directly would bypass review and leave version continuity unclear.

## Consequences and limitations

Live replies require an OpenAI API key configured in Supabase Edge Function secrets. The ChatGPT consumer subscription is separate from API access. Existing conversations remain stored when consent is withdrawn, but new provider calls are blocked. This stage does not yet create or revise training plans; the next M2 slice must add explicit plan lineage, proposal review, and atomic approved-plan application. The exact structured context is visible and editable by its owner in the Coach screen.
