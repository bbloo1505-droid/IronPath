import { NextRequest, NextResponse } from "next/server";
import { getSessionFromCookies, OWNER_PROFILE_ID } from "@/lib/auth/server-pin";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/server";

export const runtime = "nodejs";

const POSES = ["front", "side", "back"] as const;

export async function GET() {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ sets: [], configured: false });
    }
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const supabase = getSupabaseAdmin();
    const { data: sets, error } = await supabase
      .from("progress_photo_sets")
      .select("id, client_id, taken_on, notes, created_at")
      .eq("profile_id", OWNER_PROFILE_ID)
      .is("deleted_at", null)
      .order("taken_on", { ascending: false });

    if (error) throw new Error(error.message);

    const enriched = [];
    for (const set of sets ?? []) {
      const { data: photos } = await supabase
        .from("progress_photos")
        .select("id, pose, storage_path")
        .eq("photo_set_id", set.id)
        .is("deleted_at", null);

      const withUrls = [];
      for (const photo of photos ?? []) {
        const { data: signed } = await supabase.storage
          .from("progress-photos")
          .createSignedUrl(photo.storage_path, 3600);
        withUrls.push({
          pose: photo.pose,
          url: signed?.signedUrl ?? null,
        });
      }
      enriched.push({
        id: set.id,
        clientId: set.client_id,
        takenOn: set.taken_on,
        notes: set.notes,
        photos: withUrls,
      });
    }

    return NextResponse.json({ sets: enriched, configured: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to list photos" },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Supabase is not configured", skipped: true },
        { status: 503 },
      );
    }

    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const form = await req.formData();
    const takenOn = String(form.get("takenOn") ?? "");
    const clientId = String(form.get("clientId") ?? crypto.randomUUID());
    const notes = form.get("notes") ? String(form.get("notes")) : null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(takenOn)) {
      return NextResponse.json({ error: "takenOn (YYYY-MM-DD) required" }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const setId = clientId;

    const { error: setError } = await supabase.from("progress_photo_sets").upsert(
      {
        id: setId,
        client_id: clientId,
        profile_id: OWNER_PROFILE_ID,
        taken_on: takenOn,
        notes,
        updated_at: new Date().toISOString(),
        deleted_at: null,
      },
      { onConflict: "client_id" },
    );
    if (setError) throw new Error(setError.message);

    const uploaded: { pose: string; storagePath: string }[] = [];

    for (const pose of POSES) {
      const file = form.get(pose);
      if (!(file instanceof File) || file.size === 0) continue;
      const storagePath = `${OWNER_PROFILE_ID}/${setId}/${pose}.jpg`;
      const bytes = Buffer.from(await file.arrayBuffer());
      const { error: uploadError } = await supabase.storage
        .from("progress-photos")
        .upload(storagePath, bytes, {
          contentType: file.type || "image/jpeg",
          upsert: true,
        });
      if (uploadError) throw new Error(uploadError.message);

      const { error: photoError } = await supabase.from("progress_photos").upsert(
        {
          photo_set_id: setId,
          pose,
          storage_path: storagePath,
          deleted_at: null,
        },
        { onConflict: "photo_set_id,pose" },
      );
      if (photoError) throw new Error(photoError.message);
      uploaded.push({ pose, storagePath });
    }

    return NextResponse.json({ id: setId, clientId, photos: uploaded });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload failed" },
      { status: 500 },
    );
  }
}
