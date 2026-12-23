# ADR 0003 — M1 account and persistence boundary

## Decision

Use the established Supabase SDK for email/password authentication and owner-scoped database access. Native sessions use Expo SecureStore; web sessions stay in memory to avoid storing refresh tokens in browser storage. RLS remains the authorization boundary. Runtime schemas validate profile, plan and workout data before rendering or sending it. No privileged key is bundled.

Accounts are administrator-invited initially, consistent with the product's invite-only requirement. Configure accounts/passwords in Supabase's administrator UI. Public registration and in-app password recovery are deferred; the app explains how to request administrator assistance.

Each account has a keyed application boundary. Changing accounts unmounts personal state before the next account loads. Backend-free use remains an explicitly labeled demo. Persistent features use explicit loading and failure states and wait for server confirmation before reporting success. Future offline activity drafts need device-scoped secure storage and remain a separate follow-up.

## Tradeoffs

Web users sign in again after refreshing. Supabase configuration and two test accounts are required for live verification; component mocks and SQL RLS tests alone do not prove a complete device sign-in flow. Established validation and authentication libraries avoid maintaining custom protocol or validation code.
