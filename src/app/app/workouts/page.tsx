"use client";

import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { db } from "@/lib/db";
import { formatDuration } from "@/lib/domain/types";
import { getActiveSession, sessionStats } from "@/lib/workout/session";
import { useEffect, useState } from "react";

function SessionStatsLine({ sessionId, startedAt, endedAt }: {
  sessionId: string;
  startedAt: string;
  endedAt?: string;
}) {
  const [stats, setStats] = useState<{
    workingSetsCompleted: number;
    totalVolumeKg: number;
  } | null>(null);

  useEffect(() => {
    void sessionStats(sessionId).then((s) =>
      setStats({
        workingSetsCompleted: s.workingSetsCompleted,
        totalVolumeKg: s.totalVolumeKg,
      }),
    );
  }, [sessionId]);

  const duration = formatDuration(
    new Date(endedAt ?? startedAt).getTime() - new Date(startedAt).getTime(),
  );

  return (
    <p className="text-sm text-gym-muted">
      {new Date(startedAt).toLocaleString()}
      {stats
        ? ` · ${stats.workingSetsCompleted} working sets · ${stats.totalVolumeKg} kg · ${duration}`
        : ""}
    </p>
  );
}

export default function WorkoutsPage() {
  const sessions = useLiveQuery(() =>
    db.sessions.orderBy("startedAt").reverse().limit(30).toArray(),
  );
  const program = useLiveQuery(() => db.program.get("active"));
  const active = useLiveQuery(() => getActiveSession());
  const next = program?.sequence[program.sequenceCursor] ?? "upper-a";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-gym-muted">Workouts</p>
          <h1 className="text-2xl font-semibold">History & start</h1>
        </div>
        {active ? (
          <Link href="/app/workouts/active">
            <Button>Resume active</Button>
          </Link>
        ) : (
          <Link href={`/app/workouts/start?template=${next}`}>
            <Button>Start next ({next})</Button>
          </Link>
        )}
      </div>

      <div className="space-y-3">
        {(sessions ?? []).length === 0 && (
          <Card>
            <p className="text-gym-muted">No workouts yet. Start your first session.</p>
          </Card>
        )}
        {(sessions ?? []).map((s) => (
          <Card key={s.id} className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-medium">{s.templateName}</p>
              <SessionStatsLine
                sessionId={s.id}
                startedAt={s.startedAt}
                endedAt={s.endedAt}
              />
              <p className="mt-1 text-xs uppercase tracking-wide text-gym-dim">{s.status}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {s.status === "completed" && (
                <>
                  <Link href={`/app/workouts/${s.id}/summary`}>
                    <Button variant="secondary" size="sm">
                      Summary
                    </Button>
                  </Link>
                  <Link href={`/app/workouts/${s.id}/edit`}>
                    <Button size="sm">Edit</Button>
                  </Link>
                </>
              )}
              {s.status === "active" && (
                <Link href="/app/workouts/active">
                  <Button size="sm">Continue</Button>
                </Link>
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
