"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Check,
  ChevronDown,
  ChevronUp,
  CloudOff,
  Minus,
  Plus,
  SkipForward,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { db } from "@/lib/db";
import type { SetRecord } from "@/lib/db/types";
import { formatDuration, formatRest } from "@/lib/domain/types";
import {
  addSet,
  clearRest,
  completeSet,
  extendRest,
  finishWorkout,
  getActiveSession,
  sessionStats,
} from "@/lib/workout/session";
import { useToast } from "@/components/ui/Toast";

type Draft = Record<string, { loadKg: string; reps: string; rir: string }>;

function Stepper({
  label,
  value,
  onChange,
  step = 1,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  step?: number;
}) {
  const num = Number(value) || 0;
  return (
    <div className="min-w-0">
      <p className="mb-1 text-[11px] uppercase tracking-wide text-gym-dim">{label}</p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          className="focus-ring flex size-10 items-center justify-center rounded-control border border-gym-border bg-gym-surface2 text-gym-muted"
          onClick={() => onChange(String(Math.max(0, Number((num - step).toFixed(1)))))}
        >
          <Minus size={16} />
        </button>
        <input
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="focus-ring h-10 w-full min-w-0 rounded-control border border-gym-border bg-gym-surface2 text-center text-sm outline-none"
        />
        <button
          type="button"
          className="focus-ring flex size-10 items-center justify-center rounded-control border border-gym-border bg-gym-surface2 text-gym-muted"
          onClick={() => onChange(String(Number((num + step).toFixed(1))))}
        >
          <Plus size={16} />
        </button>
      </div>
    </div>
  );
}

export default function ActiveWorkoutPage() {
  const router = useRouter();
  const { toast } = useToast();
  const session = useLiveQuery(() => getActiveSession());
  const exercises = useLiveQuery(
    async () => {
      if (!session) return [];
      return db.sessionExercises.where("sessionId").equals(session.id).sortBy("position");
    },
    [session?.id],
  );
  const allSets = useLiveQuery(
    async () => {
      if (!exercises?.length) return [] as SetRecord[];
      const rows: SetRecord[] = [];
      for (const se of exercises) {
        const sets = await db.sets.where("sessionExerciseId").equals(se.id).sortBy("setIndex");
        rows.push(...sets);
      }
      return rows;
    },
    [exercises],
  );
  const rest = useLiveQuery(() => db.activeRest.get("current"));
  const stats = useLiveQuery(
    async () => (session ? sessionStats(session.id) : null),
    [session?.id, allSets],
  );

  const [draft, setDraft] = useState<Draft>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const [finishing, setFinishing] = useState(false);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!session) return;
    const onLeave = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [session]);

  useEffect(() => {
    if (!exercises?.length) return;
    const active = exercises.find((e) => e.status === "active") ?? exercises[0];
    setExpandedId((prev) => prev ?? active.id);
  }, [exercises]);

  const elapsed = useMemo(() => {
    if (!session) return "0:00";
    return formatDuration(now - new Date(session.startedAt).getTime());
  }, [session, now]);

  const restRemaining = useMemo(() => {
    if (!rest) return 0;
    return Math.max(0, Math.ceil((new Date(rest.restEndsAt).getTime() - now) / 1000));
  }, [rest, now]);

  const pendingSync = useMemo(
    () => (allSets ?? []).some((s) => s.isCompleted && s.syncStatus === "pending"),
    [allSets],
  );

  const getDraft = useCallback(
    (set: SetRecord) =>
      draft[set.id] ?? {
        loadKg: set.loadKg?.toString() ?? "",
        reps: set.reps?.toString() ?? "",
        rir: set.rir?.toString() ?? "",
      },
    [draft],
  );

  async function onCompleteSet(set: SetRecord, loadModeStep: number) {
    const d = getDraft(set);
    const loadKg = Number(d.loadKg);
    const reps = Number(d.reps);
    const rir = Number(d.rir);
    if (!Number.isFinite(loadKg) || !Number.isFinite(reps) || !Number.isFinite(rir)) {
      toast("Enter kg, reps, and RIR", "error");
      return;
    }
    try {
      await completeSet({ setId: set.id, loadKg, reps, rir });
      toast("Set saved", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Save failed", "error");
    }
    void loadModeStep;
  }

  async function onFinish() {
    if (!session) return;
    if (!window.confirm("Finish this workout?")) return;
    setFinishing(true);
    try {
      await finishWorkout(session.id);
      router.push(`/app/workouts/${session.id}/summary`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not finish", "error");
      setFinishing(false);
    }
  }

  if (session === undefined) {
    return <p className="text-gym-muted">Loading session…</p>;
  }

  if (!session) {
    return (
      <Card className="max-w-lg">
        <h1 className="text-xl font-semibold">No active workout</h1>
        <p className="mt-2 text-sm text-gym-muted">Start the next session from the dashboard.</p>
        <Button className="mt-4" onClick={() => router.push("/app")}>
          Back to dashboard
        </Button>
      </Card>
    );
  }

  return (
    <div className={`space-y-4 ${rest ? "pb-36" : "pb-24"}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-gym-muted">Active workout</p>
          <h1 className="text-2xl font-semibold">{session.templateName}</h1>
          <p className="mt-1 text-sm text-gym-muted">
            {elapsed} elapsed · {stats?.exercisesCompleted ?? 0}/{stats?.exercisesTotal ?? 0}{" "}
            exercises · {stats?.workingSetsCompleted ?? 0} working sets
          </p>
        </div>
        <div className="flex items-center gap-2">
          {pendingSync ? (
            <span className="inline-flex items-center gap-1 rounded-control border border-gym-amber/40 bg-gym-amber/10 px-2.5 py-1 text-xs text-gym-amber">
              <CloudOff size={14} /> Saved offline
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-control border border-gym-green/30 bg-gym-green/10 px-2.5 py-1 text-xs text-gym-green">
              Synced locally
            </span>
          )}
          <Button variant="destructive" onClick={onFinish} disabled={finishing}>
            Finish
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        {(exercises ?? []).map((se) => {
          const sets = (allSets ?? []).filter((s) => s.sessionExerciseId === se.id);
          const completedSets = sets.filter((s) => s.isCompleted);
          const expanded = expandedId === se.id;
          const summary =
            completedSets.length > 0
              ? `${completedSets.length} sets · top ${Math.max(
                  ...completedSets.map((s) => s.loadKg ?? 0),
                )} kg`
              : `${se.targetSets} sets · ${se.repsMin}–${se.repsMax} · RIR ${se.rirStart}→${se.rirEnd}`;

          return (
            <Card key={se.id} glow={se.status === "active"} padding={false}>
              <button
                type="button"
                className="flex w-full items-center gap-3 px-4 py-4 text-left"
                onClick={() => setExpandedId(expanded ? null : se.id)}
              >
                <span className="flex size-8 items-center justify-center rounded-full bg-gym-surface2 text-sm text-gym-muted">
                  {se.status === "completed" ? (
                    <Check size={16} className="text-gym-green" />
                  ) : (
                    se.position + 1
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{se.exerciseName}</p>
                  <p className="truncate text-sm text-gym-muted">{summary}</p>
                </div>
                {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </button>

              {expanded && (
                <div className="space-y-3 border-t border-gym-border px-4 py-4">
                  <div className="flex flex-wrap gap-3 text-xs text-gym-muted">
                    <span>
                      Target {se.targetSets}×{se.repsMin}–{se.repsMax}
                    </span>
                    <span>Rest {formatRest(se.restSec)}</span>
                    <span>
                      Load{" "}
                      {se.loadMode === "per_dumbbell"
                        ? "per dumbbell"
                        : se.loadMode === "assistance"
                          ? "assistance"
                          : "total incl. bar"}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {sets.map((set) => {
                      const d = getDraft(set);
                      return (
                        <div
                          key={set.id}
                          className={`rounded-control border p-3 ${
                            set.isCompleted
                              ? "border-gym-border bg-gym-surface2/50"
                              : "border-gym-blue/40 bg-gym-blue/5"
                          }`}
                        >
                          <div className="mb-2 flex items-center justify-between">
                            <p className="text-sm font-medium">
                              Set {set.setIndex}{" "}
                              <span className="text-gym-dim">
                                · {set.setType.replace("_", " ")}
                              </span>
                            </p>
                            {set.isCompleted && (
                              <Check size={16} className="text-gym-blue" />
                            )}
                          </div>
                          {!set.isCompleted ? (
                            <div className="grid grid-cols-3 gap-2">
                              <Stepper
                                label="KG"
                                value={d.loadKg}
                                step={se.loadMode === "per_dumbbell" ? 2 : 2.5}
                                onChange={(v) =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    [set.id]: { ...d, loadKg: v },
                                  }))
                                }
                              />
                              <Stepper
                                label="Reps"
                                value={d.reps}
                                onChange={(v) =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    [set.id]: { ...d, reps: v },
                                  }))
                                }
                              />
                              <Stepper
                                label="RIR"
                                value={d.rir}
                                onChange={(v) =>
                                  setDraft((prev) => ({
                                    ...prev,
                                    [set.id]: { ...d, rir: v },
                                  }))
                                }
                              />
                              <Button
                                className="col-span-3 mt-1"
                                onClick={() => onCompleteSet(set, 2.5)}
                              >
                                Complete set
                              </Button>
                            </div>
                          ) : (
                            <p className="text-sm text-gym-muted">
                              {set.loadKg} kg × {set.reps} @ RIR {set.rir}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => addSet(se.id, "warm_up")}
                    >
                      + Warm-up
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => addSet(se.id, "working")}
                    >
                      + Working
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => addSet(se.id, "drop")}
                    >
                      + Drop set
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        await db.sessionExercises.put({ ...se, status: "skipped" });
                        toast("Exercise skipped", "info");
                      }}
                    >
                      <SkipForward size={16} /> Skip
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {rest && restRemaining > 0 && (
        <div className="fixed bottom-tab left-0 right-0 z-50 border-t border-gym-blue/30 bg-gym-elevated/95 px-4 py-3 backdrop-blur-md lg:bottom-0">
          <div className="mx-auto flex max-w-desktop flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wide text-gym-muted">Rest</p>
              <p className="text-3xl font-semibold tabular-nums text-gym-blue">
                {formatRest(restRemaining)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => extendRest(30)}>
                +30 sec
              </Button>
              <Button onClick={() => clearRest()}>End rest / start set</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
