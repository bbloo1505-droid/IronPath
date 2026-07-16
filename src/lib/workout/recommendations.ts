import { db } from "@/lib/db";
import type { RecommendationRecord } from "@/lib/db/types";
import {
  recommendExercise,
  type SessionPerformance,
} from "@/lib/domain/recommendations";

export async function generateRecommendationsForSession(
  sessionId: string,
): Promise<RecommendationRecord[]> {
  const session = await db.sessions.get(sessionId);
  if (!session) return [];

  const program = await db.program.get("active");
  const readiness = await db.readiness.where("sessionId").equals(sessionId).first();
  const exercises = await db.sessionExercises
    .where("sessionId")
    .equals(sessionId)
    .sortBy("position");

  const now = new Date().toISOString();
  const created: RecommendationRecord[] = [];

  // Clear prior pending recs for this session (re-generate after edits)
  const existing = await db.recommendations.where("sessionId").equals(sessionId).toArray();
  for (const row of existing) {
    if (row.status === "pending") await db.recommendations.delete(row.id);
  }

  for (const se of exercises) {
    if (se.status === "skipped") continue;

    const historySessions = await db.sessionExercises
      .where("exerciseId")
      .equals(se.exerciseId)
      .toArray();

    const performances: SessionPerformance[] = [];
    for (const hist of historySessions) {
      const histSession = await db.sessions.get(hist.sessionId);
      if (!histSession || histSession.status !== "completed") continue;
      const sets = await db.sets.where("sessionExerciseId").equals(hist.id).toArray();
      const working = sets
        .filter((s) => s.isCompleted && s.setType === "working")
        .map((s) => ({
          loadKg: s.loadKg ?? 0,
          reps: s.reps ?? 0,
          rir: s.rir,
          isTechnicalFailure: s.isTechnicalFailure,
          completedAt: s.completedAt,
        }))
        .filter((s) => s.reps > 0 && s.loadKg > 0);
      if (!working.length) continue;
      performances.push({
        sessionId: histSession.id,
        endedAt: histSession.endedAt ?? histSession.updatedAt,
        workingSets: working,
      });
    }

    performances.sort((a, b) => a.endedAt.localeCompare(b.endedAt));

    let daysSinceLastSession: number | undefined;
    if (performances.length >= 2) {
      const prev = performances[performances.length - 2];
      const last = performances[performances.length - 1];
      daysSinceLastSession = Math.round(
        (new Date(last.endedAt).getTime() - new Date(prev.endedAt).getTime()) /
          86400000,
      );
    }

    const result = recommendExercise({
      exerciseName: se.exerciseName,
      sessions: performances.slice(-5),
      template: {
        repsMin: se.repsMin,
        repsMax: se.repsMax,
        rirStart: se.rirStart,
        rirEnd: se.rirEnd,
        loadMode: se.loadMode,
        targetSets: se.targetSets,
      },
      ctx: {
        cuttingMode: Boolean(program?.cuttingMode),
        readiness: readiness
          ? {
              sleep: readiness.sleep,
              energy: readiness.energy,
              soreness: readiness.soreness,
              stress: readiness.stress,
            }
          : undefined,
        daysSinceLastSession,
      },
    });

    const row: RecommendationRecord = {
      id: crypto.randomUUID(),
      sessionId,
      exerciseId: se.exerciseId,
      exerciseName: se.exerciseName,
      action: result.action,
      ruleId: result.ruleId,
      proposedLoadKg: result.proposedLoadKg,
      proposedRepsMin: result.proposedRepsMin,
      proposedRepsMax: result.proposedRepsMax,
      proposedSets: result.proposedSets,
      explanation: result.explanation,
      evidence: result.evidence,
      confidence: result.confidence,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    };
    await db.recommendations.put(row);
    created.push(row);
  }

  return created;
}

export async function setRecommendationStatus(
  id: string,
  status: "approved" | "dismissed",
) {
  const row = await db.recommendations.get(id);
  if (!row) return;
  await db.recommendations.put({
    ...row,
    status,
    updatedAt: new Date().toISOString(),
  });
}
