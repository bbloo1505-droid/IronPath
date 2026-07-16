# IronPath Database Schema

PostgreSQL via Supabase. UUIDs as primary keys. Timestamps `timestamptz`. Soft deletes via `deleted_at` where history matters. **Do not store an entire workout as one JSON blob** — each set is a row.

---

## 1. Entity relationship overview

```mermaid
erDiagram
  profiles ||--o{ devices : has
  profiles ||--o| owner_secrets : has
  profiles ||--o{ programs : owns
  programs ||--o{ workout_templates : contains
  workout_templates ||--o{ workout_template_exercises : lists
  exercises ||--o{ workout_template_exercises : referenced
  exercises ||--o{ exercise_muscles : maps
  profiles ||--o{ workout_sessions : logs
  workout_sessions ||--o{ workout_session_exercises : contains
  workout_session_exercises ||--o{ workout_sets : contains
  workout_sessions ||--o| readiness_checkins : has
  profiles ||--o{ body_scans : imports
  body_scans ||--o{ body_scan_segments : has
  profiles ||--o{ body_weight_entries : logs
  profiles ||--o{ progress_photo_sets : has
  progress_photo_sets ||--o{ progress_photos : contains
  profiles ||--o{ personal_records : has
  profiles ||--o{ recommendations : has
  profiles ||--o{ sync_events : audits
  profiles ||--o{ exports : generates
```

---

## 2. Tables

### 2.1 `profiles`

| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| display_name | text | e.g. Ben |
| height_cm | numeric(5,1) | nullable |
| timezone | text | default `Australia/Brisbane` |
| cutting_mode | boolean | default false |
| goal_body_fat_percent | numeric(4,1) | default 15 |
| sequence_cursor | int | index into active program sequence |
| auth_user_id | uuid | nullable; future Supabase Auth link |
| created_at | timestamptz | |
| updated_at | timestamptz | |

### 2.2 `owner_secrets`

| Column | Type | Notes |
|--------|------|-------|
| profile_id | uuid PK FK → profiles | |
| pin_hash | text | Argon2id |
| pin_updated_at | timestamptz | |
| failed_attempts | int | default 0 |
| lockout_until | timestamptz | nullable |

### 2.3 `devices` / `sessions`

| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| profile_id | uuid FK | |
| device_label | text | user-facing |
| remember_token_hash | text | nullable |
| session_token_hash | text | current session |
| last_seen_at | timestamptz | |
| created_at | timestamptz | |
| revoked_at | timestamptz | nullable |

### 2.4 `programs`

| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| profile_id | uuid FK | |
| name | text | Balanced Upper / Lower |
| schedule_mode | text | `rotation` |
| sequence | jsonb | ordered template ids `["upper-a",...]` **or** normalised via join — prefer `program_sequence` table below |
| is_active | boolean | |
| created_at / updated_at / deleted_at | | |

### 2.5 `program_sequence` (preferred over JSON-only sequence)

| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| program_id | uuid FK | |
| position | int | 0-based |
| workout_template_id | uuid FK | |
| UNIQUE(program_id, position) | | |

### 2.6 `workout_templates`

| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| program_id | uuid FK | |
| slug | text | `upper-a` |
| name | text | Upper A |
| sort_index | int | |
| created_at / updated_at / deleted_at | | |
| UNIQUE(program_id, slug) | | |

### 2.7 `exercises`

| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| profile_id | uuid FK | null = system seed; non-null = custom |
| name | text | |
| slug | text | |
| equipment | text | dumbbell, barbell, cable, machine, bodyweight, assisted |
| default_load_mode | text | `total` \| `per_dumbbell` \| `assistance` |
| default_rest_sec | int | nullable |
| is_custom | boolean | |
| created_at / updated_at / deleted_at | | |

### 2.8 `exercise_muscles`

| Column | Type | Notes |
|--------|------|-------|
| exercise_id | uuid FK | |
| muscle_group | text | chest, back, quads, hamstrings, glutes, shoulders, biceps, triceps, calves, core, ... |
| role | text | `primary` \| `secondary` |
| PK (exercise_id, muscle_group, role) | | |

### 2.9 `workout_template_exercises`

| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| workout_template_id | uuid FK | |
| exercise_id | uuid FK | |
| position | int | |
| target_sets | int | |
| reps_min | int | |
| reps_max | int | |
| rir_start | int | |
| rir_end | int | |
| rest_sec | int | |
| load_mode | text | override exercise default |
| notes | text | nullable |
| UNIQUE(workout_template_id, position) | | |

### 2.10 `workout_sessions`

| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| client_id | uuid | UNIQUE; client-generated |
| profile_id | uuid FK | |
| workout_template_id | uuid FK | nullable if ad-hoc |
| status | text | `active` \| `completed` \| `abandoned` |
| started_at | timestamptz | |
| ended_at | timestamptz | nullable |
| sequence_position | int | nullable snapshot |
| notes | text | |
| created_at / updated_at / deleted_at | | |

**Constraint:** at most one `active` session per profile (partial unique index).

### 2.11 `readiness_checkins`

| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| client_id | uuid UNIQUE | |
| profile_id | uuid FK | |
| workout_session_id | uuid FK UNIQUE | |
| sleep | smallint | 1–5 |
| energy | smallint | 1–5 |
| soreness | smallint | 1–5 |
| stress | smallint | 1–5 |
| note | text | |
| created_at / updated_at | | |
| CHECK sleep BETWEEN 1 AND 5 (etc.) | | |

### 2.12 `workout_session_exercises`

| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| client_id | uuid UNIQUE | |
| workout_session_id | uuid FK | |
| exercise_id | uuid FK | |
| position | int | |
| target_sets | int | |
| reps_min / reps_max / rir_start / rir_end / rest_sec | | snapshot from template |
| load_mode | text | |
| status | text | `pending` \| `active` \| `completed` \| `skipped` \| `swapped_out` |
| swapped_from_exercise_id | uuid | nullable |
| created_at / updated_at / deleted_at | | |

### 2.13 `workout_sets`

| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| client_id | uuid UNIQUE | **idempotency key** |
| workout_session_exercise_id | uuid FK | |
| set_index | int | display order |
| set_type | text | `warm_up` \| `working` \| `drop` \| `failure` |
| load_kg | numeric(6,2) | meaning depends on load_mode |
| reps | int | nullable until complete |
| rir | numeric(3,1) | nullable |
| is_completed | boolean | |
| completed_at | timestamptz | |
| is_technical_failure | boolean | default false |
| notes | text | |
| created_at / updated_at / deleted_at | | |

Indexes: `(workout_session_exercise_id, set_index)`, `(client_id)`, partial on completed working sets for PR queries.

### 2.14 `personal_records`

| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| profile_id | uuid FK | |
| exercise_id | uuid FK | |
| record_type | text | `best_load` \| `best_reps_at_load` \| `est_1rm` \| `best_volume_session` |
| value | numeric | |
| load_kg | numeric | nullable context |
| reps | int | nullable |
| workout_set_id | uuid FK | source |
| achieved_at | timestamptz | |
| created_at / updated_at / deleted_at | | |

Recomputed when history edits occur (warm-ups/drops excluded from load/reps/e1RM records).

### 2.15 `recommendations`

| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| profile_id | uuid FK | |
| exercise_id | uuid FK | |
| workout_session_id | uuid FK | source session |
| action | text | `add_reps` \| `increase_load` \| `hold_load` \| `reduce_load` \| `reduce_volume` \| `deload` \| `maintain_cutting` \| `improve_technique` |
| proposed_load_kg | numeric | nullable |
| proposed_reps_min / max | int | nullable |
| explanation | text | plain English |
| evidence jsonb | | structured inputs |
| confidence | text | `high` \| `medium` \| `low` |
| status | text | `pending` \| `approved` \| `dismissed` \| `superseded` |
| created_at / updated_at | | |

### 2.16 `body_scans`

| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| profile_id | uuid FK | |
| provider | text | `evolt_360` |
| parser_version | text | `evolt_v3a5_v1` |
| scan_taken_at | timestamptz | |
| source_filename | text | |
| source_storage_path | text | |
| content_sha256 | text | UNIQUE per profile |
| raw_text | text | |
| height_cm | numeric | |
| weight_kg | numeric | |
| body_fat_percent | numeric | |
| fat_mass_kg | numeric | |
| lean_mass_kg | numeric | |
| skeletal_muscle_mass_kg | numeric | |
| protein_kg | numeric | |
| mineral_kg | numeric | |
| total_body_water_kg | numeric | |
| intracellular_fluid_kg | numeric | |
| extracellular_fluid_kg | numeric | |
| subcutaneous_fat_mass_kg | numeric | |
| visceral_fat_mass_kg | numeric | |
| visceral_fat_area_cm2 | numeric | |
| visceral_fat_level | int | |
| bmr_kcal | numeric | |
| tee_kcal | numeric | |
| bio_age | int | |
| bwi_score | numeric | |
| abdominal_circumference_cm | numeric | |
| waist_to_hip_ratio | numeric | |
| nutrition jsonb | | optional; **not shown in UI** |
| created_at / updated_at / deleted_at | | |
| UNIQUE(profile_id, content_sha256) | | |
| UNIQUE(profile_id, scan_taken_at, weight_kg) | | secondary duplicate guard |

### 2.17 `body_scan_segments`

| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| body_scan_id | uuid FK | |
| region | text | `right_arm` \| `left_arm` \| `torso` \| `right_leg` \| `left_leg` |
| lean_mass_kg | numeric | |
| fat_mass_kg | numeric | |
| UNIQUE(body_scan_id, region) | | |

### 2.18 `body_weight_entries`

| Column | Type | Notes |
|--------|------|-------|
| id | uuid PK | |
| client_id | uuid UNIQUE | |
| profile_id | uuid FK | |
| weighed_on | date | timezone-local date |
| weight_kg | numeric(5,2) | |
| source | text | `manual` \| `evolt_scan` |
| created_at / updated_at / deleted_at | | |
| UNIQUE(profile_id, weighed_on) | | one manual entry per day |

### 2.19 `progress_photo_sets` / `progress_photos`

**Sets:** id, client_id, profile_id, taken_on date, notes, created_at, updated_at, deleted_at  

**Photos:** id, photo_set_id, pose (`front`\|`side`\|`back`), storage_path, width, height, created_at, deleted_at  
UNIQUE(photo_set_id, pose)

### 2.20 `sync_events`

Audit/debug: id, profile_id, device_id, direction (`push`\|`pull`), payload_summary jsonb, status, error, created_at.

### 2.21 `exports`

id, profile_id, range_start, range_end, options jsonb, status, storage_path, created_at, completed_at, error.

---

## 3. Soft-delete decisions

| Entity | Soft delete? | Reason |
|--------|--------------|--------|
| Sets, sessions, exercises, scans, photos, weights | Yes | History + sync tombstones |
| Recommendations | Status machine preferred; soft delete optional | |
| owner_secrets | No | Replace in place |
| sync_events | No (append-only) | Retain for debug; prune by age job |

Clients must sync `deleted_at` tombstones.

---

## 4. Example records

### Workout set (working, per dumbbell)

```json
{
  "id": "a1000000-0000-4000-8000-000000000001",
  "client_id": "c1000000-0000-4000-8000-000000000001",
  "set_index": 1,
  "set_type": "working",
  "load_kg": 30.0,
  "reps": 10,
  "rir": 2,
  "is_completed": true
}
```

### Body scan (from fixture 15257566)

```json
{
  "provider": "evolt_360",
  "parser_version": "evolt_v3a5_v1",
  "scan_taken_at": "2026-07-14T10:38:00+10:00",
  "weight_kg": 78.0,
  "body_fat_percent": 22.4,
  "lean_mass_kg": 60.5,
  "fat_mass_kg": 17.5,
  "skeletal_muscle_mass_kg": 33.5,
  "visceral_fat_level": 8,
  "abdominal_circumference_cm": 89.3
}
```

---

## 5. Row-level security strategy

- Enable RLS on all profile-owned tables.
- v1 session: server uses service role after verifying owner session cookie; **or** set `request.jwt.claim.profile_id` via custom JWT.
- Policies: `profile_id = current_profile_id()`.
- Storage: policies require authenticated owner path prefix `profile_id/...`.
- No anon public read.

When migrating to Supabase Auth: replace `current_profile_id()` with lookup from `auth.uid()`.

---

## 6. Migration order

1. `profiles`, `owner_secrets`, `devices`
2. `exercises`, `exercise_muscles`
3. `programs`, `workout_templates`, `program_sequence`, `workout_template_exercises`
4. `workout_sessions`, `readiness_checkins`, `workout_session_exercises`, `workout_sets`
5. `personal_records`, `recommendations`
6. `body_scans`, `body_scan_segments`, `body_weight_entries`
7. `progress_photo_sets`, `progress_photos`
8. `sync_events`, `exports`
9. RLS policies + indexes
10. Seed migration from `default-program.json`

---

## 7. Derived metrics

Prefer **computed on read or materialised asynchronously**, not denormalised blobs:

- Session volume = sum(`load_kg * reps`) for completed working + drop (apply load_mode multipliers: per_dumbbell ×2 for volume equivalence documented in domain code; assistance volume rules documented separately).
- e1RM = Epley or Brzycki on best working set (exclude warm-up/drop).

Document exact volume formula in domain module to keep export and UI consistent.
