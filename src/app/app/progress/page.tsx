"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CompositionChart, ChartPoint } from "@/components/charts/CompositionChart";

type MetricKey =
  | "weightKg"
  | "bodyFatPercent"
  | "fatMassKg"
  | "leanMassKg"
  | "skeletalMuscleMassKg"
  | "visceralFatLevel"
  | "abdominalCircumferenceCm";

type Point = {
  date: string;
  at: string;
  source: string;
  scanId?: string;
  weightKg?: number;
  bodyFatPercent?: number;
  fatMassKg?: number;
  leanMassKg?: number;
  skeletalMuscleMassKg?: number;
  visceralFatLevel?: number;
  abdominalCircumferenceCm?: number;
};

type Latest = {
  id: string;
  scanTakenAt: string;
  weightKg: number;
  bodyFatPercent: number;
  fatMassKg: number;
  leanMassKg: number;
  skeletalMuscleMassKg: number;
  visceralFatLevel: number;
  abdominalCircumferenceCm: number;
};

const METRICS: {
  key: MetricKey;
  label: string;
  unit: string;
  scale: "kg" | "percent" | "level" | "cm";
}[] = [
  { key: "weightKg", label: "Weight", unit: "kg", scale: "kg" },
  { key: "bodyFatPercent", label: "Body fat %", unit: "%", scale: "percent" },
  { key: "fatMassKg", label: "Fat mass", unit: "kg", scale: "kg" },
  { key: "leanMassKg", label: "Lean mass", unit: "kg", scale: "kg" },
  {
    key: "skeletalMuscleMassKg",
    label: "Skeletal muscle",
    unit: "kg",
    scale: "kg",
  },
  { key: "visceralFatLevel", label: "Visceral fat", unit: "", scale: "level" },
  {
    key: "abdominalCircumferenceCm",
    label: "Ab circumference",
    unit: "cm",
    scale: "cm",
  },
];

const RANGES = [
  { id: "3m", label: "3M" },
  { id: "6m", label: "6M" },
  { id: "1y", label: "1Y" },
  { id: "all", label: "All" },
] as const;

function formatLabel(isoDate: string) {
  const d = new Date(isoDate + "T12:00:00");
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function ProgressPage() {
  const [range, setRange] = useState<(typeof RANGES)[number]["id"]>("all");
  const [metric, setMetric] = useState<MetricKey>("weightKg");
  const [overlayLean, setOverlayLean] = useState(false);
  const [points, setPoints] = useState<Point[]>([]);
  const [latest, setLatest] = useState<Latest | null>(null);
  const [previous, setPrevious] = useState<Latest | null>(null);
  const [goal, setGoal] = useState(15);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/progress/body-comp?range=${range}`);
        const data = await res.json();
        if (cancelled || !res.ok) return;
        setPoints(data.points ?? []);
        setLatest(data.latest ?? null);
        setPrevious(data.previous ?? null);
        setGoal(data.goalBodyFatPercent ?? 15);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [range]);

  const activeMetric = METRICS.find((m) => m.key === metric)!;
  const canOverlay =
    activeMetric.scale === "kg" && metric !== "leanMassKg";

  const chartData: ChartPoint[] = useMemo(() => {
    return points
      .map((p) => {
        const value = p[metric];
        if (value == null && metric !== "weightKg") {
          // weigh-ins only have weight
          if (p.source === "weigh_in") return null;
        }
        return {
          date: p.date,
          label: formatLabel(p.date),
          value: value ?? null,
          secondary:
            overlayLean && canOverlay ? (p.leanMassKg ?? null) : null,
        };
      })
      .filter(Boolean) as ChartPoint[];
  }, [points, metric, overlayLean, canOverlay]);

  const goalProgress =
    latest != null
      ? Math.max(
          0,
          Math.min(
            100,
            ((40 - latest.bodyFatPercent) / (40 - goal)) * 100,
          ),
        )
      : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-gym-muted">Progress</p>
          <h1 className="text-2xl font-semibold">Body composition</h1>
        </div>
        <div className="flex gap-2">
          <Link href="/app/weigh-in">
            <Button variant="secondary">Log weight</Button>
          </Link>
          <Link href="/app/scans">
            <Button>Import scan</Button>
          </Link>
        </div>
      </div>

      <div className="flex gap-2 text-sm">
        <span className="rounded-control bg-gym-blue/15 px-3 py-1.5 text-gym-blue">
          Body composition
        </span>
        <Link
          href="/app/exercises"
          className="rounded-control px-3 py-1.5 text-gym-muted hover:text-gym-text"
        >
          Strength
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-medium">{activeMetric.label}</h2>
            <div className="flex flex-wrap gap-1">
              {RANGES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRange(r.id)}
                  className={`focus-ring rounded-control px-2.5 py-1 text-xs ${
                    range === r.id
                      ? "bg-gym-blue/15 text-gym-blue"
                      : "text-gym-muted hover:text-gym-text"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
            {METRICS.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => {
                  setMetric(m.key);
                  if (m.scale !== "kg") setOverlayLean(false);
                }}
                className={`focus-ring whitespace-nowrap rounded-control border px-3 py-1.5 text-xs ${
                  metric === m.key
                    ? "border-gym-blue bg-gym-blue/10 text-gym-blue"
                    : "border-gym-border text-gym-muted"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {canOverlay && (
            <label className="mb-3 flex items-center gap-2 text-xs text-gym-muted">
              <input
                type="checkbox"
                className="accent-gym-blue"
                checked={overlayLean}
                onChange={(e) => setOverlayLean(e.target.checked)}
              />
              Overlay lean mass (kg)
            </label>
          )}

          {loading ? (
            <div className="flex h-[260px] items-center justify-center text-sm text-gym-muted">
              Loading chart…
            </div>
          ) : (
            <div className="h-[260px] w-full overflow-hidden sm:h-[320px]">
              <CompositionChart
                data={chartData}
                unit={activeMetric.unit}
                secondaryName={overlayLean && canOverlay ? "Lean mass" : undefined}
                emptyMessage="Import scans or log weigh-ins to see this chart."
              />
            </div>
          )}
        </Card>

        <Card className="lg:col-span-4">
          <h2 className="mb-3 font-medium">Goal · 15% body fat</h2>
          {latest ? (
            <div className="flex flex-col items-center text-center">
              <div
                className="relative flex size-36 items-center justify-center rounded-full"
                style={{
                  background: `conic-gradient(#1687FF ${goalProgress}%, #112033 0)`,
                }}
              >
                <div className="flex size-[7.25rem] flex-col items-center justify-center rounded-full bg-gym-surface">
                  <p className="text-2xl font-semibold">
                    {latest.bodyFatPercent.toFixed(1)}%
                  </p>
                  <p className="text-xs text-gym-dim">current</p>
                </div>
              </div>
              <p className="mt-4 text-sm text-gym-muted">
                {(latest.bodyFatPercent - goal).toFixed(1)}% to goal
              </p>
            </div>
          ) : (
            <p className="text-sm text-gym-muted">
              Import a scan to track progress toward 15% body fat.
            </p>
          )}
        </Card>

        <Card className="lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-medium">Latest snapshot</h2>
            {latest && (
              <Link href={`/app/scans/${latest.id}`} className="text-sm text-gym-blue">
                View scan
              </Link>
            )}
          </div>
          {!latest ? (
            <p className="text-sm text-gym-muted">No scans imported yet.</p>
          ) : (
            <>
              <p className="mb-3 text-sm text-gym-muted">
                {new Date(latest.scanTakenAt).toLocaleString()}
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  ["Weight", `${latest.weightKg.toFixed(1)} kg`],
                  ["Body fat", `${latest.bodyFatPercent.toFixed(1)}%`],
                  ["Fat mass", `${latest.fatMassKg.toFixed(1)} kg`],
                  ["Lean mass", `${latest.leanMassKg.toFixed(1)} kg`],
                  ["Skeletal muscle", `${latest.skeletalMuscleMassKg.toFixed(1)} kg`],
                  ["Visceral", `${latest.visceralFatLevel}`],
                  ["Ab circ.", `${latest.abdominalCircumferenceCm.toFixed(1)} cm`],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-control bg-gym-surface2 p-3">
                    <p className="text-xs text-gym-dim">{label}</p>
                    <p className="mt-1 text-lg font-medium">{value}</p>
                  </div>
                ))}
              </div>
            </>
          )}
        </Card>

        <Card className="lg:col-span-5">
          <h2 className="mb-3 font-medium">Compared to previous scan</h2>
          {!latest || !previous ? (
            <p className="text-sm text-gym-muted">
              Import a second scan to see scan-to-scan changes.
            </p>
          ) : (
            <ul className="space-y-2 text-sm">
              {(
                [
                  ["Weight", latest.weightKg - previous.weightKg, " kg"],
                  ["Body fat", latest.bodyFatPercent - previous.bodyFatPercent, "%"],
                  ["Fat mass", latest.fatMassKg - previous.fatMassKg, " kg"],
                  ["Lean mass", latest.leanMassKg - previous.leanMassKg, " kg"],
                  [
                    "Ab circ.",
                    latest.abdominalCircumferenceCm -
                      previous.abdominalCircumferenceCm,
                    " cm",
                  ],
                ] as [string, number, string][]
              ).map(([label, delta, unit]) => {
                const sign = delta > 0 ? "+" : "";
                const good =
                  label === "Lean mass" ? delta >= 0 : delta <= 0;
                return (
                  <li
                    key={label}
                    className="flex justify-between gap-2 border-b border-gym-border/50 py-2 last:border-0"
                  >
                    <span className="text-gym-muted">{label}</span>
                    <span className={good ? "text-gym-green" : "text-gym-amber"}>
                      {sign}
                      {delta.toFixed(2)}
                      {unit}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
