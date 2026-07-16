# IronPath Risks and Decisions

Critical review of the v1 plan. Defaults below are **locked for planning** unless the owner overrides.

---

## 1. Decisions needing owner approval

| # | Topic | Default in plan | Why it matters |
|---|-------|-----------------|----------------|
| 1 | Hosting | Vercel + Supabase | Cost, region, ops |
| 2 | Timezone | `Australia/Brisbane` | Weigh-in weeks, scan local times |
| 3 | PIN recovery | Reset via env owner secret / redeploy hash — **no email recovery** | Losing PIN = operational reset |
| 4 | Evolt nutrition fields | Store in DB, **never show** | Avoid food-tracking scope creep |
| 5 | Cutting mode | Manual Settings toggle | Drives recommendation bias |

Confirm or override before Phase 2/11 implementation.

---

## 2. Structural risks

| Risk | Impact | Mitigation |
|------|--------|------------|
| Greenfield scope is large | Slow time-to-first-workout | Strict phases; Phase 4 critical path |
| Dual write (Dexie + Postgres) | Sync bugs | Idempotent client_ids; tests before polish |
| Single-owner assumptions baked into UI | Harder multi-user later | Keep `profile_id` everywhere; nullable `auth_user_id` |
| Mockups ≠ functional truth | Wasted UI work | Spec hierarchy in PRODUCT_SPEC |

---

## 3. Security weaknesses

**PIN is not real authentication.**

- Low entropy (4–6 digits); brute-forceable without rate limits.
- Protects casual access on a shared browser, not a determined attacker.
- Server must: Argon2id + pepper, lockout, HttpOnly session, private buckets, RLS.
- PIN must never live in IndexedDB or logs.
- Document in Settings: “PIN is a device gate, not bank-grade security.”

Future: Supabase Auth (email/OAuth) without rewriting domain FKs.

---

## 4. Offline complexity

| Risk | Mitigation |
|------|------------|
| Multi-device concurrent active workouts | One active session; resume prompt |
| Queue growth / quota | Coalesce mutations; warn on storage pressure |
| iOS Safari timer suspension | Store `rest_ends_at`; recompute on focus |
| False “synced” UI | Chip tied to empty queue + last ACK |

This is the hardest product engineering area after the parser.

---

## 5. PDF parser fragility

| Risk | Mitigation |
|------|------------|
| Evolt changes `v3a_5` layout | Versioned parsers; golden fixtures; `canParse` gate |
| Scrambled text order | Positional state machine, not label-adjacent regex |
| BWI `7.710` ambiguity | Explicit normalisation rule |
| No OCR for scanned photos of PDFs | v1 accepts digital Evolt exports only |

Parser is inherently brittle — treat fixtures as contract tests.

---

## 6. Recommendation-engine limitations

- Deterministic rules will miss nuance (sleep quality beyond 1–5, injury, technique video).
- Risk of user over-trusting “Increase load.”
- Mitigation: always show explanation + confidence; require approval; prefer hold when unsure.
- Do **not** claim hypertrophy from strength; muscle-group copy is performance-oriented.

---

## 7. Data-model mistakes to avoid

| Mistake | Instead |
|---------|---------|
| Entire workout as JSON blob | Normalised `workout_sets` rows |
| Encoding dumbbell as total without `load_mode` | Explicit `load_mode` |
| Deleting sets hard without tombstones | `deleted_at` for sync |
| PRs including warm-ups | Filter set_type in PR jobs |
| Sequence only in JSON with no positions | `program_sequence` table |

---

## 8. Performance risks

- Large set history charts: aggregate server-side; index `(exercise_id, completed_at)`.
- Photo exports: stream zip; don’t load all images in memory.
- Dashboard over-fetch: single aggregated endpoint.

---

## 9. Mobile UX risks

- Accidental navigation losing workout → leave guard + resume.
- Rest timer obscured by browser chrome → safe-area sticky.
- Numeric inputs and mobile keyboards → steppers.
- Fat-finger swap/skip → confirm on skip.

---

## 10. Scope creep

Watch list (reject for v1):

- Food logging “just from Evolt macros”
- Social share from summary mockup
- Calories burned
- Wearables
- AI chatbot coach
- Native apps
- Multiple scan vendors
- Auto-applying recommendations
- Perfect CV pose alignment

---

## 11. Features cut or deferred from version one

| Item | v1 stance |
|------|-----------|
| Pose-alignment overlay tooling | Ship SVG guide only |
| Multi-provider scans | Interface only |
| Full auth | Schema-ready; PIN for now |
| Share / calories UI | Cut despite mockups |
| Auto-apply recommendations | Cut |
| Manual scan entry fallback | Deferred unless parser fails in production |
| PWA push notifications | Deferred |
| Native app | Out of scope |

---

## 12. Contradictions and weak points in current materials

| Contradiction | Resolution |
|---------------|------------|
| Mockups show calories | **Do not implement** |
| Mockups show Share | **Do not implement** |
| Some mockups imply readiness /10 | **Use 1–5** |
| Mockup exercise counts ≠ program JSON | **Program JSON wins** |
| Asset pack font = Inter vs “avoid Inter” design heuristics | **Follow asset pack** |
| Build brief nav vs mobile “More” | Desktop full nav; mobile tabs + More |
| sample-body-scan vs richer PDF fields | DB stores full PDF extract; sample is subset |
| “Remember device” vs security | Convenience token hash; still require PIN after revoke/expiry |

**Technically weak areas to watch in build:**

1. Positional Evolt parsing  
2. Offline sync conflicts  
3. Rest timer on mobile browsers  
4. Volume formula for per_dumbbell / assistance consistency across UI, recs, export  
5. PIN recovery UX (operational, not self-service)

---

## 13. Recommended build order (summary)

0 tooling → 1 design shell → 2 PIN/DB → 3 program → **4 active workout/offline** → 5 sync → 6 history → 7 exercise progress → 8 weight/photos → 9 Evolt → 10 body-comp → 11 recs → 12 exports → 13 harden/deploy

---

## 14. Five hardest engineering problems

1. **Local-first sync with zero duplicate sets and safe multi-device behaviour**  
2. **Active workout UX that never loses data (timer + leave guard + resume)**  
3. **Evolt `v3a5` positional PDF extraction that stays correct**  
4. **Deterministic recommendations that feel trustworthy without overclaiming**  
5. **PIN + session security model that is honest about limitations yet usable**

---

## 15. Implementation status note

Planning documents and Evolt fixtures are produced under Phase A.  
**Production application code must not start until the owner gives a second explicit approval** after reviewing this package.
