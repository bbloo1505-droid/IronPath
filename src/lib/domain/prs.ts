import {
  countsTowardPr,
  epley1Rm,
  setVolumeKg,
  type LoadMode,
  type SetType,
} from "@/lib/domain/types";

export type PrRecordType =
  | "best_load"
  | "best_reps_at_load"
  | "est_1rm"
  | "best_volume_session";

export type PrCandidate = {
  recordType: PrRecordType;
  value: number;
  loadKg?: number;
  reps?: number;
  setId?: string;
  sessionId: string;
  achievedAt: string;
};

export type PrSetInput = {
  id: string;
  setType: SetType;
  loadKg: number | null;
  reps: number | null;
  isCompleted: boolean;
  completedAt?: string;
};

export type PrSessionInput = {
  sessionId: string;
  endedAt: string;
  loadMode: LoadMode;
  sets: PrSetInput[];
};

/** Recompute all PR types for one exercise from completed working/failure sets. */
export function computeExercisePrs(sessions: PrSessionInput[]): PrCandidate[] {
  let bestLoad: PrCandidate | null = null;
  let bestE1rm: PrCandidate | null = null;
  /** key = rounded load kg → best reps */
  const bestRepsAtLoad = new Map<number, PrCandidate>();
  let bestVolume: PrCandidate | null = null;

  for (const session of sessions) {
    let sessionVolume = 0;
    for (const set of session.sets) {
      if (!set.isCompleted || set.loadKg == null || set.reps == null) continue;
      if (set.loadKg <= 0 || set.reps <= 0) continue;

      if (countsTowardPr(set.setType)) {
        const achievedAt = set.completedAt ?? session.endedAt;
        const load = set.loadKg;
        const reps = set.reps;
        const e1rm = epley1Rm(load, reps);

        if (!bestLoad || load > bestLoad.value) {
          bestLoad = {
            recordType: "best_load",
            value: load,
            loadKg: load,
            reps,
            setId: set.id,
            sessionId: session.sessionId,
            achievedAt,
          };
        }

        if (!bestE1rm || e1rm > bestE1rm.value) {
          bestE1rm = {
            recordType: "est_1rm",
            value: Number(e1rm.toFixed(2)),
            loadKg: load,
            reps,
            setId: set.id,
            sessionId: session.sessionId,
            achievedAt,
          };
        }

        const loadKey = Math.round(load * 10) / 10;
        const existing = bestRepsAtLoad.get(loadKey);
        if (!existing || reps > existing.value) {
          bestRepsAtLoad.set(loadKey, {
            recordType: "best_reps_at_load",
            value: reps,
            loadKg: load,
            reps,
            setId: set.id,
            sessionId: session.sessionId,
            achievedAt,
          });
        }
      }

      // Volume includes drop sets (working volume rules)
      if (
        set.setType === "working" ||
        set.setType === "drop" ||
        set.setType === "failure"
      ) {
        sessionVolume += setVolumeKg(set.loadKg, set.reps, session.loadMode);
      }
    }

    if (sessionVolume > 0) {
      if (!bestVolume || sessionVolume > bestVolume.value) {
        bestVolume = {
          recordType: "best_volume_session",
          value: Math.round(sessionVolume),
          sessionId: session.sessionId,
          achievedAt: session.endedAt,
        };
      }
    }
  }

  const out: PrCandidate[] = [];
  if (bestLoad) out.push(bestLoad);
  if (bestE1rm) out.push(bestE1rm);
  if (bestVolume) out.push(bestVolume);

  // Keep the top reps-at-load records (heaviest loads first, max 5)
  const repsRecords = [...bestRepsAtLoad.values()].sort(
    (a, b) => (b.loadKg ?? 0) - (a.loadKg ?? 0),
  );
  out.push(...repsRecords.slice(0, 5));

  return out;
}

export function prTypeLabel(type: PrRecordType): string {
  switch (type) {
    case "best_load":
      return "Best load";
    case "best_reps_at_load":
      return "Best reps @ load";
    case "est_1rm":
      return "Est. 1RM";
    case "best_volume_session":
      return "Best session volume";
  }
}
