# IronPath Implementation Phases

Build order is intentional: **active workout + offline** before analytics polish.  
**This planning package is Phase −1.** Production code starts only after a second explicit approval.

Copy asset pack into the repo during Phase 0/1 (`public/`, `data/`).

---

## Phase 0 — Repository and tooling

**Deliverables:** Next.js + TS + Tailwind + ESLint/Prettier; Vitest + Playwright scaffolding; env example; CI lint/test script; git init if desired by owner.

**Dependencies:** None.

**Database:** None yet.

**Components:** None.

**API:** None.

**Tests:** `npm run typecheck` / lint smoke.

**Acceptance:** App boots with placeholder page; Tailwind works.

**Risks:** Over-scaffolding — keep minimal.

---

## Phase 1 — Design system and static shell

**Deliverables:** Tokens, theme, `Card`/`Button`/`Input`/`Tabs`/`Skeleton`/`Toast`; desktop nav + mobile tab shell; static routes matching screen map with empty states; brand SVGs wired.

**Dependencies:** Phase 0; asset pack.

**Database:** None.

**Components:** Global chrome, empty Dashboard mock with sample JSON optional.

**API:** None.

**Tests:** Visual smoke (Playwright screenshots optional); a11y axe on shell.

**Acceptance:** Responsive shell matches refs at a glance (dark/blue, nav parity).

**Risks:** Pixel-chasing mockups — prioritise tokens + hierarchy.

---

## Phase 2 — Database and PIN access

**Deliverables:** Supabase project; migrations through profiles/devices/secrets; PIN create/unlock; session cookie; remembered device; RLS policies.

**Dependencies:** Phase 0.

**Database:** profiles, owner_secrets, devices.

**Components:** PIN unlock / create PIN screens.

**API:** `verifyPin`, `createPin`, `logout`, `listDevices`, `revokeDevice`.

**Tests:** PIN hash not returned; wrong PIN; lockout; session required middleware.

**Acceptance:** New device requires PIN; correct PIN enters app; PIN never stored plaintext.

**Risks:** Treating PIN as strong auth — document limitations.

---

## Phase 3 — Program and exercise management

**Deliverables:** Seed `default-program.json`; exercise library; program builder (reorder, edit templates, substitutions note); sequence cursor on profile.

**Dependencies:** Phase 2.

**Database:** programs, templates, sequence, template exercises, exercises, exercise_muscles.

**Components:** Program builder, exercise picker, library list.

**API:** CRUD templates/exercises; set active sequence.

**Tests:** Seed idempotent; reorder persists; custom exercise create.

**Acceptance:** Upper/Lower A/B editable; rotation not weekday-based.

**Risks:** Over-flexible builder delaying workout — ship edit essentials first.

---

## Phase 4 — Active workout and offline storage

**Deliverables:** Readiness; start/resume session; collapsible exercise cards; set logging all types; sticky rest timer; finish + leave guard; Dexie persistence; offline status chips; summary screen (basic metrics).

**Dependencies:** Phase 1 + 3 (local seed can allow workout before cloud if Phase 2 done).

**Database:** sessions, session exercises, sets, readiness (remote schema ready; local writes primary).

**Components:** Full active workout suite; summary.

**API:** Optional stub; local-first.

**Tests:** Offline set persist; resume active; warm-up excluded from volume helper; rest timer restore.

**Acceptance:** Complete Upper A offline without data loss; warm-up/drop rules enforced in domain functions.

**Risks:** Highest complexity — protect this phase from scope creep.

---

## Phase 5 — Sync

**Deliverables:** Mutation queue flush; pull watermark; idempotent upserts; multi-device hydrate; sync UI states; conflict toasts.

**Dependencies:** Phase 2 + 4.

**Database:** Unique client_id constraints; sync_events.

**Components:** SyncStatusChip; Settings retry.

**API:** `/api/sync/push`, `/api/sync/pull`.

**Tests:** Double sync no dupes; 401 queue retained; LWW cases.

**Acceptance:** Phone ↔ desktop session sets converge without duplicates.

**Risks:** Conflict edge cases — stick to documented policies.

---

## Phase 6 — Workout history and editing

**Deliverables:** History list; session detail; completed workout editor; recompute PRs/volume on save.

**Dependencies:** Phase 5.

**Database:** personal_records maintenance jobs/functions.

**Components:** History, editor.

**API:** updateSession cascade recompute.

**Tests:** Edit load → PR updates; soft delete set.

**Acceptance:** Historical correction recalculates derived data.

**Risks:** Recompute bugs — centralise in domain module.

---

## Phase 7 — Exercise progress and records

**Deliverables:** Exercise detail charts (weight, reps, e1RM, volume); PR list; recent sessions; status labels.

**Dependencies:** Phase 6.

**Database:** Read models / queries on sets.

**Components:** Charts, metric tabs, PR table.

**API:** exercise progress query.

**Tests:** e1RM excludes warm-up/drop; empty state.

**Acceptance:** Pick one exercise and see trends + PRs.

**Risks:** Chart performance — index sets well; aggregate server-side if needed.

---

## Phase 8 — Weekly weight and photos

**Deliverables:** Weigh-in entry + reminders; photo sets front/side/back; timeline; side-by-side + slider; pose guide SVG; private storage.

**Dependencies:** Phase 2 + 5.

**Database:** body_weight_entries, progress_photo_sets, progress_photos.

**Components:** Weigh-in sheet, photos screens.

**API:** upload signed URLs; CRUD.

**Tests:** one weight per day; photo privacy (no public URL); comparison UI.

**Acceptance:** Log weight; upload photo set; compare two dates.

**Risks:** Large images — compress client-side.

---

## Phase 9 — Evolt parser

**Deliverables:** `EvoltV3a5Parser`; import UI; store PDF; duplicate protection; scan history/detail; fixture golden tests.

**Dependencies:** Phase 2 + storage.

**Database:** body_scans, body_scan_segments.

**Components:** Import dropzone, scan pages.

**API:** importScan.

**Tests:** both fixture PDFs; invalid PDF; duplicates; impossible values.

**Acceptance:** Import both real PDFs; charts can consume data; no review screen on success.

**Risks:** Positional parse fragility — lock tests to fixtures; version parser.

---

## Phase 10 — Body-composition analytics

**Deliverables:** Progress default body-comp chart + filters; goal to 15%; scan deltas; intelligence cards with careful wording; dashboard body-comp widgets.

**Dependencies:** Phase 8 + 9.

**Database:** queries only.

**Components:** CompositionChart, goal ring, delta lists.

**API:** composition series endpoint.

**Tests:** incompatible metrics not dual-plotted wrongly; empty states.

**Acceptance:** Dashboard + Progress show composition without claiming false hypertrophy.

**Risks:** Overcrowded dashboard — stick to screen map.

---

## Phase 11 — Recommendation engine

**Deliverables:** Domain rules module; post-workout rec cards; approval flow; exercise detail next target; cutting mode influence; assisted load logic.

**Dependencies:** Phase 6–7; readiness data.

**Database:** recommendations.

**Components:** RecommendationCard; approve/dismiss.

**API:** generate on complete; apply approval.

**Tests:** scenario suite A–F from `RECOMMENDATION_ENGINE.md`; never auto-applies.

**Acceptance:** Explanations present; approval required; warm-up/drop excluded correctly.

**Risks:** Overfitting rules — keep double-progression simple.

---

## Phase 12 — Exports

**Deliverables:** Date-range export job; PDF summary; XLSX sheets; optional PDFs/photos/JSON zip.

**Dependencies:** Phases 5–10 data present.

**Database:** exports.

**Components:** Export form + status.

**API:** createExport; download.

**Tests:** sheet columns; empty range; large range performance smoke.

**Acceptance:** Manual Progress Review Pack downloads successfully.

**Risks:** Memory on large photo zips — stream/zip carefully.

---

## Phase 13 — Testing, security, and deployment

**Deliverables:** Full test pass; security review (PIN docs, RLS, bucket policies); Sentry hooks; Vercel + Supabase prod; PWA manifest optional; backup verification; accessibility pass.

**Dependencies:** All feature phases.

**Database:** prod migrations.

**Components:** Polish empty/error states.

**API:** harden rate limits on PIN.

**Tests:** Full `TEST_PLAN.md` matrix.

**Acceptance:** Production URL usable as phone bookmark; checklist in asset pack complete.

**Risks:** Scope creep at the finish — cut listed v1 deferrals.

---

## Critical path

```mermaid
flowchart LR
  P0 --> P1 --> P4
  P0 --> P2 --> P3 --> P4
  P4 --> P5 --> P6 --> P7
  P2 --> P9 --> P10
  P5 --> P8 --> P10
  P6 --> P11
  P7 --> P11
  P10 --> P12
  P11 --> P12
  P12 --> P13
```

Phase 4 is the product’s heart. Do not start Phase 10–12 until Phase 4–5 are solid.
