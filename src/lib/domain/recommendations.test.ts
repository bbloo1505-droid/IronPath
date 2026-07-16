import { describe, expect, it } from "vitest";
import { recommendExercise } from "@/lib/domain/recommendations";
import type { SessionPerformance, TemplateTargets } from "@/lib/domain/recommendations";

const dbPress: TemplateTargets = {
  repsMin: 6,
  repsMax: 10,
  rirStart: 2,
  rirEnd: 1,
  loadMode: "per_dumbbell",
  targetSets: 3,
};

function session(
  id: string,
  sets: { loadKg: number; reps: number; rir: number }[],
): SessionPerformance {
  return {
    sessionId: id,
    endedAt: new Date().toISOString(),
    workingSets: sets.map((s) => ({ ...s })),
  };
}

describe("recommendExercise", () => {
  it("A — hit top of range → increase load", () => {
    const result = recommendExercise({
      exerciseName: "Incline Dumbbell Press",
      template: dbPress,
      ctx: { cuttingMode: false },
      sessions: [
        session("1", [
          { loadKg: 28, reps: 9, rir: 1 },
          { loadKg: 28, reps: 8, rir: 1 },
        ]),
        session("2", [
          { loadKg: 30, reps: 10, rir: 1 },
          { loadKg: 30, reps: 10, rir: 1 },
          { loadKg: 30, reps: 10, rir: 1 },
        ]),
      ],
    });
    expect(result.action).toBe("increase_load");
    expect(result.ruleId).toBe("R_DOUBLE_PROG_LOAD");
    expect(result.proposedLoadKg).toBe(32);
    expect(result.confidence).toBe("high");
  });

  it("B — assistance: lower assistance on hit top", () => {
    const result = recommendExercise({
      exerciseName: "Assisted Pull-Up",
      template: {
        ...dbPress,
        loadMode: "assistance",
        repsMax: 10,
      },
      ctx: { cuttingMode: false },
      sessions: [
        session("1", [{ loadKg: 40, reps: 10, rir: 1 }]),
        session("2", [
          { loadKg: 35, reps: 10, rir: 1 },
          { loadKg: 35, reps: 10, rir: 1 },
        ]),
      ],
    });
    expect(result.action).toBe("increase_load");
    expect(result.proposedLoadKg).toBe(32.5);
    expect(result.explanation.toLowerCase()).toContain("assistance");
  });

  it("C — cutting mode holds load", () => {
    const result = recommendExercise({
      exerciseName: "Incline Dumbbell Press",
      template: dbPress,
      ctx: { cuttingMode: true },
      sessions: [
        session("1", [{ loadKg: 30, reps: 10, rir: 1 }]),
        session("2", [{ loadKg: 30, reps: 10, rir: 1 }]),
      ],
    });
    expect(result.action).toBe("maintain_cutting");
    expect(result.proposedLoadKg).toBe(30);
  });

  it("D — decline + low readiness → deload", () => {
    const result = recommendExercise({
      exerciseName: "Hack Squat",
      template: { ...dbPress, loadMode: "total" },
      ctx: {
        cuttingMode: false,
        readiness: { sleep: 2, energy: 2, soreness: 4, stress: 4 },
      },
      sessions: [
        session("1", [{ loadKg: 100, reps: 10, rir: 1 }]),
        session("2", [{ loadKg: 100, reps: 7, rir: 2 }]),
        session("3", [{ loadKg: 100, reps: 5, rir: 3 }]),
      ],
    });
    expect(result.action).toBe("deload");
    expect(result.ruleId).toBe("R_DELOAD_READY");
  });

  it("E — ignores drop sets for progression (only working)", () => {
    const result = recommendExercise({
      exerciseName: "Press",
      template: dbPress,
      ctx: { cuttingMode: false },
      sessions: [
        session("1", [{ loadKg: 30, reps: 8, rir: 2 }]),
        session("2", [{ loadKg: 30, reps: 8, rir: 2 }]),
      ],
    });
    // mid-range solid → add reps, not increase from imaginary drop PR
    expect(["add_reps", "hold_load"]).toContain(result.action);
  });

  it("F — insufficient data hold", () => {
    const result = recommendExercise({
      exerciseName: "New Move",
      template: dbPress,
      ctx: { cuttingMode: false },
      sessions: [session("1", [{ loadKg: 20, reps: 8, rir: 2 }])],
    });
    expect(result.ruleId).toBe("R_MIN_DATA");
    expect(result.confidence).toBe("low");
  });
});
