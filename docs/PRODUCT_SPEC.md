# IronPath Product Specification

**Version:** 1.0 (planning)  
**Working title:** IronPath  
**Audience:** Single personal user  
**Platform:** Responsive web app (mobile-first browser bookmark; not a native app)

---

## 1. Product goals

1. Provide a premium, high-contrast personal weight-training log that is fast enough to use mid-set on a phone.
2. Track the full training loop: rotating program → readiness → active workout → summary → history edits → progression recommendations.
3. Track body composition over time via weekly weigh-ins, Evolt 360 scan imports, and progress photos.
4. Work reliably with poor or no connectivity during workouts; sync safely when online.
5. Keep the product private, focused, and free of social, nutrition, and cardio noise.

---

## 2. Non-goals (version one)

IronPath must **not** include:

- Food / calorie / macro tracking UI (Evolt nutrition fields may be stored but never displayed)
- Cardio tracking or step counts
- Social feeds, sharing, public profiles, or trainer marketplaces
- Wearable integrations
- Gamified badges or streaks-as-product
- A general AI chatbot
- Multi-tenant public accounts
- Native iOS/Android apps

Mockup elements that contradict these non-goals (calories burned, Share buttons, readiness out of 10) are visual placeholders only and must not be implemented.

---

## 3. User profile

| Attribute | Assumption |
|-----------|------------|
| Users | Exactly one private owner |
| Training style | Hypertrophy-focused upper/lower rotation |
| Units | Kilograms, centimetres |
| Locale / timezone default | Australia/Brisbane (`+10`) |
| Goal | Reach ~15% body fat while improving strength performance |
| Devices | Phone browser (primary) + desktop browser |
| Access | Owner PIN on new devices; remembered device after unlock |

---

## 4. Functional requirements

### 4.1 Programs and workouts

- Default program: **Upper A → Lower A → Upper B → Lower B** (sequence rotation, not weekday-tied).
- Seed from `data/default-program.json` (sets, rep ranges, RIR targets, rest times, `loadMode: assistance` where specified).
- User can: start next in sequence, pick another workout, skip, reorder rotation, edit templates, temporarily replace exercises, add custom exercises.

### 4.2 Active workout (highest priority)

- One scrolling page with collapsible exercise cards.
- Current exercise expanded; completed collapsed with summary; upcoming collapsed.
- Show previous-session performance.
- Inputs: kg, reps, RIR.
- Load modes:
  - Dumbbell: weight **per dumbbell**
  - Barbell: **total** weight including bar
  - Assisted dips/pull-ups: **assistance** weight; lower assistance = improvement
- Set types: warm-up, working, drop, failure.
- Complete-set action; automatic sticky rest timer; offline/synced status.
- Add warm-up / working / drop sets; skip / swap / reorder exercises; finish workout.
- Guard against accidental loss of an active workout.

### 4.3 Set classification rules

| Type | Stored | PRs | e1RM | Progression decisions | Working-set volume |
|------|--------|-----|------|-----------------------|--------------------|
| Warm-up | Yes | No | No | No | No |
| Working | Yes | Yes | Yes | Yes | Yes |
| Drop | Yes | No | No | No (load increase) | Yes (workload) |
| Failure | Yes | Yes* | Yes* | Caution | Yes |

\*Failure sets may update PRs if load/reps exceed prior best; recommendations treat technical failure as a technique flag, not pure progression signal.

### 4.4 Readiness

Before starting: Sleep, Energy, Soreness, Stress each **1–5**, optional note.  
Score influences analysis and recommendations; **never blocks** training.

### 4.5 Post-workout summary

Duration, exercises completed, working sets, total volume, PRs, strongest improvements, declines, muscle groups trained, readiness vs performance, next-session recommendations, exercises needing attention.

### 4.6 Dashboard

Prioritise: next workout + Start, sequence, latest body composition + main graph, top improvements, needs attention, recent PRs, latest scan, weekly weigh-in reminder, progress-photo reminder, sync status when relevant. Do not overcrowd.

### 4.7 Progress

- Default tab: **Body Composition** — weight, BF%, fat/lean/SMM, visceral fat, abdominal circumference, goal progress to 15% BF, scan comparisons, weekly weights, photo comparisons.
- One main graph with metric filters; compatible kg metrics may overlay; % and circumference use separate scale/view.
- **Exercise Progress:** working-weight trend, reps, e1RM, volume, best set, recent sessions, PRs, next recommendation.

### 4.8 Progress intelligence

Statuses: Improving / Maintaining / Needs attention / Insufficient data.  
Wording must not claim physical muscle growth from strength alone. Prefer: “Chest training performance is improving,” “Insufficient scan data to confirm muscle growth.”

### 4.9 Body-scan import

- Support exact Evolt 360 PDF layout `v3a_5` (fixtures in `fixtures/evolt/`).
- Upload → validate → extract → store original PDF → prevent duplicates → save without review UI → compare to previous → update charts.
- Interrupt only on invalid format, missing required fields, extraction failure, or impossible values.

### 4.10 Weekly check-in and photos

- Weekly: body weight in kg only (no manual circumferences).
- Photos: front / side / back, every four weeks, private, date-stamped, side-by-side + slider comparison; pose-alignment SVG guide (full overlay tooling deferred if needed).

### 4.11 Access and sync

- One private user; 4–6 digit owner PIN (never plaintext).
- PIN required on new device; cloud sync phone ↔ desktop; automatic cloud backups via Supabase.
- Schema ready for full authentication later without rewrite.

### 4.12 Offline

Local-first set logging (IndexedDB/Dexie), immediate persist after every set, background sync, conflict handling, Saved offline / Synced UI, interrupted-workout recovery, no duplicate synced sets.

### 4.13 Export

Manual Progress Review Pack for a date range: PDF summary, XLSX workbook, optional original Evolt PDFs, optional photos, optional raw JSON. Workbook sheets: Workouts, Sets, Exercises, Programs, Body scans, Segmental body data, Weekly weights, Readiness, Recommendations, Personal records.

### 4.14 Recommendations

Deterministic rules engine (not external AI). Considers last 3–5 performances, load, reps, RIR, totals, e1RM trend, exercise type, weight increment, missed sessions, readiness, declines, assisted vs free, drop/failure flags. Outputs: add reps, increase/hold/reduce load, reduce volume, deload, maintain while cutting, improve technique. Every recommendation has a plain-English explanation and requires approval before altering next targets.

---

## 5. Non-functional requirements

| Area | Requirement |
|------|-------------|
| Performance | Completing a set must feel instant (&lt;100ms to local persist feedback) |
| Reliability | Never lose a completed set due to network loss |
| Responsiveness | Mobile &lt;720px, tablet 720–1099, desktop ≥1100; max width 1440px |
| Accessibility | Keyboard usable; 44px min touch targets; respect `prefers-reduced-motion`; do not rely on colour alone |
| Security | PIN hashed (Argon2id); HttpOnly session; private storage buckets; document PIN limitations |
| Privacy | Progress photos and scan PDFs private by default |
| Observability | Client + server error logging (e.g. Sentry-ready hooks) |
| Backups | Supabase continuous backups + export pack as user-controlled backup |

---

## 6. Version-one scope

In scope:

- PIN unlock + remembered device
- Dashboard, program builder, readiness, active workout, summary, history editor
- Exercise library/detail, body composition, exercise progress
- Evolt `v3a_5` import, scan history/detail
- Weekly weigh-in, progress photos + comparisons
- Offline workout logging + sync
- Recommendation engine (deterministic)
- Progress Review Pack export
- Settings (PIN change, cutting mode toggle, reminders, timezone)

Out of scope for v1 (see also `RISKS_AND_DECISIONS.md`):

- Multi-user / OAuth
- Non-Evolt scan providers
- Automatic application of recommendations
- Native apps
- Food UI, Share, calories from mockups
- Full pose-alignment computer vision

---

## 7. Future scope

- Email/OAuth authentication replacing PIN gate
- Additional scan parsers (DEXA, InBody, etc.) behind same interface
- Multi-program libraries and mesocycle planning
- Optional coach read-only share links
- Push notifications for rest timer / weigh-in (PWA)
- Richer photo alignment tools
- Team or family profiles

---

## 8. Acceptance criteria (version one)

1. User can unlock with PIN and use the app on phone and desktop with synced data.
2. Default four-workout rotation is seeded and editable; next workout advances by sequence, not weekday.
3. User can complete a full Upper A session offline; all sets survive refresh and sync without duplication when online.
4. Warm-up sets never appear in PRs, e1RM, progression decisions, or working volume totals.
5. Drop sets contribute to volume but not PRs or automatic load-increase decisions.
6. Assisted pull-up: recording lower assistance over time is treated as improvement.
7. Both fixture Evolt PDFs import successfully, store originals, reject duplicates, and update body-composition charts.
8. Invalid/non-Evolt PDFs are rejected with a clear error; no silent wrong saves.
9. Dashboard shows next workout, start CTA, sequence, body-comp snapshot, improvements, attention items, and sync state without clutter.
10. Recommendations appear with explanations and do not change targets until approved.
11. Export pack generates PDF + XLSX for a selected range.
12. UI matches IronPath dark/blue design tokens and reference layouts (functional truth over mockup placeholder numbers).

---

## 9. Source-of-truth hierarchy

When documents or mockups conflict:

1. This product spec + build brief non-negotiables  
2. `default-program.json` for training numbers  
3. Screen/component specs in the asset pack  
4. Reference images for layout density and visual hierarchy  
5. Mockup placeholder copy/numbers (lowest priority)
