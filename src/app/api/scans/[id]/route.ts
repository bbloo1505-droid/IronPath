import { NextResponse } from "next/server";
import { getSessionFromCookies, OWNER_PROFILE_ID } from "@/lib/auth/server-pin";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/server";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ error: "Not configured" }, { status: 503 });
    }
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    const supabase = getSupabaseAdmin();

    const { data: scan, error } = await supabase
      .from("body_scans")
      .select("*")
      .eq("id", id)
      .eq("profile_id", OWNER_PROFILE_ID)
      .maybeSingle();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!scan) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const { data: segments } = await supabase
      .from("body_scan_segments")
      .select("*")
      .eq("body_scan_id", id);

    const { data: previous } = await supabase
      .from("body_scans")
      .select(
        "id, scan_taken_at, weight_kg, body_fat_percent, lean_mass_kg, fat_mass_kg, skeletal_muscle_mass_kg, abdominal_circumference_cm, visceral_fat_level",
      )
      .eq("profile_id", OWNER_PROFILE_ID)
      .lt("scan_taken_at", scan.scan_taken_at)
      .is("deleted_at", null)
      .order("scan_taken_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    return NextResponse.json({ scan, segments: segments ?? [], previous });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed" },
      { status: 500 },
    );
  }
}
