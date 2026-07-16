import { describe, expect, it } from "vitest";
import { computeExercisePrs } from "./prs";

describe("computeExercisePrs", () => {
  it("excludes warm-ups and drops from load/e1RM PRs", () => {
    const prs = computeExercisePrs([
      {
        sessionId: "s1",
        endedAt: "2026-07-01T10:00:00.000Z",
        loadMode: "total",
        sets: [
          {
            id: "w",
            setType: "warm_up",
            loadKg: 100,
            reps: 5,
            isCompleted: true,
            completedAt: "2026-07-01T10:00:00.000Z",
          },
          {
            id: "a",
            setType: "working",
            loadKg: 80,
            reps: 8,
            isCompleted: true,
            completedAt: "2026-07-01T10:05:00.000Z",
          },
          {
            id: "d",
            setType: "drop",
            loadKg: 60,
            reps: 12,
            isCompleted: true,
            completedAt: "2026-07-01T10:10:00.000Z",
          },
        ],
      },
    ]);

    const bestLoad = prs.find((p) => p.recordType === "best_load");
    const e1rm = prs.find((p) => p.recordType === "est_1rm");
    const volume = prs.find((p) => p.recordType === "best_volume_session");

    expect(bestLoad?.value).toBe(80);
    expect(bestLoad?.setId).toBe("a");
    expect(e1rm?.value).toBeCloseTo(80 * (1 + 8 / 30), 1);
    // working 80*8 + drop 60*12
    expect(volume?.value).toBe(80 * 8 + 60 * 12);
  });

  it("tracks best reps at a given load", () => {
    const prs = computeExercisePrs([
      {
        sessionId: "s1",
        endedAt: "2026-07-01T10:00:00.000Z",
        loadMode: "total",
        sets: [
          {
            id: "a",
            setType: "working",
            loadKg: 60,
            reps: 8,
            isCompleted: true,
          },
          {
            id: "b",
            setType: "working",
            loadKg: 60,
            reps: 10,
            isCompleted: true,
          },
        ],
      },
    ]);
    const reps = prs.find((p) => p.recordType === "best_reps_at_load");
    expect(reps?.value).toBe(10);
    expect(reps?.loadKg).toBe(60);
  });
});
