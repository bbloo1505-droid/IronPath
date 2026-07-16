"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { db } from "@/lib/db";
import { useToast } from "@/components/ui/Toast";

export default function ProgramPage() {
  const { toast } = useToast();
  const program = useLiveQuery(() => db.program.get("active"));
  const templates = useLiveQuery(() => db.templates.orderBy("sortIndex").toArray());
  const templateExercises = useLiveQuery(() => db.templateExercises.toArray());
  const exercises = useLiveQuery(() => db.exercises.toArray());

  async function move(index: number, dir: -1 | 1) {
    if (!program) return;
    const next = index + dir;
    if (next < 0 || next >= program.sequence.length) return;
    const seq = [...program.sequence];
    [seq[index], seq[next]] = [seq[next], seq[index]];
    await db.program.put({ ...program, sequence: seq });
    toast("Sequence updated", "success");
  }

  async function setCursor(i: number) {
    if (!program) return;
    await db.program.put({ ...program, sequenceCursor: i });
    toast("Next workout updated", "success");
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-gym-muted">Program</p>
        <h1 className="text-2xl font-semibold">{program?.name ?? "Loading…"}</h1>
        <p className="mt-1 text-sm text-gym-muted">
          Rotation mode — not tied to weekdays. Reorder or jump the cursor.
        </p>
      </div>

      <Card>
        <h2 className="mb-4 font-medium">Sequence</h2>
        <div className="space-y-2">
          {(program?.sequence ?? []).map((slug, i) => {
            const t = templates?.find((x) => x.id === slug || x.slug === slug);
            return (
              <div
                key={slug}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-control border px-3 py-3 ${
                  program?.sequenceCursor === i
                    ? "border-gym-blue bg-gym-blue/10"
                    : "border-gym-border"
                }`}
              >
                <div>
                  <p className="font-medium">{t?.name ?? slug}</p>
                  <p className="text-xs text-gym-dim">Position {i + 1}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" onClick={() => move(i, -1)}>
                    Up
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => move(i, 1)}>
                    Down
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setCursor(i)}>
                    Set next
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {(templates ?? []).map((t) => {
        const rows = (templateExercises ?? [])
          .filter((te) => te.templateId === t.id)
          .sort((a, b) => a.position - b.position);
        return (
          <Card key={t.id}>
            <h2 className="mb-3 text-lg font-medium">{t.name}</h2>
            <ul className="space-y-2">
              {rows.map((te) => {
                const ex = exercises?.find((e) => e.id === te.exerciseId);
                return (
                  <li
                    key={te.id}
                    className="flex flex-wrap items-baseline justify-between gap-2 border-b border-gym-border/60 py-2 text-sm last:border-0"
                  >
                    <span>{ex?.name ?? "Exercise"}</span>
                    <span className="text-gym-muted">
                      {te.targetSets}×{te.repsMin}–{te.repsMax} · RIR {te.rirStart}→{te.rirEnd} ·{" "}
                      {te.restSec}s
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>
        );
      })}
    </div>
  );
}
