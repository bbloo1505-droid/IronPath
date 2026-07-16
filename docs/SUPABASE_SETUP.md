# Supabase setup (project aznuixxleasapabqwxej)

## 1. Apply the schema

Open the SQL editor:

https://supabase.com/dashboard/project/aznuixxleasapabqwxej/sql/new

Paste and run the full contents of:

`supabase/migrations/20260716000000_ironpath_v1.sql`

This creates tables, the owner profile row, private storage buckets, and RLS (locked down — the Next.js server uses the service role after PIN verification).

## 2. Copy API keys

Project settings → API:

https://supabase.com/dashboard/project/aznuixxleasapabqwxej/settings/api

Put into `.env.local`:

- `NEXT_PUBLIC_SUPABASE_URL` = `https://aznuixxleasapabqwxej.supabase.co` (already set)
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` = anon / public key
- `SUPABASE_SERVICE_ROLE_KEY` = service_role key (**secret — server only**)
- `SESSION_SECRET` = any long random string (16+ chars)

## 3. Restart the app

```bash
npm run dev
```

Create/unlock with your PIN. The server stores a scrypt hash in `owner_secrets` and sets an HttpOnly session cookie. The mutation queue flushes to `/api/sync` every 15s and on reconnect.

## Security note

PIN is a device gate with rate limiting — not bank-grade auth. Service role must never be exposed to the browser. Full email/OAuth can attach later via `profiles.auth_user_id`.
