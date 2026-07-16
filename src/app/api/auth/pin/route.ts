import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/server";
import {
  OWNER_PROFILE_ID,
  SESSION_COOKIE,
  createPinSalt,
  createSessionToken,
  hashPinServer,
  hashToken,
  verifyPinServer,
} from "@/lib/auth/server-pin";
import { isValidPin } from "@/lib/auth/pin";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      configured: false,
      hasPin: false,
      message: "Supabase env not configured",
    });
  }

  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from("owner_secrets")
    .select("profile_id")
    .eq("profile_id", OWNER_PROFILE_ID)
    .maybeSingle();

  return NextResponse.json({
    configured: true,
    hasPin: Boolean(data),
    profileId: OWNER_PROFILE_ID,
  });
}

export async function POST(req: NextRequest) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Supabase is not configured on the server" },
        { status: 503 },
      );
    }

    const body = (await req.json()) as {
      action?: "create" | "unlock";
      pin?: string;
      remember?: boolean;
      deviceLabel?: string;
    };

    const pin = body.pin ?? "";
    if (!isValidPin(pin)) {
      return NextResponse.json(
        { error: "PIN must be 4–6 digits" },
        { status: 400 },
      );
    }

    const supabase = getSupabaseAdmin();
    const action = body.action ?? "unlock";

    if (action === "create") {
      const { data: existing } = await supabase
        .from("owner_secrets")
        .select("profile_id")
        .eq("profile_id", OWNER_PROFILE_ID)
        .maybeSingle();

      if (existing) {
        return NextResponse.json(
          { error: "PIN already set. Unlock instead." },
          { status: 409 },
        );
      }

      const salt = createPinSalt();
      const pinHash = hashPinServer(pin, salt);
      const { error } = await supabase.from("owner_secrets").insert({
        profile_id: OWNER_PROFILE_ID,
        pin_hash: pinHash,
        pin_salt: salt,
      });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
    } else {
      const { data: secret, error } = await supabase
        .from("owner_secrets")
        .select("*")
        .eq("profile_id", OWNER_PROFILE_ID)
        .maybeSingle();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      if (!secret) {
        return NextResponse.json(
          { error: "No cloud PIN yet. Create one first." },
          { status: 404 },
        );
      }

      if (
        secret.lockout_until &&
        new Date(secret.lockout_until).getTime() > Date.now()
      ) {
        return NextResponse.json(
          { error: "Too many attempts. Try again later." },
          { status: 429 },
        );
      }

      const ok = verifyPinServer(pin, secret.pin_salt, secret.pin_hash);
      if (!ok) {
        const failed = (secret.failed_attempts ?? 0) + 1;
        const patch: Record<string, unknown> = { failed_attempts: failed };
        if (failed >= 8) {
          patch.lockout_until = new Date(Date.now() + 15 * 60 * 1000).toISOString();
        }
        await supabase
          .from("owner_secrets")
          .update(patch)
          .eq("profile_id", OWNER_PROFILE_ID);
        return NextResponse.json({ error: "Incorrect PIN" }, { status: 401 });
      }

      await supabase
        .from("owner_secrets")
        .update({ failed_attempts: 0, lockout_until: null })
        .eq("profile_id", OWNER_PROFILE_ID);
    }

    const { data: device, error: deviceError } = await supabase
      .from("devices")
      .insert({
        profile_id: OWNER_PROFILE_ID,
        device_label: body.deviceLabel ?? "Browser",
        last_seen_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    if (deviceError || !device) {
      return NextResponse.json(
        { error: deviceError?.message ?? "Could not register device" },
        { status: 500 },
      );
    }

    const token = await createSessionToken({
      profileId: OWNER_PROFILE_ID,
      deviceId: device.id,
    });

    await supabase
      .from("devices")
      .update({
        session_token_hash: hashToken(token),
        remember_token_hash: body.remember ? hashToken(token) : null,
      })
      .eq("id", device.id);

    const res = NextResponse.json({
      ok: true,
      profileId: OWNER_PROFILE_ID,
      deviceId: device.id,
    });

    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: body.remember ? 60 * 60 * 24 * 30 : 60 * 60 * 12,
    });

    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Auth failed" },
      { status: 500 },
    );
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    path: "/",
    maxAge: 0,
  });
  return res;
}
