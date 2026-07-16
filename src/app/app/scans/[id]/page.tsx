"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

type Scan = Record<string, unknown>;
type Segment = {
  region: string;
  lean_mass_kg: number;
  fat_mass_kg: number;
};

export default function ScanDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [scan, setScan] = useState<Scan | null>(null);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [previous, setPrevious] = useState<Scan | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch(`/api/scans/${id}`);
      const data = await res.json();
      if (cancelled) return;
      if (!res.ok) {
        setError(data.error ?? "Failed to load");
        return;
      }
      setScan(data.scan);
      setSegments(data.segments ?? []);
      setPrevious(data.previous ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (error) {
    return (
      <Card>
        <p className="text-gym-red">{error}</p>
        <Link href="/app/scans">
          <Button className="mt-3" variant="secondary">
            Back
          </Button>
        </Link>
      </Card>
    );
  }

  if (!scan) return <p className="text-gym-muted">Loading scan…</p>;

  const metrics: [string, string][] = [
    ["Weight", `${Number(scan.weight_kg).toFixed(1)} kg`],
    ["Body fat", `${Number(scan.body_fat_percent).toFixed(1)}%`],
    ["Fat mass", `${Number(scan.fat_mass_kg).toFixed(1)} kg`],
    ["Lean mass", `${Number(scan.lean_mass_kg).toFixed(1)} kg`],
    ["Skeletal muscle", `${Number(scan.skeletal_muscle_mass_kg).toFixed(1)} kg`],
    ["Visceral level", `${scan.visceral_fat_level}`],
    ["Ab circumference", `${Number(scan.abdominal_circumference_cm).toFixed(1)} cm`],
    ["BWI", scan.bwi_score != null ? String(scan.bwi_score) : "—"],
    ["Bio age", scan.bio_age != null ? String(scan.bio_age) : "—"],
    ["BMR", scan.bmr_kcal != null ? `${scan.bmr_kcal} kcal` : "—"],
  ];

  function delta(key: string, unit = "") {
    if (!previous || previous[key] == null || scan![key] == null) return null;
    const d = Number(scan![key]) - Number(previous[key]);
    const sign = d > 0 ? "+" : "";
    return `${sign}${d.toFixed(2)}${unit}`;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-gym-muted">Scan detail</p>
          <h1 className="text-2xl font-semibold">
            {new Date(String(scan.scan_taken_at)).toLocaleString()}
          </h1>
          <p className="mt-1 text-sm text-gym-muted">
            {String(scan.source_filename ?? "Evolt PDF")} · {String(scan.parser_version)}
          </p>
        </div>
        <Link href="/app/scans">
          <Button variant="secondary">All scans</Button>
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        {metrics.map(([label, value]) => (
          <Card key={label} className="py-3">
            <p className="text-xs text-gym-dim">{label}</p>
            <p className="mt-1 text-lg font-medium">{value}</p>
          </Card>
        ))}
      </div>

      {previous && (
        <Card>
          <h2 className="mb-3 font-medium">Compared to previous scan</h2>
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {[
              ["Weight", delta("weight_kg", " kg")],
              ["Body fat", delta("body_fat_percent", "%")],
              ["Lean mass", delta("lean_mass_kg", " kg")],
              ["Fat mass", delta("fat_mass_kg", " kg")],
              ["Skeletal muscle", delta("skeletal_muscle_mass_kg", " kg")],
              ["Ab circumference", delta("abdominal_circumference_cm", " cm")],
            ].map(([label, value]) => (
              <li key={label} className="flex justify-between gap-2 border-b border-gym-border/50 py-2">
                <span className="text-gym-muted">{label}</span>
                <span
                  className={
                    value?.startsWith("+")
                      ? "text-gym-amber"
                      : value?.startsWith("-")
                        ? "text-gym-green"
                        : ""
                  }
                >
                  {value ?? "—"}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-gym-dim">
            Previous: {new Date(String(previous.scan_taken_at)).toLocaleString()}
          </p>
        </Card>
      )}

      <Card>
        <h2 className="mb-3 font-medium">Segmental lean / fat</h2>
        <ul className="space-y-2 text-sm">
          {segments.map((s) => (
            <li
              key={s.region}
              className="flex justify-between gap-2 border-b border-gym-border/50 py-2 last:border-0"
            >
              <span className="capitalize text-gym-muted">
                {s.region.replace("_", " ")}
              </span>
              <span>
                Lean {Number(s.lean_mass_kg).toFixed(2)} kg · Fat{" "}
                {Number(s.fat_mass_kg).toFixed(2)} kg
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
