"use client";

import { use, useMemo, useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { db } from "@/lib/db";
import type { SetType } from "@/lib/domain/types";
import {
  addSet,
  removeSet,
  sessionStats,
  updateCompletedSet,
} from "@/lib/workout/session";
import { useToast } from "@/components/ui/Toast";
import { flushMutationQueue } from "@/lib/sync/flush";

const SET_TYPES: SetType[] = ["warm_up", "working", "drop", "failure"];

export default function EditWorkoutPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { toast } = useToast();
  const session = useLiveQuery(() => db.sessions.get(id), [id]);
  const exercises = useLiveQuery(
    () => db.sessionExercises.where("sessionId").equals(id).sortBy("position"),
    [id],
  );
  const allSets = useLiveQuery(async () => {
    if (!exercises?.length) return [];
    const rows = [];
    for (const se of exercises) {
      rows.push(...(await db.sets.where("sessionExerciseId").equals(se.id).sortBy("setIndex")));
    }
    return rows;
  }, [exercises]);
  const stats = useLiveQuery(() => sessionStats(id), [id, allSets]);

  const [drafts, setDrafts] = useState<
    Record<string, { loadKg: string; reps: string; rir: string; setType: SetType }>
  >({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const byExercise = useMemo(() => {
    const map = new Map<string, typeof allSets>();
    for (const set of allSets ?? []) {
      const list = map.get(set.sessionExerciseId) ?? [];
      list.push(set);
      map.set(set.sessionExerciseId, list);
    }
    return map;
  }, [allSets]);

  function draftFor(setId: string) {
    const set = (allSets ?? []).find((s) => s.id === setId);
    if (!set) {
      return { loadKg: "", reps: "", rir: "", setType: "working" as SetType };
    }
    return (
      drafts[setId] ?? {
        loadKg: set.loadKg?.toString() ?? "",
        reps: set.reps?.toString() ?? "",
        rir: set.rir?.toString() ?? "",
        setType: set.setType,
      }
    );
  }

  async function saveSet(setId: string) {
    const d = draftFor(setId);
    const loadKg = Number(d.loadKg);
    const reps = Number(d.reps);
    const rir = Number(d.rir);
    if (![loadKg, reps, rir].every(Number.isFinite)) {
      toast("Enter valid kg, reps, and RIR", "error");
      return;
    }
    setSavingId(setId);
    try {
      await updateCompletedSet({
        setId,
        loadKg,
        reps,
        rir,
        setType: d.setType,
      });
      toast("Set updated", "success");
      void flushMutationQueue();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSavingId(null);
    }
  }

  if (!session) {
    return <p className="text-gym-muted">Loading workout…</p>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-gym-muted">Edit workout</p>
          <h1 className="text-2xl font-semibold">{session.templateName}</h1>
          <p className="mt-1 text-sm text-gym-muted">
            {new Date(session.startedAt).toLocaleString()} · {stats?.workingSetsCompleted ?? 0}{" "}
            working sets · {stats?.totalVolumeKg ?? 0} kg volume
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/app/workouts/${id}/summary`}>
            <Button variant="secondary">Summary</Button>
          </Link>
          <Link href="/app/workouts">
            <Button variant="ghost">History</Button>
          </Link>
        </div>
      </div>

      <Card>
        <p className="text-sm text-gym-muted">
          Changes save locally immediately and sync when online. Warm-ups stay out of volume/PRs;
          drop sets count toward volume only.
        </p>
      </Card>

      {(exercises ?? []).map((se) => {
        const sets = byExercise.get(se.id) ?? [];
        return (
          <Card key={se.id}>
            <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-medium">{se.exerciseName}</h2>
                <p className="text-xs text-gym-dim">
                  Target {se.targetSets}×{se.repsMin}–{se.repsMax} ·{" "}
                  {se.loadMode.replace("_", " ")}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    await addSet(se.id, "warm_up");
                    toast("Warm-up set added", "info");
                  }}
                >
                  + Warm-up
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    await addSet(se.id, "working");
                    toast("Working set added", "info");
                  }}
                >
                  + Working
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={async () => {
                    await addSet(se.id, "drop");
                    toast("Drop set added", "info");
                  }}
                >
                  + Drop
                </Button>
              </div>
            </div>

            <div className="space-y-3">
              {sets.map((set) => {
                const d = draftFor(set.id);
                return (
                  <div
                    key={set.id}
                    className="rounded-control border border-gym-border bg-gym-surface2/40 p-3"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="text-sm font-medium">Set {set.setIndex}</p>
                      <button
                        type="button"
                        className="focus-ring rounded-control p-2 text-gym-red hover:bg-gym-red/10"
                        onClick={async () => {
                          if (!window.confirm("Remove this set?")) return;
                          await removeSet(set.id);
                          toast("Set removed", "info");
                          void flushMutationQueue();
                        }}
                        aria-label="Remove set"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <div>
                        <label className="mb-1 block text-[11px] uppercase text-gym-dim">
                          Type
                        </label>
                        <select
                          className="focus-ring w-full rounded-control border border-gym-border bg-gym-surface2 px-2 py-2 text-sm"
                          value={d.setType}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [set.id]: {
                                ...d,
                                setType: e.target.value as SetType,
                              },
                            }))
                          }
                        >
                          {SET_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t.replace("_", " ")}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] uppercase text-gym-dim">
                          Kg
                        </label>
                        <Input
                          inputMode="decimal"
                          value={d.loadKg}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [set.id]: { ...d, loadKg: e.target.value },
                            }))
                          }
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] uppercase text-gym-dim">
                          Reps
                        </label>
                        <Input
                          inputMode="numeric"
                          value={d.reps}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [set.id]: { ...d, reps: e.target.value },
                            }))
                          }
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] uppercase text-gym-dim">
                          RIR
                        </label>
                        <Input
                          inputMode="decimal"
                          value={d.rir}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [set.id]: { ...d, rir: e.target.value },
                            }))
                          }
                        />
                      </div>
                    </div>
                    <Button
                      className="mt-3"
                      size="sm"
                      disabled={savingId === set.id}
                      onClick={() => saveSet(set.id)}
                    >
                      {savingId === set.id ? "Saving…" : "Save set"}
                    </Button>
                  </div>
                );
              })}
              {sets.length === 0 && (
                <p className="text-sm text-gym-muted">No sets — add one above.</p>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
