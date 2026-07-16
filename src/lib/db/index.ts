import Dexie, { Table } from "dexie";
import type {
  ActiveRestRecord,
  AuthRecord,
  ExerciseRecord,
  MetaRow,
  MutationRecord,
  PersonalRecordRecord,
  PhotoSetRecord,
  ProgramRecord,
  ProgressPhotoRecord,
  ReadinessRecord,
  RecommendationRecord,
  SessionExerciseRecord,
  SessionRecord,
  SetRecord,
  TemplateExerciseRecord,
  WeightEntryRecord,
  WorkoutTemplateRecord,
} from "./types";

export class IronPathDB extends Dexie {
  meta!: Table<MetaRow, string>;
  auth!: Table<AuthRecord, string>;
  program!: Table<ProgramRecord, string>;
  templates!: Table<WorkoutTemplateRecord, string>;
  templateExercises!: Table<TemplateExerciseRecord, string>;
  exercises!: Table<ExerciseRecord, string>;
  sessions!: Table<SessionRecord, string>;
  readiness!: Table<ReadinessRecord, string>;
  sessionExercises!: Table<SessionExerciseRecord, string>;
  sets!: Table<SetRecord, string>;
  mutationQueue!: Table<MutationRecord, string>;
  weights!: Table<WeightEntryRecord, string>;
  activeRest!: Table<ActiveRestRecord, string>;
  recommendations!: Table<RecommendationRecord, string>;
  personalRecords!: Table<PersonalRecordRecord, string>;
  photoSets!: Table<PhotoSetRecord, string>;
  photos!: Table<ProgressPhotoRecord, string>;

  constructor() {
    super("ironpath_v1");
    this.version(1).stores({
      meta: "key",
      auth: "id",
      program: "id",
      templates: "id, slug",
      templateExercises: "id, templateId, exerciseId, [templateId+position]",
      exercises: "id, slug, name",
      sessions: "id, clientId, status, startedAt",
      readiness: "id, clientId, sessionId",
      sessionExercises: "id, clientId, sessionId, position",
      sets: "id, clientId, sessionExerciseId, setIndex",
      mutationQueue: "id, clientId, createdAt",
      weights: "id, clientId, weighedOn",
      activeRest: "id",
    });
    this.version(2).stores({
      templates: "id, slug, sortIndex",
    });
    this.version(3).stores({
      recommendations: "id, sessionId, exerciseId, status, createdAt",
    });
    this.version(4).stores({
      personalRecords: "id, exerciseId, recordType, achievedAt",
      photoSets: "id, clientId, takenOn",
      photos: "id, photoSetId, pose",
    });
  }
}

export const db = new IronPathDB();

export async function enqueueMutation(
  entity: string,
  clientId: string,
  op: "upsert" | "delete",
  payload: unknown,
) {
  await db.mutationQueue.put({
    id: crypto.randomUUID(),
    entity,
    clientId,
    op,
    payload,
    createdAt: new Date().toISOString(),
    attempts: 0,
  });
}
