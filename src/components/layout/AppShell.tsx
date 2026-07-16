"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Camera,
  ChartNoAxesCombined,
  Dumbbell,
  Ellipsis,
  LayoutDashboard,
  ListFilter,
  ScanLine,
} from "lucide-react";
import { ReactNode } from "react";
import { SyncStatusChip } from "@/components/sync/SyncStatusChip";

const desktopNav = [
  { href: "/app", label: "Dashboard", icon: LayoutDashboard },
  { href: "/app/workouts", label: "Workouts", icon: Dumbbell },
  { href: "/app/progress", label: "Progress", icon: ChartNoAxesCombined },
  { href: "/app/scans", label: "Scans", icon: ScanLine },
  { href: "/app/photos", label: "Photos", icon: Camera },
  { href: "/app/exercises", label: "Exercises", icon: ListFilter },
];

const mobileNav = [
  { href: "/app", label: "Dashboard", icon: LayoutDashboard },
  { href: "/app/workouts", label: "Workouts", icon: Dumbbell },
  { href: "/app/progress", label: "Progress", icon: ChartNoAxesCombined },
  { href: "/app/scans", label: "Scans", icon: ScanLine },
  { href: "/app/more", label: "More", icon: Ellipsis },
];

function isActive(pathname: string, href: string) {
  if (href === "/app") return pathname === "/app";
  return pathname.startsWith(href);
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-dvh pb-tab md:pb-0">
      <header className="sticky top-0 z-40 border-b border-gym-border/80 bg-gym-bg/90 backdrop-blur-md">
        <div className="mx-auto flex h-nav max-w-desktop items-center justify-between gap-4 px-4 md:px-6">
          <Link href="/app" className="flex items-center gap-2 focus-ring rounded-control">
            <Image src="/brand/ironpath-mark.svg" alt="" width={28} height={28} />
            <Image
              src="/brand/ironpath-wordmark.svg"
              alt="IronPath"
              width={110}
              height={20}
              className="hidden sm:block"
            />
          </Link>

          <nav className="hidden items-center gap-1 lg:flex">
            {desktopNav.map((item) => {
              const Icon = item.icon;
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`focus-ring flex items-center gap-2 rounded-control px-3 py-2 text-sm transition ${
                    active
                      ? "text-gym-blue"
                      : "text-gym-muted hover:text-gym-text"
                  }`}
                >
                  <Icon size={20} strokeWidth={active ? 2 : 1.75} />
                  <span className="relative">
                    {item.label}
                    {active && (
                      <span className="absolute -bottom-2 left-0 right-0 h-0.5 rounded-full bg-gym-blue" />
                    )}
                  </span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 text-gym-muted">
            <SyncStatusChip />
            <Link
              href="/app/settings"
              className="focus-ring ml-1 rounded-full border border-gym-border px-3 py-1.5 text-xs text-gym-muted hover:text-gym-text"
            >
              Settings
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-desktop px-4 py-5 md:px-6 md:py-8">{children}</main>

      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-gym-border bg-gym-elevated/95 backdrop-blur-md lg:hidden">
        <div className="mx-auto flex h-tab max-w-desktop items-stretch justify-around px-1">
          {mobileNav.map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`focus-ring flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] ${
                  active ? "text-gym-blue" : "text-gym-dim"
                }`}
              >
                <Icon size={20} strokeWidth={active ? 2 : 1.75} />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
