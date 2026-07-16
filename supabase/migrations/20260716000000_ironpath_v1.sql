-- IronPath v1 schema
-- Project: aznuixxleasapabqwxej
-- Single-owner profile bootstrap UUID (stable for app + seeds)

create extension if not exists "pgcrypto";

-- Fixed owner profile id used by the app until multi-user auth
-- 11111111-1111-4111-8111-111111111111

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  display_name text not null default 'Owner',
  height_cm numeric(5,1),
  timezone text not null default 'Australia/Brisbane',
  cutting_mode boolean not null default false,
  goal_body_fat_percent numeric(4,1) not null default 15,
  sequence_cursor integer not null default 0,
  auth_user_id uuid unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.owner_secrets (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  pin_hash text not null,
  pin_salt text not null,
  pin_updated_at timestamptz not null default now(),
  failed_attempts integer not null default 0,
  lockout_until timestamptz
);

create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  device_label text not null default 'Device',
  remember_token_hash text,
  session_token_hash text,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index if not exists devices_profile_idx on public.devices(profile_id);

create table if not exists public.programs (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  schedule_mode text not null default 'rotation',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.workout_templates (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs(id) on delete cascade,
  slug text not null,
  name text not null,
  sort_index integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (program_id, slug)
);

create table if not exists public.program_sequence (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null references public.programs(id) on delete cascade,
  position integer not null,
  workout_template_id uuid not null references public.workout_templates(id) on delete cascade,
  unique (program_id, position)
);

create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id) on delete cascade,
  name text not null,
  slug text not null,
  equipment text not null default 'other',
  default_load_mode text not null default 'total'
    check (default_load_mode in ('total', 'per_dumbbell', 'assistance')),
  default_rest_sec integer,
  is_custom boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists exercises_slug_idx on public.exercises(slug);

create table if not exists public.exercise_muscles (
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  muscle_group text not null,
  role text not null check (role in ('primary', 'secondary')),
  primary key (exercise_id, muscle_group, role)
);

create table if not exists public.workout_template_exercises (
  id uuid primary key default gen_random_uuid(),
  workout_template_id uuid not null references public.workout_templates(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id),
  position integer not null,
  target_sets integer not null,
  reps_min integer not null,
  reps_max integer not null,
  rir_start integer not null,
  rir_end integer not null,
  rest_sec integer not null,
  load_mode text not null default 'total'
    check (load_mode in ('total', 'per_dumbbell', 'assistance')),
  notes text,
  unique (workout_template_id, position)
);

create table if not exists public.workout_sessions (
  id uuid primary key,
  client_id uuid not null unique,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  workout_template_id text,
  template_name text,
  status text not null check (status in ('active', 'completed', 'abandoned')),
  started_at timestamptz not null,
  ended_at timestamptz,
  sequence_position integer,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create unique index if not exists one_active_session_per_profile
  on public.workout_sessions(profile_id)
  where status = 'active' and deleted_at is null;

create table if not exists public.readiness_checkins (
  id uuid primary key,
  client_id uuid not null unique,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  workout_session_id uuid not null unique references public.workout_sessions(id) on delete cascade,
  sleep smallint not null check (sleep between 1 and 5),
  energy smallint not null check (energy between 1 and 5),
  soreness smallint not null check (soreness between 1 and 5),
  stress smallint not null check (stress between 1 and 5),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workout_session_exercises (
  id uuid primary key,
  client_id uuid not null unique,
  workout_session_id uuid not null references public.workout_sessions(id) on delete cascade,
  exercise_id uuid references public.exercises(id),
  exercise_name text not null,
  position integer not null,
  target_sets integer not null,
  reps_min integer not null,
  reps_max integer not null,
  rir_start integer not null,
  rir_end integer not null,
  rest_sec integer not null,
  load_mode text not null default 'total'
    check (load_mode in ('total', 'per_dumbbell', 'assistance')),
  status text not null default 'pending'
    check (status in ('pending', 'active', 'completed', 'skipped', 'swapped_out')),
  swapped_from_exercise_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.workout_sets (
  id uuid primary key,
  client_id uuid not null unique,
  workout_session_exercise_id uuid not null references public.workout_session_exercises(id) on delete cascade,
  set_index integer not null,
  set_type text not null check (set_type in ('warm_up', 'working', 'drop', 'failure')),
  load_kg numeric(6,2),
  reps integer,
  rir numeric(3,1),
  is_completed boolean not null default false,
  completed_at timestamptz,
  is_technical_failure boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists workout_sets_session_exercise_idx
  on public.workout_sets(workout_session_exercise_id, set_index);

create table if not exists public.personal_records (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id),
  record_type text not null,
  value numeric not null,
  load_kg numeric,
  reps integer,
  workout_set_id uuid references public.workout_sets(id),
  achieved_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.recommendations (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  exercise_id uuid references public.exercises(id),
  workout_session_id uuid references public.workout_sessions(id),
  action text not null,
  proposed_load_kg numeric,
  proposed_reps_min integer,
  proposed_reps_max integer,
  explanation text not null,
  evidence jsonb not null default '{}'::jsonb,
  confidence text not null default 'medium'
    check (confidence in ('high', 'medium', 'low')),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'dismissed', 'superseded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.body_scans (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null default 'evolt_360',
  parser_version text not null,
  scan_taken_at timestamptz not null,
  source_filename text,
  source_storage_path text,
  content_sha256 text not null,
  raw_text text,
  height_cm numeric,
  weight_kg numeric,
  body_fat_percent numeric,
  fat_mass_kg numeric,
  lean_mass_kg numeric,
  skeletal_muscle_mass_kg numeric,
  protein_kg numeric,
  mineral_kg numeric,
  total_body_water_kg numeric,
  intracellular_fluid_kg numeric,
  extracellular_fluid_kg numeric,
  subcutaneous_fat_mass_kg numeric,
  visceral_fat_mass_kg numeric,
  visceral_fat_area_cm2 numeric,
  visceral_fat_level integer,
  bmr_kcal numeric,
  tee_kcal numeric,
  bio_age integer,
  bwi_score numeric,
  abdominal_circumference_cm numeric,
  waist_to_hip_ratio numeric,
  nutrition jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (profile_id, content_sha256),
  unique (profile_id, scan_taken_at, weight_kg)
);

create table if not exists public.body_scan_segments (
  id uuid primary key default gen_random_uuid(),
  body_scan_id uuid not null references public.body_scans(id) on delete cascade,
  region text not null
    check (region in ('right_arm', 'left_arm', 'torso', 'right_leg', 'left_leg')),
  lean_mass_kg numeric,
  fat_mass_kg numeric,
  unique (body_scan_id, region)
);

create table if not exists public.body_weight_entries (
  id uuid primary key,
  client_id uuid not null unique,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  weighed_on date not null,
  weight_kg numeric(5,2) not null,
  source text not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (profile_id, weighed_on)
);

create table if not exists public.progress_photo_sets (
  id uuid primary key,
  client_id uuid not null unique,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  taken_on date not null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.progress_photos (
  id uuid primary key default gen_random_uuid(),
  photo_set_id uuid not null references public.progress_photo_sets(id) on delete cascade,
  pose text not null check (pose in ('front', 'side', 'back')),
  storage_path text not null,
  width integer,
  height integer,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (photo_set_id, pose)
);

create table if not exists public.sync_events (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  device_id uuid references public.devices(id),
  direction text not null check (direction in ('push', 'pull')),
  payload_summary jsonb not null default '{}'::jsonb,
  status text not null,
  error text,
  created_at timestamptz not null default now()
);

create table if not exists public.exports (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  range_start date not null,
  range_end date not null,
  options jsonb not null default '{}'::jsonb,
  status text not null default 'pending',
  storage_path text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  error text
);

create table if not exists public.app_meta (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

-- Bootstrap owner profile
insert into public.profiles (
  id, display_name, timezone, goal_body_fat_percent, sequence_cursor
) values (
  '11111111-1111-4111-8111-111111111111',
  'Ben',
  'Australia/Brisbane',
  15,
  0
) on conflict (id) do nothing;

-- Storage buckets (private)
insert into storage.buckets (id, name, public)
values
  ('evolt-pdfs', 'evolt-pdfs', false),
  ('progress-photos', 'progress-photos', false),
  ('exports', 'exports', false)
on conflict (id) do nothing;

-- RLS: enabled; app uses service role on server after PIN session check.
-- Policies keep data locked down for anon/authenticated direct access.

alter table public.profiles enable row level security;
alter table public.owner_secrets enable row level security;
alter table public.devices enable row level security;
alter table public.programs enable row level security;
alter table public.workout_templates enable row level security;
alter table public.program_sequence enable row level security;
alter table public.exercises enable row level security;
alter table public.exercise_muscles enable row level security;
alter table public.workout_template_exercises enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.readiness_checkins enable row level security;
alter table public.workout_session_exercises enable row level security;
alter table public.workout_sets enable row level security;
alter table public.personal_records enable row level security;
alter table public.recommendations enable row level security;
alter table public.body_scans enable row level security;
alter table public.body_scan_segments enable row level security;
alter table public.body_weight_entries enable row level security;
alter table public.progress_photo_sets enable row level security;
alter table public.progress_photos enable row level security;
alter table public.sync_events enable row level security;
alter table public.exports enable row level security;
alter table public.app_meta enable row level security;

-- No permissive policies for anon/authenticated — server uses service role.
-- Future: add policies keyed off auth.uid() -> profiles.auth_user_id
