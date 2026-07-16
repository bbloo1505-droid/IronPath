# IronPath Test Plan

Testing pyramid: domain unit tests → API/integration → Playwright e2e → specialised offline/parser/recs suites.

---

## 1. Unit tests (Vitest)

| Area | Cases |
|------|-------|
| Volume | Working + drop included; warm-up excluded; per_dumbbell ×2 policy; assistance handling documented |
| e1RM | Epley on working only; exclude warm-up/drop |
| Load mode | Assistance: lower is better comparator |
| Set validation | reps/load/RIR bounds |
| Sequence | Next/skip/reorder cursor |
| Readiness | Composite score 1–5 mapping |
| Recommendation rules | Each rule id R_* with fixtures (scenarios A–F) |
| Date/timezone | Brisbane week boundary for weigh-in reminders |
| PIN | Hash verify helpers (no plaintext roundtrip) |

---

## 2. Integration tests

| Area | Cases |
|------|-------|
| Migrations | Apply clean; seed program idempotent |
| Sync push | Upsert by client_id; older updated_at ignored |
| Sync pull | Watermark returns expected rows |
| Session complete | Creates recommendations pending |
| History edit | Recomputes PRs |
| Weight unique | Second entry same day updates/rejects per policy |
| RLS | Cannot read other profile_id (when multi-row tested with fake ids) |
| Storage | Signed URL requires session |

---

## 3. End-to-end tests (Playwright)

| Flow | Assertions |
|------|------------|
| First launch | Create PIN → dashboard |
| Unlock | Wrong PIN error; correct enters |
| Start workout | Readiness → active |
| Log sets | Complete 3 working sets; summary shows volume |
| Finish | Summary visible; sequence advances |
| Program edit | Reorder persists after reload |
| Weigh-in | Value on chart |
| Photos | Upload 3 poses; slider opens |
| Export | Generate + download smoke |
| Responsive | Mobile viewport active workout usable |

Use test PIN and ephemeral Supabase or local Postgres.

---

## 4. Offline tests

| Case | Method |
|------|--------|
| Complete sets offline | Playwright `context.setOffline(true)` |
| Reload mid-session | Data restored from Dexie |
| Queue flush | Go online → Synced chip; server row count |
| Double flush | No duplicate client_ids |
| Rest timer | Set rest_ends_at; hide/show tab; remaining correct |
| fake-indexeddb | Unit-level Dexie queue coalescing |

---

## 5. Sync-conflict tests

| Case | Expected |
|------|----------|
| Same set client_id edited both devices | LWW by updated_at |
| Two new sets different client_ids | Both retained |
| Second active session start | Blocked / resume prompt |
| Soft-delete tombstone | Other device hides after pull |
| 401 mid-sync | Queue retained; unlock required |

---

## 6. Parser tests

| Case | Expected |
|------|----------|
| `15257566.pdf` | Matches `15257566.expected.json` (±0.05) |
| `14320914.pdf` | Matches `14320914.expected.json` (±0.05) |
| Random PDF | INVALID_FORMAT |
| Truncated text | MISSING_REQUIRED_FIELDS |
| Mutated BF% 99 | IMPOSSIBLE_VALUES |
| Re-import same bytes | DUPLICATE_SCAN |
| `canParse` without v3a5 but with labels | Documented behaviour |
| Nutrition present | Stored in JSON; not required for ok |

---

## 7. Recommendation-engine tests

Golden scenarios from `RECOMMENDATION_ENGINE.md`:

- A increase_load DB press  
- B reduce assistance  
- C maintain_cutting  
- D deload  
- E ignore drop for progression  
- F insufficient data hold  

Also: never emit apply-side effects without approval API test.

---

## 8. Responsive-layout tests

- Breakpoints 375 / 768 / 1100 / 1440 widths  
- Dashboard cards stack correctly  
- Active workout sticky timer visible on mobile  
- Charts ≥260px height mobile  
- No horizontal scroll on primary flows  

---

## 9. Accessibility tests

- axe-core on PIN, Dashboard, Active workout, Progress  
- Keyboard: complete set, expand card, PIN entry  
- Focus ring visible  
- Touch targets ≥44px on primary controls  
- `prefers-reduced-motion` disables non-essential animation  
- Status not colour-only (icon/text)  

---

## 10. Data-loss tests

| Case | Expected |
|------|----------|
| Kill tab after complete set | Set present on resume |
| Finish workout offline then online | Session completed remotely once |
| Browser storage persistence | `persist()` request where supported |
| Corruption | Graceful recovery message; do not wipe queue silently |

---

## 11. Export tests

- XLSX contains required sheets with header rows  
- PDF summary generates non-empty file  
- Optional Evolt PDFs included when toggled  
- Photos included only when toggled  
- JSON optional dump schema versioned  
- Empty date range rejected  

---

## 12. Security tests

- PIN hash not in client bundle responses  
- Session cookie HttpOnly  
- Unauthenticated sync/export/storage denied  
- Signed URLs expire  
- Rate limit PIN attempts  
- Path traversal on storage keys blocked  
- RLS enabled on all owner tables  

---

## 13. Regression checklist (release)

Mirror asset pack `page-by-page-checklist.md` plus:

- [ ] Warm-up excluded from PR/e1RM/progression/working volume  
- [ ] Drop excluded from PR and auto load-increase  
- [ ] No calories / Share / food UI  
- [ ] Readiness 1–5  
- [ ] Recommendations require approval  

---

## 14. Tooling

| Tool | Use |
|------|-----|
| Vitest | Unit + domain |
| Playwright | E2E + offline |
| Testing Library | Component |
| fake-indexeddb | Dexie |
| pdf fixtures | Parser |

CI: lint + unit + parser fixtures on PR; nightly e2e against staging.
