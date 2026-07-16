# IronPath User Flows

Flows describe happy paths, offline branches, and failure interrupts. Screens named as in `SCREEN_MAP.md`.

---

## 1. First launch

```mermaid
flowchart TD
  open[Open app] --> check{Local session + remembered device?}
  check -->|No| createPin[Create PIN + confirm]
  createPin --> seed[Seed program + exercise library]
  seed -->|Online| registerDevice[Register device + store PIN hash server-side]
  seed -->|Offline| localOnly[Local vault; sync when online]
  registerDevice --> dashboard[Dashboard]
  localOnly --> dashboard
  check -->|Yes| dashboard
```

1. User opens IronPath for the first time.
2. App prompts **Create PIN** (4–6 digits) and confirmation.
3. Client seeds default program from `default-program.json` into local DB.
4. If online: server stores Argon2id PIN hash, creates profile + device row, issues HttpOnly session.
5. If offline: local encrypted/obscured vault holds pending bootstrap; syncs on reconnect.
6. Land on Dashboard (empty-state CTAs).

---

## 2. Unlocking on a new device

1. User opens app on device without remembered token.
2. PIN unlock screen.
3. Submit PIN → server verifies hash → new `devices` row → session cookie.
4. Optional “Remember this device” stores device credential (not raw PIN).
5. Hydrate local Dexie from cloud snapshot / incremental sync.
6. Enter Dashboard.

**Failure:** wrong PIN → inline error; after N failures → cooldown. Network down → cannot verify new device (show offline message; do not accept PIN-only local bypass on unknown device).

---

## 3. Starting a workout

1. Dashboard → **Start Workout** (next in sequence) **or** Workouts → pick template.
2. Readiness check-in (1–5 ×4 + optional note) → Continue **or** Skip.
3. Create `workout_sessions` row locally (status `active`); advance or hold sequence position per rules (start next increments intent; manual select does not auto-skip others unless user skips).
4. Navigate to Active Workout with template exercises/sets materialised as `workout_session_exercises` + planned `workout_sets` (incomplete).

**Skip workout:** from sequence UI → mark template skipped for this turn → point “next” at following template → optional note.

---

## 4. Logging a set

1. Expand current exercise (or it is already expanded).
2. Enter kg / reps / RIR (inputs respect `load_mode`).
3. Tap complete / check.
4. **Immediate** Dexie write: set `completed_at`, values; enqueue sync mutation.
5. UI shows Saved offline or Synced.
6. Start rest timer from exercise `rest_sec` (sticky).
7. Collapse exercise when all planned working sets done (or user marks exercise complete); expand next.

---

## 5. Logging a drop set

1. On exercise card → **Add drop set**.
2. New row with `set_type = drop`; prefill load slightly below last working set (editable).
3. Complete as normal → persists immediately.
4. Drop set counts toward session volume; excluded from PR + auto load-increase logic.

---

## 6. Going offline during a workout

```mermaid
flowchart TD
  online[Online logging] --> drop[Connection lost]
  drop --> local[Sets continue writing to Dexie]
  local --> chip[Show Saved offline]
  chip --> reconnect[Connection restored]
  reconnect --> flush[Flush mutation queue]
  flush --> idempotent[Server upsert by client_id]
  idempotent --> synced[Show Synced]
```

1. Network loss mid-session does not block inputs.
2. Rest timer continues from `rest_ends_at` timestamp (survives tab blur best-effort).
3. On reconnect, queue flushes; duplicates prevented by `client_id` unique constraint.
4. If flush fails, keep retrying with backoff; never delete local completed sets.

---

## 7. Swapping an exercise

1. Active workout → Swap on exercise header.
2. Exercise picker (library + search); optional “temporary for this session only”.
3. Replace `workout_session_exercises.exercise_id`; clear incomplete set inputs; keep completed sets attached to prior exercise row (split or archive prior row — prefer: close old row as swapped_out, insert new exercise row).
4. Previous performance loads for the **new** exercise if history exists.

---

## 8. Completing a workout

1. Finish Workout → confirm dialog (incomplete sets warning).
2. Session `status = completed`, `ended_at` set; local persist + queue.
3. Compute duration, volume, PRs, deltas, recommendations.
4. Advance rotation cursor to next template after the one just completed (if it was the expected next or user confirms advance).
5. Show Workout Summary.
6. Leave guard clears.

**Accidental back:** if session still `active`, resume from Dexie on return.

---

## 9. Editing a completed workout

1. History → session → Edit.
2. Modify sets/exercises; Save.
3. Server/local recompute: personal records, recommendations, progress aggregates.
4. Toast: “Records and recommendations updated.”

---

## 10. Importing a scan

1. Scans → Import (or Dashboard CTA).
2. User selects Evolt PDF.
3. Upload to server (or parse server-side from upload stream).
4. Detect `v3a_5` → extract → validate required fields + sanity checks.
5. Duplicate? → error “Scan already imported” with link to existing.
6. Success → store PDF in private bucket → insert `body_scans` + segments → compare to previous → update charts → navigate to scan detail / body composition.
7. No review screen on success.

**Interrupt:** invalid PDF, missing fields, parse failure, impossible values → show error, keep PDF out of library (or quarantine for support).

---

## 11. Adding a weekly weight

1. Reminder on Dashboard/Progress **or** manual entry.
2. Enter kg (+ date default today).
3. Save to `body_weight_entries` (local + sync).
4. Chart updates; reminder clears for the week (timezone Australia/Brisbane week boundary).

---

## 12. Adding progress photos

1. Photos → New set (or reminder after ~4 weeks).
2. Capture/upload Front, Side, Back (all required for a complete set; allow save incomplete with warning).
3. Apply pose guide SVG during capture (optional).
4. Date-stamp; store private; sync.
5. Comparison: pick two dates → side-by-side or slider.

---

## 13. Reviewing an exercise

1. Progress → Strength / Exercises → select exercise **or** from Needs Attention / PR.
2. View charts (weight, reps, e1RM, volume), PRs, recent sessions, recommendation.
3. Optionally approve recommendation for next session target.

---

## 14. Reviewing body composition

1. Progress opens on Body Composition.
2. Filter metric and time range on main chart.
3. Review latest scan card, deltas, goal ring to 15% BF.
4. Drill into scan detail or weigh-in history as needed.

---

## 15. Generating an export

1. Settings/More → Export.
2. Choose date range; toggles: include Evolt PDFs, photos, raw JSON.
3. Generate job → server builds PDF summary + XLSX (+ zip if binaries).
4. Download when ready; `exports` row retained for history.

**Empty range:** block with message. **Failure:** retry; no partial corrupt zip.

---

## Cross-flow rules

| Rule | Behaviour |
|------|-----------|
| Readiness | Never blocks start |
| Active session | Only one `active` session at a time; resume if exists |
| Sequence | Not weekday-based |
| Recommendations | Never auto-apply |
| PIN | Not stored plaintext; new device requires online verify |
