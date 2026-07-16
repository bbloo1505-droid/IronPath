# IronPath Architecture

## 1. Overview

IronPath is a **local-first**, single-owner progressive web application. The browser is the workout runtime; Supabase Postgres + Storage are the system of record for multi-device sync and backups. Next.js App Router hosts UI, server actions, PDF parsing, exports, and the recommendation engine.

```mermaid
flowchart TB
  subgraph client [Browser]
    UI[App Router UI]
    Dexie[Dexie IndexedDB]
    Queue[Mutation Queue]
    UI --> Dexie
    Dexie --> Queue
  end
  subgraph next [Next.js Server]
    SA[Server Actions / Route Handlers]
    Auth[PIN + Session]
    Rec[Recommendation Engine]
    Parse[Evolt Parser]
    Exp[Export Service]
    SA --> Auth
    SA --> Rec
    SA --> Parse
    SA --> Exp
  end
  subgraph supa [Supabase]
    PG[(PostgreSQL)]
    Store[Private Storage]
  end
  Queue --> SA
  SA --> PG
  SA --> Store
```

---

## 2. Frontend architecture

| Layer | Choice |
|-------|--------|
| Framework | Next.js App Router + TypeScript |
| Styling | Tailwind CSS + design tokens from asset pack |
| Forms | React Hook Form + Zod |
| Charts | Recharts |
| Icons | lucide-react |
| Offline DB | Dexie (IndexedDB) |
| State | Server components where static; client components for workout/timer; TanStack Query optional for remote reads |

**Route map (indicative):**

- `/pin` — unlock / create PIN  
- `/` — dashboard  
- `/workouts` — history + start  
- `/workouts/active` — active session  
- `/workouts/[id]` — summary/detail/edit  
- `/program` — program builder  
- `/exercises`, `/exercises/[id]`  
- `/progress` — body composition default  
- `/progress/exercises`  
- `/scans`, `/scans/import`, `/scans/[id]`  
- `/photos`  
- `/export`  
- `/settings`

**Asset handling:** copy brand/SVG/transparent PNGs from the asset pack into `public/brand` and `public/decor`. Use CSS for chrome; imagery only where specs call for decoration.

---

## 3. Backend architecture

- **Server Actions / Route Handlers** for mutations requiring secrets (PIN verify, PDF parse, export, sync batch).
- **Pure domain modules** under `src/domain/` (sets rules, volume, e1RM, recommendations) — no UI imports — fully unit-testable.
- **Parsers** under `src/parsers/evolt/` implementing `BodyScanParser` interface.
- **No reliance on Supabase Auth users in v1**; custom owner session. Keep `profiles.auth_user_id` nullable for future link.

---

## 4. Storage

| Store | Contents |
|-------|----------|
| Postgres | All structured entities (see `DATABASE_SCHEMA.md`) |
| Supabase Storage buckets (private) | Evolt PDFs, progress photos, export artifacts |
| IndexedDB (Dexie) | Active session, recent cache, mutation queue, sync cursors |

---

## 5. Offline data layer

See `OFFLINE_SYNC_PLAN.md` for full detail.

Summary:

1. Every set completion writes Dexie first.
2. Mutation queue entries carry `client_id`, `entity`, `op`, `payload`, `created_at`.
3. Online flush posts batches to `/api/sync`.
4. Server upserts idempotently on `client_id`.
5. UI chip: `Saved offline` → `Syncing` → `Synced`.

---

## 6. Sync strategy

- **Push:** mutation queue (authoritative for client-authored writes).
- **Pull:** `updated_at` watermark per table since last sync.
- **Conflicts:** sets are append/update by `client_id` (no silent merge of different values — last write wins on same `client_id` with `updated_at`); session metadata LWW; warn on multi-device concurrent edit of completed session.
- **Auth:** sync endpoints require valid session cookie.

---

## 7. PDF processing

### Import (Evolt)

1. Client uploads PDF to route handler.
2. Server extracts text (pdf-parse / unpdf / pdfjs-dist on server).
3. `EvoltV3a5Parser` maps positional value blocks → Zod schema.
4. On success: hash PDF, store in bucket, insert rows, return scan DTO.
5. On failure: structured error code to UI.

### Export

- PDF summary via server library (`@react-pdf/renderer` or similar).
- XLSX via SheetJS.
- Zip optional binaries with `jszip`.

---

## 8. Charting

- Recharts line/area charts with IronPath colour tokens.
- Metric filters switch series; refuse incompatible dual axes (e.g. BF% + kg) on one scale — use separate view or dual-axis only when explicitly designed.
- Mobile chart min height 260px.

---

## 9. Export generation

`ExportService` query range → assemble workbook sheets + PDF narrative → store artifact → signed download URL (short-lived).

---

## 10. Recommendation engine

Pure TypeScript module. Inputs: exercise history, readiness, settings (`cutting_mode`), template targets. Outputs: recommendation records with explanation + confidence. UI approval writes accepted targets onto upcoming session exercise rows. Details: `RECOMMENDATION_ENGINE.md`.

---

## 11. Security

| Control | Implementation |
|---------|----------------|
| PIN storage | Argon2id hash + server pepper; never plaintext, never in IndexedDB |
| Session | HttpOnly, Secure, SameSite=Lax cookie; rotating session id in `devices`/`sessions` |
| Storage | Private buckets; downloads via signed URLs after session check |
| RLS | Enabled; single-owner policies; service role only on server |
| CSRF | SameSite + origin checks on mutations |
| PIN limitations | Documented: PIN is low entropy; protects casual access, not determined attackers with DB access — rely on Supabase access control + pepper |

Future auth: add Supabase Auth; map `auth.users.id` → `profiles.auth_user_id`; keep domain FKs on `profile_id`.

---

## 12. Deployment

**Default assumption:** Vercel (Next.js) + Supabase (EU or AU region preferred).  
Env: `DATABASE_URL` / Supabase keys, `OWNER_PIN_PEPPER`, `SESSION_SECRET`, storage bucket names.

PWA manifest + service worker optional in later phase for installability; v1 bookmarkable HTTPS site is enough.

---

## 13. Error logging

- Client: boundary + reporting hook (Sentry DSN optional).
- Server: structured logs for parse failures, sync conflicts, export errors.
- Never log PIN, session tokens, or raw photo binaries.

---

## 14. Backups

- Supabase automated backups.
- User export pack as portable backup.
- Storage versioning if available on plan.

---

## 15. Recommended package set

```
next, react, typescript, tailwindcss,
@supabase/supabase-js,
dexie, zod, react-hook-form, @hookform/resolvers,
recharts, lucide-react,
xlsx, jszip, @react-pdf/renderer,
argon2 (server), pdfjs-dist or unpdf
```

Vitest for unit; Playwright for e2e; fake-indexeddb for offline tests.
