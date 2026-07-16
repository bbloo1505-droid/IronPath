import { NextRequest, NextResponse } from "next/server";
import { getSessionFromCookies, OWNER_PROFILE_ID } from "@/lib/auth/server-pin";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/server";

export type BodyCompPoint = {
  date: string; // ISO date
  at: string; // full ISO timestamp
  source: "scan" | "weigh_in";
  scanId?: string;
  weightKg?: number;
  bodyFatPercent?: number;
  fatMassKg?: number;
  leanMassKg?: number;
  skeletalMuscleMassKg?: number;
  visceralFatLevel?: number;
  abdominalCircumferenceCm?: number;
};

export async function GET(req: NextRequest) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ configured: false, points: [], latest: null });
    }

    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const range = req.nextUrl.searchParams.get("range") ?? "all"; // 3m | 6m | 1y | all
    const now = new Date();
    let since: Date | null = null;
    if (range === "3m") since = new Date(now.getTime() - 90 * 86400000);
    if (range === "6m") since = new Date(now.getTime() - 180 * 86400000);
    if (range === "1y") since = new Date(now.getTime() - 365 * 86400000);

    const supabase = getSupabaseAdmin();

    let scansQuery = supabase
      .from("body_scans")
      .select(
        "id, scan_taken_at, weight_kg, body_fat_percent, fat_mass_kg, lean_mass_kg, skeletal_muscle_mass_kg, visceral_fat_level, abdominal_circumference_cm",
      )
      .eq("profile_id", OWNER_PROFILE_ID)
      .is("deleted_at", null)
      .order("scan_taken_at", { ascending: true });

    if (since) {
      scansQuery = scansQuery.gte("scan_taken_at", since.toISOString());
    }

    const { data: scans, error: scansError } = await scansQuery;
    if (scansError) {
      return NextResponse.json({ error: scansError.message }, { status: 500 });
    }

    let weightsQuery = supabase
      .from("body_weight_entries")
      .select("id, weighed_on, weight_kg, source")
      .eq("profile_id", OWNER_PROFILE_ID)
      .is("deleted_at", null)
      .order("weighed_on", { ascending: true });

    if (since) {
      weightsQuery = weightsQuery.gte("weighed_on", since.toISOString().slice(0, 10));
    }

    const { data: weights, error: weightsError } = await weightsQuery;
    if (weightsError) {
      return NextResponse.json({ error: weightsError.message }, { status: 500 });
    }

    const points: BodyCompPoint[] = [];

    for (const s of scans ?? []) {
      points.push({
        date: String(s.scan_taken_at).slice(0, 10),
        at: s.scan_taken_at,
        source: "scan",
        scanId: s.id,
        weightKg: Number(s.weight_kg),
        bodyFatPercent: Number(s.body_fat_percent),
        fatMassKg: Number(s.fat_mass_kg),
        leanMassKg: Number(s.lean_mass_kg),
        skeletalMuscleMassKg: Number(s.skeletal_muscle_mass_kg),
        visceralFatLevel: Number(s.visceral_fat_level),
        abdominalCircumferenceCm: Number(s.abdominal_circumference_cm),
      });
    }

    // Add weigh-ins that aren't already covered by a scan on the same day
    const scanDays = new Set(points.map((p) => p.date));
    for (const w of weights ?? []) {
      const day = String(w.weighed_on);
      if (scanDays.has(day) && w.source === "evolt_scan") continue;
      if (scanDays.has(day)) {
        // Prefer scan metrics for that day; skip duplicate manual weight on same day
        continue;
      }
      points.push({
        date: day,
        at: `${day}T12:00:00+10:00`,
        source: "weigh_in",
        weightKg: Number(w.weight_kg),
      });
    }

    points.sort((a, b) => a.at.localeCompare(b.at));

    const latestScan = [...(scans ?? [])].reverse()[0] ?? null;
    const previousScan = [...(scans ?? [])].reverse()[1] ?? null;

    const goalBodyFatPercent = 15;
    const profile = await supabase
      .from("profiles")
      .select("goal_body_fat_percent")
      .eq("id", OWNER_PROFILE_ID)
      .maybeSingle();

    return NextResponse.json({
      configured: true,
      range,
      goalBodyFatPercent:
        Number(profile.data?.goal_body_fat_percent) || goalBodyFatPercent,
      points,
      latest: latestScan
        ? {
            id: latestScan.id,
            scanTakenAt: latestScan.scan_taken_at,
            weightKg: Number(latestScan.weight_kg),
            bodyFatPercent: Number(latestScan.body_fat_percent),
            fatMassKg: Number(latestScan.fat_mass_kg),
            leanMassKg: Number(latestScan.lean_mass_kg),
            skeletalMuscleMassKg: Number(latestScan.skeletal_muscle_mass_kg),
            visceralFatLevel: Number(latestScan.visceral_fat_level),
            abdominalCircumferenceCm: Number(
              latestScan.abdominal_circumference_cm,
            ),
          }
        : null,
      previous: previousScan
        ? {
            id: previousScan.id,
            scanTakenAt: previousScan.scan_taken_at,
            weightKg: Number(previousScan.weight_kg),
            bodyFatPercent: Number(previousScan.body_fat_percent),
            fatMassKg: Number(previousScan.fat_mass_kg),
            leanMassKg: Number(previousScan.lean_mass_kg),
            skeletalMuscleMassKg: Number(previousScan.skeletal_muscle_mass_kg),
            visceralFatLevel: Number(previousScan.visceral_fat_level),
            abdominalCircumferenceCm: Number(
              previousScan.abdominal_circumference_cm,
            ),
          }
        : null,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed" },
      { status: 500 },
    );
  }
}
