"use client";

import { ReactNode, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { db } from "@/lib/db";
import { PinScreen } from "@/components/auth/PinScreen";
import { AppShell } from "@/components/layout/AppShell";

export function RequireAuth({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [unlocked, setUnlocked] = useState(false);
  const [needsCreate, setNeedsCreate] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const auth = await db.auth.get("owner");
      const remember = localStorage.getItem("ironpath_remember") === "1";

      let cloudConfigured = false;
      let cloudHasPin = false;
      try {
        const res = await fetch("/api/auth/pin");
        if (res.ok) {
          const data = (await res.json()) as {
            configured?: boolean;
            hasPin?: boolean;
          };
          cloudConfigured = Boolean(data.configured);
          cloudHasPin = Boolean(data.hasPin);
        }
      } catch {
        // offline — fall back to local
      }

      if (cancelled) return;

      if (cloudConfigured && !cloudHasPin) {
        // Must create cloud PIN first (even if a local PIN already exists)
        setNeedsCreate(true);
        setUnlocked(false);
      } else {
        setNeedsCreate(!auth && !(cloudConfigured && cloudHasPin));
        setUnlocked(Boolean(auth && remember));
      }
      setChecking(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (checking) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-gym-muted">
        Unlocking…
      </div>
    );
  }

  if (!unlocked) {
    return (
      <PinScreen
        mode={needsCreate ? "create" : "unlock"}
        onSuccess={() => {
          setUnlocked(true);
          setNeedsCreate(false);
          router.refresh();
        }}
      />
    );
  }

  return <AppShell>{children}</AppShell>;
}
