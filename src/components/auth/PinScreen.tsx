"use client";

import { FormEvent, useEffect, useState } from "react";
import Image from "next/image";
import { Cloud, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { db } from "@/lib/db";
import { createSalt, hashPin, isValidPin } from "@/lib/auth/pin";
import { useToast } from "@/components/ui/Toast";
import { flushMutationQueue } from "@/lib/sync/flush";

type Props = {
  mode: "create" | "unlock";
  onSuccess: () => void;
};

export function PinScreen({ mode, onSuccess }: Props) {
  const { toast } = useToast();
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cloudConfigured, setCloudConfigured] = useState(false);
  const [cloudHasPin, setCloudHasPin] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth/pin");
        if (!res.ok) return;
        const data = (await res.json()) as {
          configured?: boolean;
          hasPin?: boolean;
        };
        if (!cancelled) {
          setCloudConfigured(Boolean(data.configured));
          setCloudHasPin(Boolean(data.hasPin));
        }
      } catch {
        // offline / not configured — local PIN still works
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function saveLocalPin(created: boolean) {
    if (created) {
      const salt = createSalt();
      const pinHash = await hashPin(pin, salt);
      await db.auth.put({
        id: "owner",
        pinHash,
        pinSalt: salt,
        createdAt: new Date().toISOString(),
        rememberDevice: remember,
      });
    }
    if (remember) localStorage.setItem("ironpath_remember", "1");
    else localStorage.removeItem("ironpath_remember");
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");

    if (!isValidPin(pin)) {
      setError("PIN must be 4–6 digits.");
      return;
    }

    setBusy(true);
    try {
      // Cloud wins: no server PIN yet → always create; otherwise unlock
      const effectiveMode: "create" | "unlock" = cloudConfigured
        ? cloudHasPin
          ? "unlock"
          : "create"
        : mode;

      if (effectiveMode === "create" && pin !== confirm) {
        setError("PINs do not match.");
        return;
      }

      if (cloudConfigured) {
        const res = await fetch("/api/auth/pin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: effectiveMode,
            pin,
            remember,
            deviceLabel:
              typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 80) : "Browser",
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          setError(data.error ?? "Cloud auth failed");
          return;
        }

        // Always mirror locally so this device can reopen offline
        await saveLocalPin(true);
        if (remember) localStorage.setItem("ironpath_remember", "1");
        else localStorage.removeItem("ironpath_remember");

        toast(
          effectiveMode === "create"
            ? "Cloud PIN created and device registered"
            : "Unlocked — syncing enabled",
          "success",
        );
        void flushMutationQueue();
        onSuccess();
        return;
      }

      // Local-only fallback
      if (mode === "create") {
        await saveLocalPin(true);
        toast("Local PIN created (Supabase not configured yet)", "success");
        onSuccess();
        return;
      }

      const auth = await db.auth.get("owner");
      if (!auth) {
        setError("No PIN found. Refresh to create one.");
        return;
      }
      const attempt = await hashPin(pin, auth.pinSalt);
      if (attempt !== auth.pinHash) {
        setError("Incorrect PIN.");
        return;
      }
      if (remember) localStorage.setItem("ironpath_remember", "1");
      else localStorage.removeItem("ironpath_remember");
      onSuccess();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-dvh items-center justify-center px-4">
      <div
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          backgroundImage: "url(/decor/radial-glow-blue.png)",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      />
      <Card className="relative z-10 w-full max-w-md" glow>
        <div className="mb-6 flex flex-col items-center text-center">
          <Image
            src="/brand/ironpath-mark.svg"
            alt=""
            width={48}
            height={48}
            className="mb-3"
          />
          <Image
            src="/brand/ironpath-wordmark.svg"
            alt="IronPath"
            width={160}
            height={28}
            className="mb-4"
          />
          <div className="mb-2 flex items-center gap-2 text-gym-muted">
            <LockKeyhole size={18} strokeWidth={1.75} />
            <span className="text-sm">
              {cloudConfigured && !cloudHasPin
                ? "Create your owner PIN"
                : mode === "create"
                  ? "Create your owner PIN"
                  : "Enter your PIN"}
            </span>
          </div>
          <p className="text-sm text-gym-dim">
            {cloudConfigured ? (
              <span className="inline-flex items-center gap-1">
                <Cloud size={14} className="text-gym-blue" />
                {cloudHasPin
                  ? "Cloud sync ready · enter your PIN"
                  : "Choose a 4–6 digit PIN · stored as a hash in Supabase"}
              </span>
            ) : mode === "create" ? (
              "4–6 digits. Local unlock until Supabase keys are set."
            ) : (
              "Private single-user access."
            )}
          </p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm text-gym-muted">PIN</label>
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{4,6}"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              placeholder="••••"
              className="text-center text-2xl tracking-[0.4em]"
            />
          </div>
          {(mode === "create" || (cloudConfigured && !cloudHasPin)) && (
            <div>
              <label className="mb-1.5 block text-sm text-gym-muted">Confirm PIN</label>
              <Input
                inputMode="numeric"
                pattern="\d{4,6}"
                maxLength={6}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value.replace(/\D/g, ""))}
                placeholder="••••"
                className="text-center text-2xl tracking-[0.4em]"
              />
            </div>
          )}
          <label className="flex items-center gap-2 text-sm text-gym-muted">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="size-4 accent-gym-blue"
            />
            Remember this device
          </label>
          {error && <p className="text-sm text-gym-red">{error}</p>}
          <Button type="submit" className="w-full" disabled={busy} size="lg">
            {busy
              ? "Please wait…"
              : cloudConfigured && !cloudHasPin
                ? "Create PIN"
                : mode === "create"
                  ? "Create PIN"
                  : "Unlock"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
