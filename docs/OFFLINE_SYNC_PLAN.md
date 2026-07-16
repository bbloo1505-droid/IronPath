# IronPath Offline Sync Plan

## Goals

1. Completing a set never depends on network.
2. Refresh / crash / backgrounding must not lose active workout data.
3. Multi-device sync without duplicating sets.
4. Clear UX: **Saved offline** → **Syncing** → **Synced**.

---

## 1. Local database (Dexie)

Database name: `ironpath_v1`.

### Tables (IndexedDB object stores)

| Store | Key | Purpose |
|-------|-----|---------|
| `meta` | string | schemaVersion, profileId, lastPullAt, syncState |
| `sessions` | client_id | workout_sessions mirror |
| `sessionExercises` | client_id | |
| `sets` | client_id | **source of truth while offline** |
| `readiness` | client_id | |
| `mutationQueue` | id (auto++) | pending ops |
| `pullCache` | composite | templates, exercises, scans summaries for offline read |
| `activeRest` | `current` | rest_ends_at, exerciseClientId, setClientId |

All client-authored entities include: `client_id`, `updated_at`, `deleted_at`, `sync_status` (`pending` \| `synced` \| `conflict`).

---

## 2. Client-generated IDs

- Use `crypto.randomUUID()` for every new session, exercise row, set, readiness, weight, photo set.
- Server primary `id` may equal `client_id` (recommended) **or** map `id` ↔ `client_id` with UNIQUE(`client_id`).
- **Recommendation:** use the same UUID for `id` and `client_id` to simplify.

---

## 3. Sync queue

Each mutation:

```ts
type Mutation = {
  id: string;              // uuid
  clientId: string;        // entity client_id
  entity:
    | "workout_session"
    | "workout_session_exercise"
    | "workout_set"
    | "readiness_checkin"
    | "body_weight_entry"
    | "progress_photo_set"
    | "program"
    | "recommendation_status";
  op: "upsert" | "delete";
  payload: object;         // full row snapshot
  idempotencyKey: string;  // `${entity}:${clientId}:${op}:${payloadHash}` or simply entity+clientId+updatedAt
  createdAt: string;
  attempts: number;
  lastError?: string;
};
```

**Enqueue rules:**

- On every local write, upsert entity store then push mutation (coalesce: replace queued mutation for same `clientId` if not yet in-flight).
- Completing a set always enqueues immediately.

---

## 4. Idempotency

- Server: `INSERT ... ON CONFLICT (client_id) DO UPDATE` when `incoming.updated_at >= existing.updated_at`.
- If incoming older: accept as ACK, no overwrite (or return conflict code).
- Never create a second row for the same `client_id`.

---

## 5. Conflict resolution

| Entity | Policy |
|--------|--------|
| `workout_sets` | LWW by `updated_at` on same `client_id`; never merge field-wise across different client_ids |
| New sets from two devices | Both kept (different client_ids) — user may see extras; editor can delete |
| `workout_sessions` metadata | LWW; if both devices complete same session, prefer earliest `ended_at` + union of sets |
| Program edits | LWW + toast “Program updated on another device” |
| Body scans | Server-authoritative; imports online-only in v1 |
| Photos / weights | LWW by `updated_at`; unique day for weights may reject duplicate date |

**v1 simplification:** only one active workout; starting a workout while another device has `active` → pull first; if conflict, block second start with resume prompt.

---

## 6. Failed sync recovery

1. Exponential backoff: 1s, 2s, 5s, 15s, 30s, 60s (cap).
2. Retain mutations indefinitely until ACK (storage quota monitoring).
3. On 401: clear session → PIN unlock; do not drop queue.
4. On 409/validation: mark mutation `conflict`, surface in UI for that entity, allow manual edit/retry.
5. “Retry sync” button in Settings.

---

## 7. Retry strategy

- Online event + interval (15s) + after each local write (debounced 300ms).
- Batch up to 100 mutations per request.
- Server returns per-item ACK/NACK.
- Successful items removed from queue; entity `sync_status = synced`.

---

## 8. Offline UI states

| State | When | UI |
|-------|------|-----|
| Saved offline | Local write OK, mutation queued | Amber/muted chip |
| Syncing | Flush in flight | Spinner chip |
| Synced | Queue empty for session | Green/muted “Synced” |
| Sync error | NACK / network | Red chip + retry |

Active workout header always shows status. Non-blocking.

---

## 9. Multi-device collisions

Scenarios:

1. **Phone logging sets, desktop idle** — fine; desktop pulls on focus.
2. **Two devices editing completed workout** — LWW fields; warn; prefer opening editor only when synced.
3. **Duplicate finish** — both send `completed`; server keeps status completed; `ended_at` min().
4. **Program reorder offline on both** — LWW; document risk in Settings.

---

## 10. Interrupted workout recovery

On app boot:

1. Dexie query `sessions` where `status === 'active'`.
2. If found → prompt “Resume Upper A?” or auto-route to `/workouts/active`.
3. Restore rest timer if `activeRest.rest_ends_at > now`.

Beforeunload / `pagehide`: flush Dexie (already sync writes); attempt `navigator.sendBeacon` sync optional.

Leave guard: confirm abandon vs keep active.

---

## 11. Protection against duplicate synced sets

1. UNIQUE(`client_id`) on server.
2. Client coalescing of queue entries.
3. Integration test: complete set offline → sync twice → one row.
4. Export/QA query: `SELECT client_id, COUNT(*) FROM workout_sets GROUP BY 1 HAVING COUNT(*) > 1` must be empty.

---

## 12. Pull sync

`GET /api/sync/pull?since=ISO`

Returns changed rows for: templates, exercises, sessions (completed), sets, scans, weights, photos metadata, recommendations.

Client upserts into Dexie pullCache / entity stores without wiping pending local newer rows.

---

## 13. Data-integrity tests (required)

See `TEST_PLAN.md`. Minimum:

- Offline complete 10 sets → kill tab → resume → all present.
- Sync twice → no dupes.
- Edit set offline then online conflicting update → LWW honour timestamps.
- Soft-delete set offline → tombstone syncs → other device hides set.

---

## 14. Online-only operations (v1)

- Evolt PDF import (needs server parser)
- Export generation
- New device PIN verification

These show an explicit “Connect to internet” message when offline.
