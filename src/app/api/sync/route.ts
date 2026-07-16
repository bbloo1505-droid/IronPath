import { NextRequest, NextResponse } from "next/server";
import { getSessionFromCookies, OWNER_PROFILE_ID } from "@/lib/auth/server-pin";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/server";

type Mutation = {
  id: string;
  entity: string;
  clientId: string;
  op: "upsert" | "delete";
  payload: Record<string, unknown>;
  createdAt: string;
};

function asIso(value: unknown, fallback = new Date().toISOString()) {
  if (typeof value === "string" && value) return value;
  return fallback;
}

async function upsertSet(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  payload: Record<string, unknown>,
) {
  const clientId = String(payload.clientId ?? payload.id);
  const row = {
    id: clientId,
    client_id: clientId,
    workout_session_exercise_id: String(payload.sessionExerciseId),
    set_index: Number(payload.setIndex),
    set_type: String(payload.setType),
    load_kg: payload.loadKg ?? null,
    reps: payload.reps ?? null,
    rir: payload.rir ?? null,
    is_completed: Boolean(payload.isCompleted),
    completed_at: payload.completedAt ?? null,
    is_technical_failure: Boolean(payload.isTechnicalFailure),
    updated_at: asIso(payload.updatedAt),
    deleted_at: payload.deletedAt ?? null,
  };

  const { data: existing } = await supabase
    .from("workout_sets")
    .select("updated_at")
    .eq("client_id", clientId)
    .maybeSingle();

  if (
    existing?.updated_at &&
    new Date(existing.updated_at).getTime() > new Date(row.updated_at).getTime()
  ) {
    return { skipped: true };
  }

  const { error } = await supabase.from("workout_sets").upsert(row, {
    onConflict: "client_id",
  });
  if (error) throw new Error(error.message);
  return { skipped: false };
}

async function upsertSession(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  payload: Record<string, unknown>,
) {
  const clientId = String(payload.clientId ?? payload.id);
  const row = {
    id: clientId,
    client_id: clientId,
    profile_id: OWNER_PROFILE_ID,
    workout_template_id: payload.templateId ?? null,
    template_name: payload.templateName ?? null,
    status: String(payload.status),
    started_at: asIso(payload.startedAt),
    ended_at: payload.endedAt ?? null,
    updated_at: asIso(payload.updatedAt),
    created_at: asIso(payload.createdAt),
    deleted_at: payload.deletedAt ?? null,
  };

  const { error } = await supabase.from("workout_sessions").upsert(row, {
    onConflict: "client_id",
  });
  if (error) throw new Error(error.message);
}

async function upsertSessionExercise(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  payload: Record<string, unknown>,
) {
  const clientId = String(payload.clientId ?? payload.id);
  const row = {
    id: clientId,
    client_id: clientId,
    workout_session_id: String(payload.sessionId),
    exercise_id: payload.exerciseId ?? null,
    exercise_name: String(payload.exerciseName ?? "Exercise"),
    position: Number(payload.position ?? 0),
    target_sets: Number(payload.targetSets ?? 0),
    reps_min: Number(payload.repsMin ?? 0),
    reps_max: Number(payload.repsMax ?? 0),
    rir_start: Number(payload.rirStart ?? 0),
    rir_end: Number(payload.rirEnd ?? 0),
    rest_sec: Number(payload.restSec ?? 90),
    load_mode: String(payload.loadMode ?? "total"),
    status: String(payload.status ?? "pending"),
    updated_at: new Date().toISOString(),
  };
  const { error } = await supabase.from("workout_session_exercises").upsert(row, {
    onConflict: "client_id",
  });
  if (error) throw new Error(error.message);
}

async function upsertReadiness(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  payload: Record<string, unknown>,
) {
  const clientId = String(payload.clientId ?? payload.id);
  const row = {
    id: clientId,
    client_id: clientId,
    profile_id: OWNER_PROFILE_ID,
    workout_session_id: String(payload.sessionId),
    sleep: Number(payload.sleep),
    energy: Number(payload.energy),
    soreness: Number(payload.soreness),
    stress: Number(payload.stress),
    note: payload.note ?? null,
    created_at: asIso(payload.createdAt),
    updated_at: new Date().toISOString(),
  };
  const { error } = await supabase.from("readiness_checkins").upsert(row, {
    onConflict: "client_id",
  });
  if (error) throw new Error(error.message);
}

async function upsertWeight(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  payload: Record<string, unknown>,
) {
  const clientId = String(payload.clientId ?? payload.id);
  const row = {
    id: clientId,
    client_id: clientId,
    profile_id: OWNER_PROFILE_ID,
    weighed_on: String(payload.weighedOn),
    weight_kg: Number(payload.weightKg),
    source: "manual",
    updated_at: new Date().toISOString(),
    created_at: asIso(payload.createdAt),
    deleted_at: null,
  };
  const { error } = await supabase.from("body_weight_entries").upsert(row, {
    onConflict: "client_id",
  });
  if (error) throw new Error(error.message);
}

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
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json()) as { mutations?: Mutation[] };
    const mutations = body.mutations ?? [];
    const supabase = getSupabaseAdmin();
    const results: { id: string; ok: boolean; error?: string }[] = [];

    // Process in dependency-friendly order
    const order = [
      "workout_session",
      "readiness_checkin",
      "workout_session_exercise",
      "workout_set",
      "body_weight_entry",
    ];
    const sorted = [...mutations].sort(
      (a, b) => order.indexOf(a.entity) - order.indexOf(b.entity),
    );

    for (const m of sorted) {
      try {
        if (m.op === "delete") {
          if (m.entity === "workout_set") {
            const clientId = String(m.payload.clientId ?? m.clientId);
            const { error } = await supabase
              .from("workout_sets")
              .update({
                deleted_at: asIso(m.payload.deletedAt),
                updated_at: new Date().toISOString(),
              })
              .eq("client_id", clientId);
            if (error) throw new Error(error.message);
          }
          results.push({ id: m.id, ok: true });
          continue;
        }
        switch (m.entity) {
          case "workout_session":
            await upsertSession(supabase, m.payload);
            break;
          case "workout_session_exercise":
            await upsertSessionExercise(supabase, m.payload);
            break;
          case "workout_set":
            await upsertSet(supabase, m.payload);
            break;
          case "readiness_checkin":
            await upsertReadiness(supabase, m.payload);
            break;
          case "body_weight_entry":
            await upsertWeight(supabase, m.payload);
            break;
          default:
            // Ignore unknown entities for forward compatibility
            break;
        }
        results.push({ id: m.id, ok: true });
      } catch (err) {
        results.push({
          id: m.id,
          ok: false,
          error: err instanceof Error ? err.message : "upsert failed",
        });
      }
    }

    await supabase.from("sync_events").insert({
      profile_id: OWNER_PROFILE_ID,
      device_id: session.deviceId,
      direction: "push",
      payload_summary: { count: mutations.length, results },
      status: results.every((r) => r.ok) ? "ok" : "partial",
    });

    return NextResponse.json({ results });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sync failed" },
      { status: 500 },
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Supabase is not configured" },
        { status: 503 },
      );
    }

    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const since =
      req.nextUrl.searchParams.get("since") ?? "1970-01-01T00:00:00.000Z";
    const supabase = getSupabaseAdmin();

    const [sessions, weights] = await Promise.all([
      supabase
        .from("workout_sessions")
        .select("*")
        .eq("profile_id", OWNER_PROFILE_ID)
        .gt("updated_at", since)
        .order("updated_at", { ascending: true }),
      supabase
        .from("body_weight_entries")
        .select("*")
        .eq("profile_id", OWNER_PROFILE_ID)
        .gt("updated_at", since)
        .order("updated_at", { ascending: true }),
    ]);

    if (sessions.error) throw new Error(sessions.error.message);
    if (weights.error) throw new Error(weights.error.message);

    return NextResponse.json({
      since,
      pulledAt: new Date().toISOString(),
      sessions: sessions.data ?? [],
      weights: weights.data ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Pull failed" },
      { status: 500 },
    );
  }
}
