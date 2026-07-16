# IronPath

Personal weight-training web app — dark navy / electric blue, mobile-first, local-first workouts.

## Status

Planning docs are in [`docs/`](docs/). This repo now includes a working **Phase 0–4 foundation**:

- Next.js App Router + TypeScript + Tailwind (IronPath tokens)
- PIN create/unlock (salted hash in IndexedDB; remember-device)
- Program seed from `data/default-program.json`
- Dashboard, program viewer/reorder, exercise library
- Readiness check-in → **active workout** with collapsible cards, set logging, sticky rest timer, Dexie persistence + mutation queue
- Workout summary, weekly weigh-in shell, progress/scans/photos placeholders

Still ahead: Evolt parser (Phase 9), full charts, recommendation engine, exports.

## Supabase

Project: [aznuixxleasapabqwxej](https://supabase.com/dashboard/project/aznuixxleasapabqwxej)

1. Run SQL in `supabase/migrations/20260716000000_ironpath_v1.sql` (SQL editor).
2. Add anon + service_role keys to `.env.local` (see `docs/SUPABASE_SETUP.md`).
3. Restart `npm run dev`, create PIN — cloud session + sync queue flush.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) — you will be redirected to `/app` and prompted to create a PIN.

```bash
npm run typecheck
npm test
npm run lint
```

## Key paths

| Path | Purpose |
|------|---------|
| `src/app/app/**` | Authenticated screens |
| `src/lib/db` | Dexie schema + seed |
| `src/lib/workout` | Session / set operations |
| `src/lib/domain` | Volume, e1RM, set rules |
| `fixtures/evolt` | Real Evolt PDF goldens |
| `docs/*` | Full product/architecture specs |

## Notes

- Warm-up sets are excluded from PRs, e1RM, progression, and working volume helpers.
- Drop sets count toward volume but not PRs.
- Assistance load: lower kg = improvement (domain `effectiveLoad`).
