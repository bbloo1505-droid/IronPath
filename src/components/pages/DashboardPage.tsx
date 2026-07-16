"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Activity,
  TriangleAlert,
  TrendingUp,
  Weight,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CompositionChart } from "@/components/charts/CompositionChart";
import { db } from "@/lib/db";
import { getActiveSession } from "@/lib/workout/session";
import sampleDashboard from "../../../data/sample-dashboard.json";

type Latest = {
  id: string;
  scanTakenAt: string;
  weightKg: number;
  bodyFatPercent: number;
  leanMassKg: number;
};

export function DashboardPage() {
  const program = useLiveQuery(() => db.program.get("active"));
  const templates = useLiveQuery(() => db.templates.orderBy("sortIndex").toArray());
  const activeSession = useLiveQuery(() => getActiveSession());
  const latestWeight = useLiveQuery(() =>
    db.weights.orderBy("weighedOn").reverse().first(),
  );
  const recentPrs = useLiveQuery(async () => {
    const rows = await db.personalRecords.orderBy("achievedAt").reverse().toArray();
    return rows
      .filter((p) => p.recordType === "best_load" || p.recordType === "est_1rm")
      .slice(0, 6);
  });
  const pendingRecs = useLiveQuery(async () => {
    const rows = await db.recommendations
      .where("status")
      .equals("pending")
      .toArray();
    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);
  });
  const photoCount = useLiveQuery(() => db.photoSets.count());
  const latestPhoto = useLiveQuery(() =>
    db.photoSets.orderBy("takenOn").reverse().first(),
  );

  const [latest, setLatest] = useState<Latest | null>(null);
  const [weightSeries, setWeightSeries] = useState<
    { date: string; label: string; value: number | null }[]
  >([]);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/progress/body-comp?range=6m");
        if (!res.ok) return;
        const data = await res.json();
        setLatest(data.latest ?? null);
        const series = (data.points ?? [])
          .filter((p: { weightKg?: number }) => p.weightKg != null)
          .map((p: { date: string; weightKg: number }) => ({
            date: p.date,
            label: new Date(p.date + "T12:00:00").toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
            }),
            value: p.weightKg,
          }));
        setWeightSeries(series);
      } catch {
        // offline / not unlocked for cloud yet
      }
    })();
  }, []);

  const sequence = program?.sequence ?? [];
  const cursor = program?.sequenceCursor ?? 0;
  const nextSlug = sequence[cursor] ?? "upper-a";
  const nextTemplate = templates?.find((t) => t.id === nextSlug || t.slug === nextSlug);

  const compTiles = useMemo(() => {
    const weight =
      latest?.weightKg ??
      latestWeight?.weightKg ??
      sampleDashboard.weeklyWeightKg;
    return [
      { label: "Weight", value: `${Number(weight).toFixed(1)} kg` },
      {
        label: "Body fat",
        value: latest ? `${latest.bodyFatPercent.toFixed(1)}%` : "—",
      },
      {
        label: "Lean mass",
        value: latest ? `${latest.leanMassKg.toFixed(1)} kg` : "—",
      },
      { label: "Goal BF", value: "15%" },
    ];
  }, [latest, latestWeight]);

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-sm text-gym-muted">Dashboard</p>
          <h1 className="text-2xl font-semibold tracking-tight md:text-[32px]">
            Ready when you are
          </h1>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="relative overflow-hidden lg:col-span-4" glow>
          <div className="pointer-events-none absolute inset-y-0 right-0 w-1/2 opacity-30">
            <Image
              src="/decor/athlete-back-dashboard.png"
              alt=""
              fill
              className="object-contain object-right-bottom"
              sizes="280px"
            />
          </div>
          <p className="text-xs uppercase tracking-wider text-gym-blue">Next workout</p>
          <h2 className="mt-2 text-3xl font-semibold">
            {nextTemplate?.name ?? "Upper A"}
          </h2>
          <p className="mt-2 text-sm text-gym-muted">
            Sequence position {cursor + 1} of {sequence.length || 4}
          </p>
          <div className="relative z-10 mt-6 flex flex-wrap gap-2">
            {activeSession ? (
              <Link href="/app/workouts/active">
                <Button size="lg">Resume workout</Button>
              </Link>
            ) : (
              <Link href={`/app/workouts/start?template=${nextSlug}`}>
                <Button size="lg">Start workout</Button>
              </Link>
            )}
            <Link href="/app/program">
              <Button variant="secondary">Edit program</Button>
            </Link>
          </div>
        </Card>

        <Card className="lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity size={18} className="text-gym-blue" />
              <h3 className="font-medium">Body composition</h3>
            </div>
            <Link href="/app/progress" className="text-sm text-gym-blue">
              Open
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {compTiles.map((m) => (
              <div key={m.label} className="rounded-control bg-gym-surface2 p-3">
                <p className="text-xs text-gym-dim">{m.label}</p>
                <p className="mt-1 text-lg font-medium">{m.value}</p>
              </div>
            ))}
          </div>
          <div className="mt-3 h-[140px] overflow-hidden">
            <CompositionChart
              data={weightSeries}
              unit="kg"
              emptyMessage={
                latest
                  ? "Not enough points for a trend yet"
                  : "Import a scan to see your weight trend"
              }
            />
          </div>
        </Card>

        <Card className="lg:col-span-3">
          <div className="mb-3 flex items-center gap-2">
            <TrendingUp size={18} className="text-gym-green" />
            <h3 className="font-medium">Recent PRs</h3>
          </div>
          {(recentPrs ?? []).length === 0 ? (
            <p className="text-sm text-gym-muted">
              Finish workouts to unlock personal records.
            </p>
          ) : (
            <ul className="space-y-3">
              {(recentPrs ?? []).map((pr) => (
                <li key={pr.id} className="flex items-center justify-between text-sm">
                  <Link
                    href={`/app/exercises/${pr.exerciseId}`}
                    className="text-gym-muted hover:text-gym-text"
                  >
                    {pr.exerciseName}
                  </Link>
                  <span className="font-medium text-gym-green">
                    {pr.recordType === "est_1rm" ? "e1RM " : ""}
                    {pr.value} kg
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="lg:col-span-4">
          <div className="mb-3 flex items-center gap-2">
            <TriangleAlert size={18} className="text-gym-amber" />
            <h3 className="font-medium">Needs attention</h3>
          </div>
          {(pendingRecs ?? []).filter((r) =>
            ["reduce_load", "deload", "reduce_volume", "improve_technique"].includes(
              r.action,
            ),
          ).length === 0 ? (
            <ul className="space-y-3">
              {sampleDashboard.needsAttention.map((item) => (
                <li key={item.exercise} className="text-sm">
                  <p className="font-medium">{item.exercise}</p>
                  <p className="text-gym-muted">{item.reason}</p>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="space-y-3">
              {(pendingRecs ?? [])
                .filter((r) =>
                  ["reduce_load", "deload", "reduce_volume", "improve_technique"].includes(
                    r.action,
                  ),
                )
                .map((r) => (
                  <li key={r.id} className="text-sm">
                    <p className="font-medium">{r.exerciseName}</p>
                    <p className="text-gym-muted">{r.explanation}</p>
                  </li>
                ))}
            </ul>
          )}
        </Card>

        <Card className="lg:col-span-8">
          <h3 className="mb-4 font-medium">Workout sequence</h3>
          <div className="flex flex-wrap gap-2">
            {(templates ?? []).map((t, i) => {
              const active = t.slug === nextSlug || t.id === nextSlug;
              return (
                <div
                  key={t.id}
                  className={`rounded-control border px-4 py-3 text-sm ${
                    active
                      ? "border-gym-blue bg-gym-blue/10 text-gym-blue shadow-blue"
                      : "border-gym-border text-gym-muted"
                  }`}
                >
                  <span className="text-xs text-gym-dim">{i + 1}</span>
                  <p className="font-medium">{t.name}</p>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="lg:col-span-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Weight size={18} className="text-gym-cyan" />
              <div>
                <h3 className="font-medium">Weekly weigh-in</h3>
                <p className="text-sm text-gym-muted">Kilograms only</p>
              </div>
            </div>
            <Link href="/app/weigh-in">
              <Button variant="secondary">Log weight</Button>
            </Link>
          </div>
        </Card>

        <Card className="lg:col-span-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="font-medium">Progress photos</h3>
              <p className="text-sm text-gym-muted">
                {(photoCount ?? 0) === 0
                  ? "Front, side, back · every 4 weeks"
                  : latestPhoto
                    ? `Last set ${latestPhoto.takenOn} · ${photoCount} total`
                    : `${photoCount} sets`}
              </p>
            </div>
            <Link href="/app/photos">
              <Button variant="secondary">
                {(photoCount ?? 0) === 0 ? "Add photos" : "Open photos"}
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
