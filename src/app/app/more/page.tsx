"use client";

import Link from "next/link";
import { Camera, Download, ListFilter, LockKeyhole, Settings } from "lucide-react";
import { Card } from "@/components/ui/Card";

const links = [
  { href: "/app/photos", label: "Photos", icon: Camera },
  { href: "/app/exercises", label: "Exercises", icon: ListFilter },
  { href: "/app/export", label: "Export", icon: Download },
  { href: "/app/settings", label: "Settings", icon: Settings },
  { href: "/app/program", label: "Program", icon: LockKeyhole },
];

export default function MorePage() {
  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-gym-muted">More</p>
        <h1 className="text-2xl font-semibold">Menu</h1>
      </div>
      <div className="space-y-2">
        {links.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href}>
            <Card className="flex items-center gap-3 py-4 transition hover:border-gym-borderStrong">
              <Icon size={20} className="text-gym-blue" strokeWidth={1.75} />
              <span className="font-medium">{label}</span>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
