# Private training data export

Open **Account settings** in the web app and choose **Download training data (JSON)**. The authenticated RPC uses the caller's `auth.uid()` and explicit owner filters; it accepts no account ID from the client. It is `SECURITY INVOKER`, so existing table grants and RLS remain in force. The browser checks that the returned owner ID matches the signed-in account before starting a local download.

The file has `schema_version: 1` and includes the athlete profile, race goals, training plans, planned workout records and workout steps, planned schedule changes, and completed activity summaries with the athlete-reported workout feedback fields. The SQL uses explicit JSON field lists to keep this schema deliberate. The response does not contain auth credentials/tokens, provider account data, or raw uploaded files. Coaching conversations and proposals, nutrition/inventory/fueling records, and availability/travel records are outside this training export. This is not yet an account-wide data export.

The RPC rejects an export above 5,000 combined rows or 4 MiB of JSON data, and does not truncate records. The app creates a local browser JSON download and uses a generic filename. This path is currently web-only; other platforms direct the athlete to the web app. The RPC constructs the bounded payload in the database before returning it, so the caps bound the response and browser `Blob`; database query work and a single row's intermediate JSON conversion still occur before rejection. No credentials or user data are logged.

The database test uses only synthetic `@example.test` accounts and fabricated workout data. It covers an empty account, legacy training records, activity feedback, owner isolation, and the anonymous execute grant.
