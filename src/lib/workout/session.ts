import { db, enqueueMutation } from "@/lib/db";
import type {
  ReadinessRecord,
  SessionExerciseRecord,
  SessionRecord,
  SetRecord,
} from "@/lib/db/types";
import type { SetType } from "@/lib/domain/types";
import {
  countsTowardWorkingVolume,
  setVolumeKg,
} from "@/lib/domain/types";

export async function getActiveSession(): Promise<SessionRecord | undefined> {
  return db.sessions.filter((s) => s.status === "active").first();
}

export async function startWorkout(options: {
  templateId: string;
  readiness?: Omit<ReadinessRecord, "id" | "clientId" | "sessionId" | "createdAt">;
}) {
  const existing = await getActiveSession();
  if (existing) return existing;

  const template = await db.templates.get(options.templateId);
  if (!template) throw new Error("Template not found");

  const templateExercises = await db.templateExercises
    .where("templateId")
    .equals(template.id)
    .sortBy("position");

  const now = new Date().toISOString();
  const sessionId = crypto.randomUUID();
  const session: SessionRecord = {
    id: sessionId,
    clientId: sessionId,
    templateId: template.id,
    templateName: template.name,
    status: "active",
    startedAt: now,
    syncStatus: "pending",
    createdAt: now,
    updatedAt: now,
  };

  const { getLatestApprovedRecommendation } = await import("@/lib/workout/prs");
  const approvedByExercise = new Map<
    string,
    NonNullable<Awaited<ReturnType<typeof getLatestApprovedRecommendation>>>
  >();
  for (const te of templateExercises) {
    const approved = await getLatestApprovedRecommendation(te.exerciseId);
    if (approved) approvedByExercise.set(te.exerciseId, approved);
  }

  await db.transaction(
    "rw",
    [
      db.sessions,
      db.readiness,
      db.sessionExercises,
      db.sets,
      db.exercises,
      db.mutationQueue,
    ],
    async () => {
      await db.sessions.put(session);
      await enqueueMutation("workout_session", session.clientId, "upsert", session);

      if (options.readiness) {
        const readinessId = crypto.randomUUID();
        const readiness: ReadinessRecord = {
          id: readinessId,
          clientId: readinessId,
          sessionId,
          ...options.readiness,
          createdAt: now,
        };
        await db.readiness.put(readiness);
        await enqueueMutation("readiness_checkin", readiness.clientId, "upsert", readiness);
      }

      for (const te of templateExercises) {
        const exercise = await db.exercises.get(te.exerciseId);
        if (!exercise) continue;

        const approved = approvedByExercise.get(exercise.id);
        const targetSets = approved?.proposedSets ?? te.targetSets;
        const repsMin = approved?.proposedRepsMin ?? te.repsMin;
        const repsMax = approved?.proposedRepsMax ?? te.repsMax;
        const suggestedLoad =
          approved?.proposedLoadKg != null && Number.isFinite(approved.proposedLoadKg)
            ? approved.proposedLoadKg
            : null;

        const seId = crypto.randomUUID();
        const se: SessionExerciseRecord = {
          id: seId,
          clientId: seId,
          sessionId,
          exerciseId: exercise.id,
          exerciseName: exercise.name,
          position: te.position,
          targetSets,
          repsMin,
          repsMax,
          rirStart: te.rirStart,
          rirEnd: te.rirEnd,
          restSec: te.restSec,
          loadMode: te.loadMode,
          status: te.position === 0 ? "active" : "pending",
        };
        await db.sessionExercises.put(se);
        await enqueueMutation("workout_session_exercise", se.clientId, "upsert", se);

        for (let i = 0; i < targetSets; i++) {
          const setId = crypto.randomUUID();
          const set: SetRecord = {
            id: setId,
            clientId: setId,
            sessionExerciseId: seId,
            setIndex: i + 1,
            setType: "working",
            loadKg: suggestedLoad,
            reps: null,
            rir: null,
            isCompleted: false,
            isTechnicalFailure: false,
            syncStatus: "pending",
            updatedAt: now,
          };
          await db.sets.put(set);
          await enqueueMutation("workout_set", set.clientId, "upsert", set);
        }
      }
    },
  );

  return session;
}

export async function completeSet(input: {
  setId: string;
  loadKg: number;
  reps: number;
  rir: number;
}) {
  const set = await db.sets.get(input.setId);
  if (!set) throw new Error("Set not found");

  const se = await db.sessionExercises.get(set.sessionExerciseId);
  if (!se) throw new Error("Exercise not found");

  const now = new Date().toISOString();
  const updated: SetRecord = {
    ...set,
    loadKg: input.loadKg,
    reps: input.reps,
    rir: input.rir,
    isCompleted: true,
    completedAt: now,
    syncStatus: "pending",
    updatedAt: now,
  };

  const restEndsAt = new Date(Date.now() + se.restSec * 1000).toISOString();

  await db.transaction("rw", db.sets, db.activeRest, db.mutationQueue, db.sessionExercises, async () => {
    await db.sets.put(updated);
    await enqueueMutation("workout_set", updated.clientId, "upsert", updated);
    await db.activeRest.put({
      id: "current",
      restEndsAt,
      sessionExerciseId: se.id,
      setClientId: updated.clientId,
      restSec: se.restSec,
    });

    const allSets = await db.sets.where("sessionExerciseId").equals(se.id).toArray();
    const workingDone = allSets
      .filter((s) => s.setType === "working")
      .every((s) => s.isCompleted);
    if (workingDone) {
      await db.sessionExercises.put({ ...se, status: "completed" });
      const next = await db.sessionExercises
        .where("sessionId")
        .equals(se.sessionId)
        .filter((e) => e.position === se.position + 1)
        .first();
      if (next && next.status === "pending") {
        await db.sessionExercises.put({ ...next, status: "active" });
      }
    } else if (se.status !== "active") {
      await db.sessionExercises.put({ ...se, status: "active" });
    }
  });

  return { set: updated, restEndsAt, restSec: se.restSec };
}

export async function addSet(sessionExerciseId: string, setType: SetType) {
  const existing = await db.sets.where("sessionExerciseId").equals(sessionExerciseId).toArray();
  const setIndex = existing.length + 1;
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const set: SetRecord = {
    id,
    clientId: id,
    sessionExerciseId,
    setIndex,
    setType,
    loadKg: null,
    reps: null,
    rir: null,
    isCompleted: false,
    isTechnicalFailure: false,
    syncStatus: "pending",
    updatedAt: now,
  };
  await db.sets.put(set);
  await enqueueMutation("workout_set", set.clientId, "upsert", set);
  return set;
}

export async function finishWorkout(sessionId: string) {
  const session = await db.sessions.get(sessionId);
  if (!session) throw new Error("Session not found");
  const now = new Date().toISOString();
  const updated: SessionRecord = {
    ...session,
    status: "completed",
    endedAt: now,
    updatedAt: now,
    syncStatus: "pending",
  };
  await db.sessions.put(updated);
  await enqueueMutation("workout_session", updated.clientId, "upsert", updated);
  await db.activeRest.delete("current");

  const program = await db.program.get("active");
  if (program) {
    const idx = program.sequence.indexOf(session.templateId);
    const nextCursor =
      idx >= 0 ? (idx + 1) % program.sequence.length : (program.sequenceCursor + 1) % program.sequence.length;
    await db.program.put({ ...program, sequenceCursor: nextCursor });
  }

  const { generateRecommendationsForSession } = await import(
    "@/lib/workout/recommendations"
  );
  await generateRecommendationsForSession(sessionId);

  const { recomputePersonalRecordsForSession } = await import("@/lib/workout/prs");
  await recomputePersonalRecordsForSession(sessionId);

  return updated;
}

export async function sessionStats(sessionId: string) {
  const exercises = await db.sessionExercises.where("sessionId").equals(sessionId).toArray();
  const allSets: SetRecord[] = [];
  for (const se of exercises) {
    const sets = await db.sets.where("sessionExerciseId").equals(se.id).toArray();
    allSets.push(...sets);
  }

  const completed = allSets.filter((s) => s.isCompleted);
  const workingCompleted = completed.filter((s) => s.setType === "working");
  let volume = 0;
  for (const set of completed) {
    if (!countsTowardWorkingVolume(set.setType)) continue;
    if (set.loadKg == null || set.reps == null) continue;
    const se = exercises.find((e) => e.id === set.sessionExerciseId);
    if (!se) continue;
    volume += setVolumeKg(set.loadKg, set.reps, se.loadMode);
  }

  return {
    exercisesCompleted: exercises.filter((e) => e.status === "completed").length,
    exercisesTotal: exercises.length,
    workingSetsCompleted: workingCompleted.length,
    totalVolumeKg: Math.round(volume),
    setsCompleted: completed.length,
  };
}

export async function updateCompletedSet(input: {
  setId: string;
  loadKg: number;
  reps: number;
  rir: number;
  setType?: SetType;
}) {
  const set = await db.sets.get(input.setId);
  if (!set) throw new Error("Set not found");
  const now = new Date().toISOString();
  const updated: SetRecord = {
    ...set,
    loadKg: input.loadKg,
    reps: input.reps,
    rir: input.rir,
    setType: input.setType ?? set.setType,
    isCompleted: true,
    completedAt: set.completedAt ?? now,
    syncStatus: "pending",
    updatedAt: now,
  };
  await db.sets.put(updated);
  await enqueueMutation("workout_set", updated.clientId, "upsert", updated);

  const sessionExercise = await db.sessionExercises.get(set.sessionExerciseId);
  const session = sessionExercise
    ? await db.sessions.get(sessionExercise.sessionId)
    : undefined;
  if (session) {
    await db.sessions.put({
      ...session,
      updatedAt: now,
      syncStatus: "pending",
    });
    await enqueueMutation("workout_session", session.clientId, "upsert", {
      ...session,
      updatedAt: now,
      syncStatus: "pending",
    });
    if (session.status === "completed") {
      const { generateRecommendationsForSession } = await import(
        "@/lib/workout/recommendations"
      );
      await generateRecommendationsForSession(session.id);
      if (sessionExercise) {
        const { recomputePersonalRecordsForExercise } = await import(
          "@/lib/workout/prs"
        );
        await recomputePersonalRecordsForExercise(sessionExercise.exerciseId);
      }
    }
  }

  return updated;
}

export async function removeSet(setId: string) {
  const set = await db.sets.get(setId);
  if (!set) return;
  await db.sets.delete(setId);
  await enqueueMutation("workout_set", set.clientId, "delete", {
    clientId: set.clientId,
    deletedAt: new Date().toISOString(),
  });
}

export async function clearRest() {
  await db.activeRest.delete("current");
}

export async function extendRest(seconds = 30) {
  const current = await db.activeRest.get("current");
  if (!current) return null;
  const next = new Date(new Date(current.restEndsAt).getTime() + seconds * 1000).toISOString();
  const updated = { ...current, restEndsAt: next };
  await db.activeRest.put(updated);
  return updated;
}
