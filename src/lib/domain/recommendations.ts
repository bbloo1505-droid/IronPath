import {
  RecAction,
  LoadMode,
  effectiveLoad,
  epley1Rm,
} from "@/lib/domain/types";

export type WorkingSetInput = {
  loadKg: number;
  reps: number;
  rir: number | null;
  isTechnicalFailure?: boolean;
  completedAt?: string;
};

export type SessionPerformance = {
  sessionId: string;
  endedAt: string;
  workingSets: WorkingSetInput[];
};

export type TemplateTargets = {
  repsMin: number;
  repsMax: number;
  rirStart: number;
  rirEnd: number;
  loadMode: LoadMode;
  targetSets: number;
};

export type RecContext = {
  cuttingMode: boolean;
  readiness?: {
    sleep: number;
    energy: number;
    soreness: number;
    stress: number;
  };
  daysSinceLastSession?: number;
};

export type RecommendationResult = {
  action: RecAction;
  ruleId: string;
  proposedLoadKg?: number;
  proposedRepsMin?: number;
  proposedRepsMax?: number;
  proposedSets?: number;
  explanation: string;
  evidence: Record<string, unknown>;
  confidence: "high" | "medium" | "low";
};

function incrementFor(loadMode: LoadMode): number {
  if (loadMode === "per_dumbbell") return 2;
  if (loadMode === "assistance") return 2.5;
  return 2.5;
}

function performanceScore(
  set: WorkingSetInput,
  loadMode: LoadMode,
  targetRir: number,
): number {
  const load = effectiveLoad(set.loadKg, loadMode);
  const rir = set.rir ?? targetRir;
  const rirFactor = Math.max(0.5, 1 - Math.abs(rir - targetRir) * 0.1);
  return load * set.reps * rirFactor;
}

function bestWorkingSet(
  sets: WorkingSetInput[],
  loadMode: LoadMode,
): WorkingSetInput | null {
  const working = sets.filter((s) => s.reps > 0);
  if (!working.length) return null;
  return [...working].sort((a, b) => {
    const ea = effectiveLoad(a.loadKg, loadMode);
    const eb = effectiveLoad(b.loadKg, loadMode);
    if (eb !== ea) return eb - ea;
    if (b.reps !== a.reps) return b.reps - a.reps;
    return (a.rir ?? 99) - (b.rir ?? 99);
  })[0];
}

function sessionBestScore(
  session: SessionPerformance,
  loadMode: LoadMode,
  targetRir: number,
): number {
  const best = bestWorkingSet(session.workingSets, loadMode);
  if (!best) return 0;
  return performanceScore(best, loadMode, targetRir);
}

function compositeReadiness(ctx: RecContext): number | null {
  if (!ctx.readiness) return null;
  const { sleep, energy, soreness, stress } = ctx.readiness;
  // higher soreness/stress = worse → invert to 1–5 positive scale
  return (sleep + energy + (6 - soreness) + (6 - stress)) / 4;
}

function countDeclines(
  sessions: SessionPerformance[],
  loadMode: LoadMode,
  targetRir: number,
): number {
  if (sessions.length < 2) return 0;
  let declines = 0;
  for (let i = sessions.length - 1; i > 0; i--) {
    const newer = sessionBestScore(sessions[i], loadMode, targetRir);
    const older = sessionBestScore(sessions[i - 1], loadMode, targetRir);
    if (newer < older * 0.97) declines += 1;
    else break;
  }
  return declines;
}

function median(nums: number[]): number {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function hold(
  ruleId: string,
  explanation: string,
  confidence: RecommendationResult["confidence"],
  evidence: Record<string, unknown>,
  extras: Partial<RecommendationResult> = {},
): RecommendationResult {
  return {
    action: "hold_load",
    ruleId,
    explanation,
    confidence,
    evidence,
    ...extras,
  };
}

/**
 * Deterministic double-progression recommendation for one exercise.
 * `sessions` should be oldest → newest, last 2–5 performances.
 */
export function recommendExercise(input: {
  exerciseName: string;
  sessions: SessionPerformance[];
  template: TemplateTargets;
  ctx: RecContext;
}): RecommendationResult {
  const { exerciseName, template, ctx } = input;
  const sessions = input.sessions.slice(-5);
  const loadMode = template.loadMode;
  const increment = incrementFor(loadMode);
  const readiness = compositeReadiness(ctx);

  const evidenceBase = {
    exerciseName,
    sessionCount: sessions.length,
    loadMode,
    readiness,
    cuttingMode: ctx.cuttingMode,
  };

  if (sessions.length < 1) {
    return hold(
      "R_MIN_DATA",
      `Not enough recent working sets for ${exerciseName} to recommend a change.`,
      "low",
      evidenceBase,
    );
  }

  const last = sessions[sessions.length - 1];
  const lastWorking = last.workingSets.filter((s) => s.reps > 0);
  const best = bestWorkingSet(lastWorking, loadMode);

  if (!best) {
    return hold(
      "R_MIN_DATA",
      `No completed working sets logged for ${exerciseName} this session.`,
      "low",
      evidenceBase,
    );
  }

  if (lastWorking.some((s) => s.isTechnicalFailure)) {
    return {
      action: "improve_technique",
      ruleId: "R_TECH_FAIL",
      proposedLoadKg: best.loadKg,
      proposedRepsMin: template.repsMin,
      proposedRepsMax: template.repsMax,
      explanation: `A set of ${exerciseName} was marked as technical failure. Keep ${best.loadKg} kg and clean up form before progressing.`,
      confidence: "high",
      evidence: { ...evidenceBase, best },
    };
  }

  if ((ctx.daysSinceLastSession ?? 0) > 14) {
    const proposed =
      loadMode === "assistance"
        ? best.loadKg
        : Math.max(0, Number((best.loadKg - increment).toFixed(1)));
    return {
      action: "hold_load",
      ruleId: "R_TIME_OFF",
      proposedLoadKg: proposed,
      proposedRepsMin: template.repsMin,
      proposedRepsMax: template.repsMax,
      explanation: `It’s been ${ctx.daysSinceLastSession} days since ${exerciseName}. Re-establish the prior load before progressing.`,
      confidence: "medium",
      evidence: { ...evidenceBase, daysSinceLastSession: ctx.daysSinceLastSession },
    };
  }

  const declines = countDeclines(sessions, loadMode, template.rirEnd);

  if (declines >= 2 && readiness != null && readiness <= 2.5) {
    const proposed =
      loadMode === "assistance"
        ? Number((best.loadKg + increment).toFixed(1))
        : Number((best.loadKg * 0.9).toFixed(1));
    return {
      action: "deload",
      ruleId: "R_DELOAD_READY",
      proposedLoadKg: proposed,
      proposedSets: Math.max(1, template.targetSets - 1),
      proposedRepsMin: template.repsMin,
      proposedRepsMax: template.repsMax,
      explanation: `Performance on ${exerciseName} has declined across recent sessions while readiness is low (${readiness.toFixed(1)}/5). Deload: reduce load ~10% or drop a set.`,
      confidence: "high",
      evidence: { ...evidenceBase, declines, best },
    };
  }

  if (declines >= 3) {
    return {
      action: "reduce_volume",
      ruleId: "R_PLATEAU",
      proposedLoadKg: best.loadKg,
      proposedSets: Math.max(1, template.targetSets - 1),
      proposedRepsMin: template.repsMin,
      proposedRepsMax: template.repsMax,
      explanation: `${exerciseName} has declined for several sessions. Reduce volume by one set at the same load, then rebuild.`,
      confidence: "medium",
      evidence: { ...evidenceBase, declines },
    };
  }

  if (ctx.cuttingMode) {
    return {
      action: "maintain_cutting",
      ruleId: "R_CUT_HOLD",
      proposedLoadKg: best.loadKg,
      proposedRepsMin: template.repsMin,
      proposedRepsMax: template.repsMax,
      explanation: `Cutting mode is on. Hold ${best.loadKg} kg on ${exerciseName} and chase clean reps rather than load jumps.`,
      confidence: sessions.length >= 2 ? "medium" : "low",
      evidence: { ...evidenceBase, best },
    };
  }

  if (sessions.length < 2) {
    return hold(
      "R_MIN_DATA",
      `Logged one session of ${exerciseName}. Repeat similar targets next time so we can recommend progression.`,
      "low",
      { ...evidenceBase, best },
      {
        proposedLoadKg: best.loadKg,
        proposedRepsMin: template.repsMin,
        proposedRepsMax: template.repsMax,
      },
    );
  }

  const topSets = lastWorking.slice(0, Math.min(2, lastWorking.length));
  const hitTop = topSets.every(
    (s) =>
      s.reps >= template.repsMax &&
      (s.rir ?? 99) <= template.rirEnd + 0.5,
  );
  const medReps = median(lastWorking.map((s) => s.reps));
  const medRir = median(lastWorking.map((s) => s.rir ?? template.rirStart));
  const mid = (template.repsMin + template.repsMax) / 2;
  const hitSolid = medReps >= mid && medRir <= template.rirStart;
  const underperformed =
    medReps < template.repsMin ||
    (medReps <= template.repsMin && medRir > template.rirStart + 1);

  if (hitTop) {
    if (loadMode === "assistance") {
      const proposed = Math.max(0, Number((best.loadKg - increment).toFixed(1)));
      return {
        action: "increase_load",
        ruleId: "R_DOUBLE_PROG_LOAD",
        proposedLoadKg: proposed,
        proposedRepsMin: template.repsMin,
        proposedRepsMax: template.repsMax,
        explanation: `You hit the top of the rep range on ${exerciseName} at target RIR. Reduce assistance by ${increment} kg to ${proposed} kg next time.`,
        confidence: "high",
        evidence: { ...evidenceBase, best, topSets, e1rm: epley1Rm(best.loadKg, best.reps) },
      };
    }
    const proposed = Number((best.loadKg + increment).toFixed(1));
    return {
      action: "increase_load",
      ruleId: "R_DOUBLE_PROG_LOAD",
      proposedLoadKg: proposed,
      proposedRepsMin: template.repsMin,
      proposedRepsMax: template.repsMax,
      explanation: `You hit ${template.repsMax} reps at RIR ${best.rir ?? "target"} on ${exerciseName}. Increase load by ${increment} kg to ${proposed} kg next time.`,
      confidence: "high",
      evidence: { ...evidenceBase, best, topSets },
    };
  }

  if (hitSolid) {
    return {
      action: "add_reps",
      ruleId: "R_DOUBLE_PROG_REPS",
      proposedLoadKg: best.loadKg,
      proposedRepsMin: Math.min(template.repsMax, Math.round(medReps) + 1),
      proposedRepsMax: template.repsMax,
      explanation: `Reps on ${exerciseName} are solid inside the range. Aim for +1–2 reps per set at ${best.loadKg} kg.`,
      confidence: "high",
      evidence: { ...evidenceBase, medReps, medRir, best },
    };
  }

  if (underperformed) {
    if (readiness != null && readiness <= 2.5) {
      const proposed =
        loadMode === "assistance"
          ? Number((best.loadKg + increment).toFixed(1))
          : Number((best.loadKg - increment).toFixed(1));
      return {
        action: "reduce_load",
        ruleId: "R_UNDER_REDUCE",
        proposedLoadKg: Math.max(0, proposed),
        proposedRepsMin: template.repsMin,
        proposedRepsMax: template.repsMax,
        explanation: `Under target on ${exerciseName} with low readiness. Drop one increment and hit the rep range cleanly.`,
        confidence: "medium",
        evidence: { ...evidenceBase, medReps, best },
      };
    }
    return {
      action: "hold_load",
      ruleId: "R_UNDER_HOLD",
      proposedLoadKg: best.loadKg,
      proposedRepsMin: template.repsMin,
      proposedRepsMax: template.repsMax,
      explanation: `Missed the rep target on ${exerciseName}. Repeat ${best.loadKg} kg and earn the range before increasing.`,
      confidence: "medium",
      evidence: { ...evidenceBase, medReps, best },
    };
  }

  return hold(
    "R_HOLD_DEFAULT",
    `Keep current targets on ${exerciseName} and match last session’s best sets.`,
    "medium",
    { ...evidenceBase, best },
    {
      proposedLoadKg: best.loadKg,
      proposedRepsMin: template.repsMin,
      proposedRepsMax: template.repsMax,
    },
  );
}

export function actionLabel(action: RecAction): string {
  switch (action) {
    case "add_reps":
      return "Add reps";
    case "increase_load":
      return "Increase load";
    case "hold_load":
      return "Hold load";
    case "reduce_load":
      return "Reduce load";
    case "reduce_volume":
      return "Reduce volume";
    case "deload":
      return "Deload";
    case "maintain_cutting":
      return "Maintain while cutting";
    case "improve_technique":
      return "Improve technique";
  }
}
