import type { LoadMode, SetType } from "@/lib/domain/types";

export type MetaRow = {
  key: string;
  value: string;
};

export type ExerciseRecord = {
  id: string;
  name: string;
  slug: string;
  equipment: string;
  defaultLoadMode: LoadMode;
  isCustom: boolean;
};

export type TemplateExerciseRecord = {
  id: string;
  templateId: string;
  exerciseId: string;
  position: number;
  targetSets: number;
  repsMin: number;
  repsMax: number;
  rirStart: number;
  rirEnd: number;
  restSec: number;
  loadMode: LoadMode;
};

export type WorkoutTemplateRecord = {
  id: string;
  slug: string;
  name: string;
  sortIndex: number;
};

export type ProgramRecord = {
  id: string;
  name: string;
  scheduleMode: "rotation";
  sequence: string[];
  sequenceCursor: number;
  cuttingMode: boolean;
  timezone: string;
  goalBodyFatPercent: number;
};

export type AuthRecord = {
  id: "owner";
  pinHash: string;
  pinSalt: string;
  createdAt: string;
  unlockedUntil?: string;
  rememberDevice: boolean;
};

export type SessionRecord = {
  id: string;
  clientId: string;
  templateId: string;
  templateName: string;
  status: "active" | "completed" | "abandoned";
  startedAt: string;
  endedAt?: string;
  syncStatus: "pending" | "synced";
  createdAt: string;
  updatedAt: string;
};

export type ReadinessRecord = {
  id: string;
  clientId: string;
  sessionId: string;
  sleep: number;
  energy: number;
  soreness: number;
  stress: number;
  note?: string;
  createdAt: string;
};

export type SessionExerciseRecord = {
  id: string;
  clientId: string;
  sessionId: string;
  exerciseId: string;
  exerciseName: string;
  position: number;
  targetSets: number;
  repsMin: number;
  repsMax: number;
  rirStart: number;
  rirEnd: number;
  restSec: number;
  loadMode: LoadMode;
  status: "pending" | "active" | "completed" | "skipped";
};

export type SetRecord = {
  id: string;
  clientId: string;
  sessionExerciseId: string;
  setIndex: number;
  setType: SetType;
  loadKg: number | null;
  reps: number | null;
  rir: number | null;
  isCompleted: boolean;
  completedAt?: string;
  isTechnicalFailure: boolean;
  syncStatus: "pending" | "synced";
  updatedAt: string;
};

export type MutationRecord = {
  id: string;
  entity: string;
  clientId: string;
  op: "upsert" | "delete";
  payload: unknown;
  createdAt: string;
  attempts: number;
  lastError?: string;
};

export type WeightEntryRecord = {
  id: string;
  clientId: string;
  weighedOn: string;
  weightKg: number;
  createdAt: string;
  syncStatus: "pending" | "synced";
};

export type ActiveRestRecord = {
  id: "current";
  restEndsAt: string;
  sessionExerciseId: string;
  setClientId: string;
  restSec: number;
};

export type RecommendationRecord = {
  id: string;
  sessionId: string;
  exerciseId: string;
  exerciseName: string;
  action: string;
  ruleId: string;
  proposedLoadKg?: number;
  proposedRepsMin?: number;
  proposedRepsMax?: number;
  proposedSets?: number;
  explanation: string;
  evidence: Record<string, unknown>;
  confidence: "high" | "medium" | "low";
  status: "pending" | "approved" | "dismissed";
  createdAt: string;
  updatedAt: string;
};

export type PersonalRecordRecord = {
  id: string;
  exerciseId: string;
  exerciseName: string;
  recordType: "best_load" | "best_reps_at_load" | "est_1rm" | "best_volume_session";
  value: number;
  loadKg?: number;
  reps?: number;
  setId?: string;
  sessionId?: string;
  achievedAt: string;
  updatedAt: string;
};

export type PhotoSetRecord = {
  id: string;
  clientId: string;
  takenOn: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  syncStatus: "pending" | "synced";
};

export type ProgressPhotoRecord = {
  id: string;
  photoSetId: string;
  pose: "front" | "side" | "back";
  mimeType: string;
  /** Compressed image bytes stored locally */
  blob: Blob;
  width?: number;
  height?: number;
  createdAt: string;
  /** Cloud storage path when uploaded */
  storagePath?: string;
};
