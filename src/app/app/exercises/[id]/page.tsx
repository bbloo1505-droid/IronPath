"use client";

import { use, useMemo, useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { CompositionChart } from "@/components/charts/CompositionChart";
import { db } from "@/lib/db";
import {
  countsTowardPr,
  countsTowardWorkingVolume,
  epley1Rm,
  setVolumeKg,
} from "@/lib/domain/types";
import { actionLabel } from "@/lib/domain/recommendations";
import { prTypeLabel } from "@/lib/domain/prs";
import type { RecAction } from "@/lib/domain/types";
import { setRecommendationStatus } from "@/lib/workout/recommendations";
import { useToast } from "@/components/ui/Toast";

type Metric = "load" | "reps" | "e1rm" | "volume";

export default function ExerciseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { toast } = useToast();
  const [metric, setMetric] = useState<Metric>("e1rm");

  const exercise = useLiveQuery(() => db.exercises.get(id), [id]);
  const prs = useLiveQuery(async () => {
    const rows = await db.personalRecords.where("exerciseId").equals(id).toArray();
    return rows.sort((a, b) => b.achievedAt.localeCompare(a.achievedAt));
  }, [id]);
  const recommendation = useLiveQuery(async () => {
    const rows = await db.recommendations
      .where("exerciseId")
      .equals(id)
      .toArray();
    const pending = rows
      .filter((r) => r.status === "pending")
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    if (pending) return pending;
    return rows
      .filter((r) => r.status === "approved")
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  }, [id]);

  const series = useLiveQuery(async () => {
    const ses = await db.sessionExercises.where("exerciseId").equals(id).toArray();
    const bySession: {
      date: string;
      load: number;
      reps: number;
      e1rm: number;
      volume: number;
    }[] = [];

    for (const se of ses) {
      const session = await db.sessions.get(se.sessionId);
      if (!session || session.status !== "completed") continue;
      const sets = await db.sets.where("sessionExerciseId").equals(se.id).toArray();
      const working = sets.filter(
        (s) => s.isCompleted && countsTowardPr(s.setType) && s.loadKg != null && s.reps != null,
      );
      if (!working.length) continue;

      const bestLoad = Math.max(...working.map((s) => s.loadKg!));
      const bestReps = Math.max(
        ...working.filter((s) => s.loadKg === bestLoad).map((s) => s.reps!),
      );
      const bestE1rm = Math.max(
        ...working.map((s) => epley1Rm(s.loadKg!, s.reps!)),
      );
      let volume = 0;
      for (const set of sets) {
        if (!set.isCompleted || !countsTowardWorkingVolume(set.setType)) continue;
        if (set.loadKg == null || set.reps == null) continue;
        volume += setVolumeKg(set.loadKg, set.reps, se.loadMode);
      }

      bySession.push({
        date: session.endedAt ?? session.startedAt,
        load: bestLoad,
        reps: bestReps,
        e1rm: Number(bestE1rm.toFixed(1)),
        volume: Math.round(volume),
      });
    }

    return bySession.sort((a, b) => a.date.localeCompare(b.date));
  }, [id]);

  const history = useLiveQuery(async () => {
    const ses = await db.sessionExercises.where("exerciseId").equals(id).toArray();
    const rows: {
      date: string;
      loadKg: number;
      reps: number;
      rir: number | null;
      e1rm: number;
    }[] = [];
    for (const se of ses) {
      const session = await db.sessions.get(se.sessionId);
      if (!session || session.status !== "completed") continue;
      const sets = await db.sets.where("sessionExerciseId").equals(se.id).toArray();
      for (const set of sets) {
        if (!set.isCompleted || set.loadKg == null || set.reps == null) continue;
        if (!countsTowardPr(set.setType)) continue;
        rows.push({
          date: session.endedAt ?? session.startedAt,
          loadKg: set.loadKg,
          reps: set.reps,
          rir: set.rir,
          e1rm: epley1Rm(set.loadKg, set.reps),
        });
      }
    }
    return rows.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20);
  }, [id]);

  const chartData = useMemo(() => {
    const points = series ?? [];
    return points.map((p) => ({
      date: p.date,
      label: new Date(p.date).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      }),
      value:
        metric === "load"
          ? p.load
          : metric === "reps"
            ? p.reps
            : metric === "e1rm"
              ? p.e1rm
              : p.volume,
    }));
  }, [series, metric]);

  const unit =
    metric === "reps" ? "reps" : metric === "volume" ? "kg vol" : "kg";

  if (!exercise) return <p className="text-gym-muted">Loading…</p>;

  const headlinePrs = (prs ?? []).filter((p) =>
    ["best_load", "est_1rm", "best_volume_session"].includes(p.recordType),
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-gym-muted">Exercise progress</p>
          <h1 className="text-2xl font-semibold">{exercise.name}</h1>
          <p className="mt-1 text-sm text-gym-muted">
            Working / failure sets for PRs and e1RM · warm-ups excluded · drops count volume only
          </p>
        </div>
        <Link href="/app/exercises">
          <Button variant="ghost">Library</Button>
        </Link>
      </div>

      <Card>
        <div className="mb-3 flex flex-wrap gap-2">
          {(
            [
              ["e1rm", "e1RM"],
              ["load", "Weight"],
              ["reps", "Reps"],
              ["volume", "Volume"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMetric(key)}
              className={`rounded-control px-3 py-1.5 text-sm ${
                metric === key
                  ? "bg-gym-blue/20 text-gym-blue"
                  : "bg-gym-surface2 text-gym-muted"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="h-[240px]">
          <CompositionChart
            data={chartData}
            unit={unit}
            emptyMessage="Log more working sets to see trends."
          />
        </div>
      </Card>

      <div className="grid gap-3 sm:grid-cols-3">
        {headlinePrs.length === 0 ? (
          <Card className="sm:col-span-3">
            <p className="text-sm text-gym-muted">
              Personal records appear after you finish workouts with working sets.
            </p>
          </Card>
        ) : (
          headlinePrs.map((pr) => (
            <Card key={pr.id}>
              <p className="text-xs text-gym-dim">{prTypeLabel(pr.recordType)}</p>
              <p className="mt-1 text-2xl font-semibold">
                {pr.value}
                {pr.recordType === "best_reps_at_load" ? "" : " kg"}
              </p>
              <p className="mt-1 text-xs text-gym-muted">
                {new Date(pr.achievedAt).toLocaleDateString()}
                {pr.loadKg != null && pr.reps != null
                  ? ` · ${pr.loadKg}×${pr.reps}`
                  : ""}
              </p>
            </Card>
          ))
        )}
      </div>

      {(prs ?? []).some((p) => p.recordType === "best_reps_at_load") && (
        <Card>
          <h2 className="mb-3 font-medium">Best reps at load</h2>
          <ul className="space-y-2 text-sm">
            {(prs ?? [])
              .filter((p) => p.recordType === "best_reps_at_load")
              .sort((a, b) => (b.loadKg ?? 0) - (a.loadKg ?? 0))
              .map((pr) => (
                <li
                  key={pr.id}
                  className="flex justify-between border-b border-gym-border/50 py-2 last:border-0"
                >
                  <span className="text-gym-muted">{pr.loadKg} kg</span>
                  <span>
                    {pr.value} reps · {new Date(pr.achievedAt).toLocaleDateString()}
                  </span>
                </li>
              ))}
          </ul>
        </Card>
      )}

      {recommendation && (
        <Card glow={recommendation.status === "pending"}>
          <p className="text-xs uppercase tracking-wide text-gym-blue">
            {recommendation.status === "pending" ? "Pending" : "Approved"} ·{" "}
            {actionLabel(recommendation.action as RecAction)}
          </p>
          <h2 className="mt-1 font-medium">Next target</h2>
          <p className="mt-2 text-sm text-gym-muted">{recommendation.explanation}</p>
          {recommendation.proposedLoadKg != null && (
            <p className="mt-2 text-sm text-gym-blue">
              {recommendation.proposedLoadKg} kg
              {recommendation.proposedRepsMin != null &&
                recommendation.proposedRepsMax != null &&
                ` · ${recommendation.proposedRepsMin}–${recommendation.proposedRepsMax}`}
            </p>
          )}
          {recommendation.status === "pending" && (
            <div className="mt-4 flex gap-2">
              <Button
                size="sm"
                onClick={async () => {
                  await setRecommendationStatus(recommendation.id, "approved");
                  toast("Approved — prefilled on next session", "success");
                }}
              >
                Approve
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  await setRecommendationStatus(recommendation.id, "dismissed");
                  toast("Dismissed", "info");
                }}
              >
                Dismiss
              </Button>
            </div>
          )}
        </Card>
      )}

      <Card>
        <h2 className="mb-3 font-medium">Recent working sets</h2>
        {(history ?? []).length === 0 ? (
          <p className="text-sm text-gym-muted">Log more working sets to see history.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {(history ?? []).map((row, i) => (
              <li
                key={`${row.date}-${i}`}
                className="flex flex-wrap justify-between gap-2 border-b border-gym-border/50 py-2 last:border-0"
              >
                <span className="text-gym-muted">
                  {new Date(row.date).toLocaleDateString()}
                </span>
                <span>
                  {row.loadKg} kg × {row.reps}
                  {row.rir != null ? ` @ RIR ${row.rir}` : ""} · e1RM{" "}
                  {row.e1rm.toFixed(1)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
