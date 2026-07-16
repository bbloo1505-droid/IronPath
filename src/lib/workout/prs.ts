import { db } from "@/lib/db";
import type { PersonalRecordRecord } from "@/lib/db/types";
import { computeExercisePrs } from "@/lib/domain/prs";

export async function recomputePersonalRecordsForExercise(
  exerciseId: string,
): Promise<PersonalRecordRecord[]> {
  const exercise = await db.exercises.get(exerciseId);
  if (!exercise) return [];

  const sessionExercises = await db.sessionExercises
    .where("exerciseId")
    .equals(exerciseId)
    .toArray();

  const sessions = [];
  for (const se of sessionExercises) {
    const session = await db.sessions.get(se.sessionId);
    if (!session || session.status !== "completed") continue;
    const sets = await db.sets.where("sessionExerciseId").equals(se.id).toArray();
    sessions.push({
      sessionId: session.id,
      endedAt: session.endedAt ?? session.updatedAt,
      loadMode: se.loadMode,
      sets: sets.map((s) => ({
        id: s.id,
        setType: s.setType,
        loadKg: s.loadKg,
        reps: s.reps,
        isCompleted: s.isCompleted,
        completedAt: s.completedAt,
      })),
    });
  }

  const candidates = computeExercisePrs(sessions);
  const now = new Date().toISOString();

  // Replace all PR rows for this exercise
  const existing = await db.personalRecords
    .where("exerciseId")
    .equals(exerciseId)
    .toArray();
  await db.personalRecords.bulkDelete(existing.map((r) => r.id));

  const rows: PersonalRecordRecord[] = candidates.map((c) => ({
    id: crypto.randomUUID(),
    exerciseId,
    exerciseName: exercise.name,
    recordType: c.recordType,
    value: c.value,
    loadKg: c.loadKg,
    reps: c.reps,
    setId: c.setId,
    sessionId: c.sessionId,
    achievedAt: c.achievedAt,
    updatedAt: now,
  }));

  if (rows.length) await db.personalRecords.bulkPut(rows);
  return rows;
}

export async function recomputePersonalRecordsForSession(sessionId: string) {
  const exercises = await db.sessionExercises.where("sessionId").equals(sessionId).toArray();
  for (const se of exercises) {
    await recomputePersonalRecordsForExercise(se.exerciseId);
  }
}

export async function getLatestApprovedRecommendation(exerciseId: string) {
  const rows = await db.recommendations
    .where("exerciseId")
    .equals(exerciseId)
    .filter((r) => r.status === "approved")
    .toArray();
  rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return rows[0];
}
