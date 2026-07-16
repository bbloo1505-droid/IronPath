# IronPath Recommendation Engine

Deterministic rules engine. **No external AI dependency.** Recommendations never auto-alter the program; user must approve.

---

## 1. Inputs

For each exercise after a completed session (or on demand):

| Input | Source |
|-------|--------|
| Last 3–5 comparable performances | Completed **working** sets only (exclude warm-up; exclude drop for progression load decisions) |
| Template targets | reps_min/max, rir_start/end, rest |
| Load mode | total / per_dumbbell / assistance |
| Equipment increment | Settings or defaults (barbell 2.5 kg, DB 2 kg, machine 2.5–5 kg, assistance 2.5–5 kg) |
| Readiness | Latest check-in + recent average |
| Missed sessions | Days since last performance of exercise |
| Cutting mode | `profiles.cutting_mode` |
| Technical failure flags | `workout_sets.is_technical_failure` |
| Trend | Slope of best-set e1RM or top-set load×reps over window |

### Comparable set definition

Same `exercise_id`, `set_type = working`, `is_completed`, similar RIR band (±1 of target), not during deload-tagged sessions.

---

## 2. Outputs

```ts
type RecAction =
  | "add_reps"
  | "increase_load"
  | "hold_load"
  | "reduce_load"
  | "reduce_volume"
  | "deload"
  | "maintain_cutting"
  | "improve_technique";

type Recommendation = {
  action: RecAction;
  proposed_load_kg?: number;
  proposed_reps_min?: number;
  proposed_reps_max?: number;
  proposed_sets?: number;
  explanation: string;
  evidence: Record<string, unknown>;
  confidence: "high" | "medium" | "low";
};
```

---

## 3. Scoring helpers

```
effective_load(set):
  if assistance: return -load_kg   // lower assistance => higher effective
  if per_dumbbell: return load_kg  // compare per-hand; volume uses ×2 elsewhere
  return load_kg

best_set(session): max by (effective_load, reps, -rir)

e1rm(load, reps): load * (1 + reps/30)   // Epley; skip if reps > 12 use capped or session best ≤12

performance_score(set): effective_load * reps * rir_factor(rir)
  rir_factor: closer to target RIR => 1.0; much easier (high RIR) => downweight progression signal
```

---

## 4. Core decision pipeline (pseudocode)

```
function recommend(exercise, history, template, ctx):
  working = last_n_sessions(history, 5).working_sets
  if working.sessions < 2:
    return hold_load(confidence=low,
      "Not enough recent working sets to recommend a change.")

  last = latest_session(working)
  top = best_sets_per_session(last)  // typically first 1–2 working sets

  if any(technical_failure in last):
    return improve_technique(confidence=high,
      "A set was marked as technical failure. Keep the load and clean up form before progressing.")

  if ctx.cutting_mode and trend_flat_or_small_loss(working):
    return maintain_cutting(confidence=medium,
      "Cutting mode is on. Holding load while you lose fat protects performance.")

  declines = count_consecutive_declines(working)  // best-set score down
  readiness = composite_readiness(ctx)  // mean of sleep,energy,(6-soreness),(6-stress) on 1–5

  if declines >= 2 and readiness <= 2.5:
    return deload(confidence=high,
      "Performance has declined across recent sessions while readiness is low. Take a deload: reduce load ~10% or sets by 1.")

  if declines >= 3:
    return reduce_volume_or_load(declines, readiness)

  // Progression — double progression
  hit_top = all top sets: reps >= template.reps_max AND rir <= template.rir_end + 0.5
  hit_solid = median reps >= midpoint(reps_min,reps_max) AND rir <= template.rir_start

  if hit_top and not ctx.cutting_mode:
    if load_mode == assistance:
      new_load = max(0, last.load - increment)
      return increase_load(proposed_load=new_load,  // conceptually "harder"
        "You hit the top of the rep range at target RIR. Reduce assistance by {increment} kg.")
    else:
      new_load = last.load + increment
      return increase_load(proposed_load=new_load,
        "You hit {reps_max} reps at RIR {rir}. Increase load by {increment} kg next time.")

  if hit_solid:
    return add_reps(
      "Reps are solid inside the range. Aim for +1–2 reps per set at the same load.")

  if underperformed(last, template):  // reps < reps_min or rir >> target with low reps
    if readiness <= 2.5:
      return reduce_load("Under target with low readiness. Drop load one increment and hit the rep range cleanly.")
    return hold_load("Missed the rep target. Repeat the same load and earn the range before increasing.")

  return hold_load(confidence=medium, "Keep the current targets and match last session’s best sets.")
```

### Assisted exercise progression

- Always compare **assistance** such that **lower kg assistance = improvement**.
- “Increase load” action for assistance means **decrease assistance weight** by one increment.
- Explanation must say “reduce assistance”, never “add weight” ambiguously.

### Drop-set treatment

- Ignored for hit_top / load-increase decisions.
- May inform `reduce_volume` if excessive drop-set fatigue coincides with declines (optional secondary signal).

### Failure handling

- True muscular failure at end of last working set with good form can still allow PR; progression still prefers leaving 0–1 RIR unless template ends at 0.
- Technical failure → `improve_technique` overrides progression.

### Fat-loss / cutting

- Prefer `maintain_cutting` or `hold_load` / `add_reps` over `increase_load`.
- Allow `increase_load` only on clear high-confidence hit_top with readiness ≥ 3.5.

### Plateau detection

- If ≥4 sessions with no +reps and no +load and not cutting → `add_reps` or tiny load bump once; if still stuck → `reduce_volume` then rebuild.

### Missed sessions

- If gap &gt; 14 days: `hold_load` or `-1 increment` with explanation “Time off — re-establish the prior load before progressing.”

---

## 5. Confidence levels

| Confidence | Criteria |
|------------|----------|
| high | ≥3 sessions, consistent RIR logging, clear rule match |
| medium | 2 sessions or mixed RIR quality |
| low | &lt;2 sessions, missing RIR, or conflicting signals |

UI must show confidence.

---

## 6. Explanation generation

Templates (fill slots from evidence):

- “You hit {reps} reps at {load} kg with RIR {rir}, which is the top of your {reps_min}–{reps_max} target. Next: {action_text}.”
- “Best-set performance dropped for {n} sessions in a row. Sleep/energy are low. Next: deload.”
- “Assistance dropped from {old} kg to {new} kg while reps held — strength is improving on this movement.”

Every recommendation stores `evidence` JSON: session ids, loads, reps, RIR list, rule id.

---

## 7. Example scenarios

### A — Incline DB press progression

- Template: 3×6–10, RIR 2→1, per_dumbbell  
- Last: 30×10@2, 30×9@1, 30×8@1  
- → `increase_load` to 32 kg/hand (if increment 2), confidence high  
- Explanation: hit top of range on set 1 at target RIR.

### B — Assisted pull-up

- Last three: assistance 40→35→35, reps 8–10  
- Hit top at 35 → propose assistance **32.5 or 30**, action `increase_load` (harder)  
- Explanation uses “reduce assistance”.

### C — Cutting hold

- cutting_mode true; hit 10 reps  
- → `maintain_cutting` keep 30 kg, optional add_reps preference  
- Do not bump load.

### D — Decline + low readiness

- Two sessions worse best-set; sleep 2, energy 2  
- → `deload` −10% load or −1 set.

### E — Drop sets only “PR”

- Working sets mediocre; drop set heavy  
- → PR engine ignores drop; recommendation based on working sets only → `hold_load` or `add_reps`.

### F — Insufficient data

- First time exercise  
- → `hold_load`, confidence low.

---

## 8. Approval flow

1. Engine writes `recommendations` rows `status=pending` after workout complete.
2. Summary UI shows cards with Approve / Dismiss.
3. Approve → status `approved`; next session materialisation prefers proposed targets for that exercise.
4. Dismiss → `dismissed`; template defaults remain.
5. Never rewrite `workout_templates` without explicit program-builder edit.

---

## 9. Muscle-group summaries (related intelligence)

Separate from per-exercise recs; used on Dashboard / Progress:

- Aggregate exercise statuses → muscle group Improving / Maintaining / Needs attention / Insufficient data.
- If segmental lean mass available from Evolt: may **support** wording (“scan lean mass for legs is up”) but **never** claim hypertrophy from strength alone.
- Minimum: 2 exercises mapping primary to group with ≥2 sessions each for group-level Improving.

---

## 10. Rule id registry (for tests)

| Rule ID | Action |
|---------|--------|
| `R_MIN_DATA` | hold_load |
| `R_TECH_FAIL` | improve_technique |
| `R_CUT_HOLD` | maintain_cutting |
| `R_DELOAD_READY` | deload |
| `R_DOUBLE_PROG_LOAD` | increase_load |
| `R_DOUBLE_PROG_REPS` | add_reps |
| `R_UNDER_HOLD` | hold_load |
| `R_UNDER_REDUCE` | reduce_load |
| `R_TIME_OFF` | hold_load / reduce_load |
| `R_PLATEAU` | reduce_volume |
