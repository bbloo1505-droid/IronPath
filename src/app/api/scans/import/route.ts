import { NextRequest, NextResponse } from "next/server";
import { getSessionFromCookies, OWNER_PROFILE_ID } from "@/lib/auth/server-pin";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/server";
import { parseEvoltPdf } from "@/lib/parsers";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Supabase is not configured" },
        { status: 503 },
      );
    }

    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized — unlock first" }, { status: 401 });
    }

    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "PDF file required" }, { status: 400 });
    }
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      return NextResponse.json({ error: "Only PDF files are supported" }, { status: 400 });
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const parsed = await parseEvoltPdf({ bytes, filename: file.name });

    if (!parsed.ok) {
      return NextResponse.json(
        { error: parsed.message, code: parsed.code },
        { status: 422 },
      );
    }

    const supabase = getSupabaseAdmin();
    const sha256 = parsed.sha256!;
    const scan = parsed.scan;

    const { data: existing } = await supabase
      .from("body_scans")
      .select("id, scan_taken_at, weight_kg, body_fat_percent")
      .eq("profile_id", OWNER_PROFILE_ID)
      .eq("content_sha256", sha256)
      .maybeSingle();

    if (existing) {
      return NextResponse.json(
        {
          error: "This scan is already in IronPath.",
          code: "DUPLICATE_SCAN",
          scanId: existing.id,
        },
        { status: 409 },
      );
    }

    const storagePath = `${OWNER_PROFILE_ID}/${sha256}.pdf`;
    const { error: uploadError } = await supabase.storage
      .from("evolt-pdfs")
      .upload(storagePath, Buffer.from(bytes), {
        contentType: "application/pdf",
        upsert: false,
      });

    if (uploadError && !uploadError.message.toLowerCase().includes("exists")) {
      return NextResponse.json(
        { error: `Storage upload failed: ${uploadError.message}` },
        { status: 500 },
      );
    }

    const { data: previous } = await supabase
      .from("body_scans")
      .select(
        "id, scan_taken_at, weight_kg, body_fat_percent, lean_mass_kg, fat_mass_kg, skeletal_muscle_mass_kg, abdominal_circumference_cm",
      )
      .eq("profile_id", OWNER_PROFILE_ID)
      .is("deleted_at", null)
      .order("scan_taken_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const { data: inserted, error: insertError } = await supabase
      .from("body_scans")
      .insert({
        profile_id: OWNER_PROFILE_ID,
        provider: scan.provider,
        parser_version: scan.parserVersion,
        scan_taken_at: scan.scanTakenAt,
        source_filename: scan.sourceFilename ?? file.name,
        source_storage_path: storagePath,
        content_sha256: sha256,
        raw_text: scan.rawText,
        height_cm: scan.heightCm,
        weight_kg: scan.weightKg,
        body_fat_percent: scan.bodyFatPercent,
        fat_mass_kg: scan.fatMassKg,
        lean_mass_kg: scan.leanMassKg,
        skeletal_muscle_mass_kg: scan.skeletalMuscleMassKg,
        protein_kg: scan.proteinKg ?? null,
        mineral_kg: scan.mineralKg ?? null,
        total_body_water_kg: scan.totalBodyWaterKg ?? null,
        intracellular_fluid_kg: scan.intracellularFluidKg ?? null,
        extracellular_fluid_kg: scan.extracellularFluidKg ?? null,
        subcutaneous_fat_mass_kg: scan.subcutaneousFatMassKg ?? null,
        visceral_fat_mass_kg: scan.visceralFatMassKg ?? null,
        visceral_fat_area_cm2: scan.visceralFatAreaCm2 ?? null,
        visceral_fat_level: scan.visceralFatLevel,
        bmr_kcal: scan.bmrKcal ?? null,
        tee_kcal: scan.teeKcal ?? null,
        bio_age: scan.bioAge ?? null,
        bwi_score: scan.bwiScore ?? null,
        abdominal_circumference_cm: scan.abdominalCircumferenceCm,
        waist_to_hip_ratio: scan.waistToHipRatio ?? null,
        nutrition: scan.nutrition ?? null,
      })
      .select("id")
      .single();

    if (insertError || !inserted) {
      return NextResponse.json(
        { error: insertError?.message ?? "Failed to save scan" },
        { status: 500 },
      );
    }

    if (scan.segments.length) {
      const { error: segError } = await supabase.from("body_scan_segments").insert(
        scan.segments.map((s) => ({
          body_scan_id: inserted.id,
          region: s.region,
          lean_mass_kg: s.leanMassKg,
          fat_mass_kg: s.fatMassKg,
        })),
      );
      if (segError) {
        return NextResponse.json(
          { error: `Scan saved but segments failed: ${segError.message}` },
          { status: 500 },
        );
      }
    }

    // Mirror weight into weekly weight table (source evolt_scan) — upsert by day
    const weighedOn = scan.scanTakenAt.slice(0, 10);
    await supabase.from("body_weight_entries").upsert(
      {
        id: crypto.randomUUID(),
        client_id: crypto.randomUUID(),
        profile_id: OWNER_PROFILE_ID,
        weighed_on: weighedOn,
        weight_kg: scan.weightKg,
        source: "evolt_scan",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "profile_id,weighed_on" },
    );

    const delta = previous
      ? {
          weightKg: Number((scan.weightKg - Number(previous.weight_kg)).toFixed(2)),
          bodyFatPercent: Number(
            (scan.bodyFatPercent - Number(previous.body_fat_percent)).toFixed(2),
          ),
          leanMassKg: Number(
            (scan.leanMassKg - Number(previous.lean_mass_kg)).toFixed(2),
          ),
          fatMassKg: Number((scan.fatMassKg - Number(previous.fat_mass_kg)).toFixed(2)),
          previousScanId: previous.id,
          previousTakenAt: previous.scan_taken_at,
        }
      : null;

    return NextResponse.json({
      ok: true,
      scanId: inserted.id,
      confidence: parsed.confidence,
      scan: {
        scanTakenAt: scan.scanTakenAt,
        weightKg: scan.weightKg,
        bodyFatPercent: scan.bodyFatPercent,
        leanMassKg: scan.leanMassKg,
        fatMassKg: scan.fatMassKg,
        skeletalMuscleMassKg: scan.skeletalMuscleMassKg,
        visceralFatLevel: scan.visceralFatLevel,
        abdominalCircumferenceCm: scan.abdominalCircumferenceCm,
      },
      comparedToPrevious: delta,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Import failed" },
      { status: 500 },
    );
  }
}

export async function GET() {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ scans: [], configured: false });
    }
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("body_scans")
      .select(
        "id, scan_taken_at, weight_kg, body_fat_percent, lean_mass_kg, fat_mass_kg, skeletal_muscle_mass_kg, visceral_fat_level, abdominal_circumference_cm, source_filename, parser_version",
      )
      .eq("profile_id", OWNER_PROFILE_ID)
      .is("deleted_at", null)
      .order("scan_taken_at", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ configured: true, scans: data ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to list scans" },
      { status: 500 },
    );
  }
}
