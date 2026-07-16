"use client";

import { use } from "react";
import Link from "next/link";
import Image from "next/image";
import { useLiveQuery } from "dexie-react-hooks";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { db } from "@/lib/db";
import { formatDuration } from "@/lib/domain/types";
import { actionLabel } from "@/lib/domain/recommendations";
import type { RecAction } from "@/lib/domain/types";
import { sessionStats } from "@/lib/workout/session";
import {
  generateRecommendationsForSession,
  setRecommendationStatus,
} from "@/lib/workout/recommendations";
import { useToast } from "@/components/ui/Toast";
import { useEffect } from "react";

export default function SummaryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { toast } = useToast();
  const session = useLiveQuery(() => db.sessions.get(id), [id]);
  const stats = useLiveQuery(() => sessionStats(id), [id]);
  const readiness = useLiveQuery(
    () => db.readiness.where("sessionId").equals(id).first(),
    [id],
  );
  const recommendations = useLiveQuery(
    () => db.recommendations.where("sessionId").equals(id).toArray(),
    [id],
  );

  useEffect(() => {
    if (!session || session.status !== "completed") return;
    void (async () => {
      const existing = await db.recommendations.where("sessionId").equals(id).count();
      if (existing === 0) await generateRecommendationsForSession(id);
    })();
  }, [session, id]);

  if (!session) {
    return <p className="text-gym-muted">Loading summary…</p>;
  }

  const durationMs =
    new Date(session.endedAt ?? session.updatedAt).getTime() -
    new Date(session.startedAt).getTime();

  const pending = (recommendations ?? []).filter((r) => r.status === "pending");
  const decided = (recommendations ?? []).filter((r) => r.status !== "pending");

  return (
    <div className="space-y-5">
      <Card className="relative overflow-hidden" glow>
        <div className="pointer-events-none absolute inset-y-0 right-0 w-40 opacity-40 sm:w-56">
          <Image
            src="/decor/athlete-back-summary.png"
            alt=""
            fill
            className="object-contain object-right-bottom"
            sizes="220px"
          />
        </div>
        <p className="text-sm text-gym-blue">Workout complete</p>
        <h1 className="mt-1 text-3xl font-semibold">{session.templateName}</h1>
        <p className="mt-2 text-gym-muted">Great work — you showed up.</p>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Duration", value: formatDuration(durationMs) },
          { label: "Exercises", value: `${stats?.exercisesCompleted ?? 0}` },
          { label: "Working sets", value: `${stats?.workingSetsCompleted ?? 0}` },
          { label: "Volume", value: `${stats?.totalVolumeKg ?? 0} kg` },
        ].map((item) => (
          <Card key={item.label}>
            <p className="text-xs text-gym-dim">{item.label}</p>
            <p className="mt-1 text-2xl font-semibold">{item.value}</p>
          </Card>
        ))}
      </div>

      {readiness && (
        <Card>
          <h2 className="font-medium">Readiness</h2>
          <p className="mt-2 text-sm text-gym-muted">
            Sleep {readiness.sleep} · Energy {readiness.energy} · Soreness{" "}
            {readiness.soreness} · Stress {readiness.stress}
          </p>
        </Card>
      )}

      <div className="space-y-3">
        <div>
          <h2 className="text-lg font-medium">Next-session recommendations</h2>
          <p className="text-sm text-gym-muted">
            Deterministic rules · nothing changes until you approve
          </p>
        </div>

        {pending.length === 0 && decided.length === 0 && (
          <Card>
            <p className="text-sm text-gym-muted">Generating recommendations…</p>
          </Card>
        )}

        {pending.map((rec) => (
          <Card key={rec.id} glow>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs uppercase tracking-wide text-gym-blue">
                  {actionLabel(rec.action as RecAction)} · {rec.confidence} confidence
                </p>
                <h3 className="mt-1 font-medium">{rec.exerciseName}</h3>
              </div>
              {rec.proposedLoadKg != null && (
                <p className="rounded-control bg-gym-blue/15 px-2.5 py-1 text-sm text-gym-blue">
                  Target {rec.proposedLoadKg} kg
                  {rec.proposedRepsMin != null &&
                    rec.proposedRepsMax != null &&
                    ` · ${rec.proposedRepsMin}–${rec.proposedRepsMax}`}
                </p>
              )}
            </div>
            <p className="mt-3 text-sm text-gym-muted">{rec.explanation}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={async () => {
                  await setRecommendationStatus(rec.id, "approved");
                  toast("Recommendation approved — use it next session", "success");
                }}
              >
                Approve
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  await setRecommendationStatus(rec.id, "dismissed");
                  toast("Dismissed", "info");
                }}
              >
                Dismiss
              </Button>
            </div>
          </Card>
        ))}

        {decided.map((rec) => (
          <Card key={rec.id} className="opacity-80">
            <p className="text-xs uppercase text-gym-dim">
              {rec.status} · {actionLabel(rec.action as RecAction)}
            </p>
            <h3 className="mt-1 font-medium">{rec.exerciseName}</h3>
            <p className="mt-2 text-sm text-gym-muted">{rec.explanation}</p>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <Link href="/app">
          <Button size="lg">Done</Button>
        </Link>
        <Link href={`/app/workouts/${id}/edit`}>
          <Button size="lg" variant="secondary">
            Edit workout
          </Button>
        </Link>
        <Link href="/app/workouts">
          <Button size="lg" variant="ghost">
            Workout history
          </Button>
        </Link>
      </div>
    </div>
  );
}
