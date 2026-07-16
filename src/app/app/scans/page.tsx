"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";

type ScanRow = {
  id: string;
  scan_taken_at: string;
  weight_kg: number;
  body_fat_percent: number;
  lean_mass_kg: number;
  source_filename: string | null;
};

export default function ScansPage() {
  const router = useRouter();
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [scans, setScans] = useState<ScanRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/scans/import");
      const data = await res.json();
      if (res.ok) setScans(data.scans ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function onFile(file: File | null) {
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/scans/import", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "DUPLICATE_SCAN" && data.scanId) {
          toast("Scan already imported", "info");
          router.push(`/app/scans/${data.scanId}`);
          return;
        }
        toast(data.error ?? "Import failed", "error");
        return;
      }
      toast("Scan imported", "success");
      router.push(`/app/scans/${data.scanId}`);
    } catch {
      toast("Import failed", "error");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-gym-muted">Scans</p>
          <h1 className="text-2xl font-semibold">Evolt 360</h1>
          <p className="mt-1 text-sm text-gym-muted">
            One-step import · auto-saves when required fields parse confidently.
          </p>
        </div>
        <div>
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            disabled={uploading}
            onChange={(e) => onFile(e.target.files?.[0] ?? null)}
          />
          <Button disabled={uploading} onClick={() => inputRef.current?.click()}>
            {uploading ? (
              <>
                <Loader2 size={16} className="animate-spin" /> Parsing…
              </>
            ) : (
              <>
                <FileUp size={16} /> Import PDF
              </>
            )}
          </Button>
        </div>
      </div>

      <Card>
        <div
          className="flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-control border border-dashed border-gym-borderStrong bg-gym-surface2/40 px-4 text-center"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void onFile(e.dataTransfer.files?.[0] ?? null);
          }}
          onClick={() => inputRef.current?.click()}
        >
          <FileUp className="mb-2 text-gym-blue" size={28} />
          <p className="font-medium">Drop Evolt PDF here or click to browse</p>
          <p className="mt-1 text-sm text-gym-muted">Template v3a_5 supported</p>
        </div>
      </Card>

      <div className="space-y-2">
        <h2 className="font-medium">History</h2>
        {loading && <p className="text-sm text-gym-muted">Loading…</p>}
        {!loading && scans.length === 0 && (
          <Card>
            <p className="text-sm text-gym-muted">
              No scans yet. Import an Evolt 360 PDF to get started.
            </p>
          </Card>
        )}
        {scans.map((s) => (
          <Link key={s.id} href={`/app/scans/${s.id}`}>
            <Card className="mb-2 flex flex-wrap items-center justify-between gap-3 py-3 transition hover:border-gym-borderStrong">
              <div>
                <p className="font-medium">
                  {new Date(s.scan_taken_at).toLocaleString()}
                </p>
                <p className="text-sm text-gym-muted">
                  {s.source_filename ?? "Evolt PDF"}
                </p>
              </div>
              <div className="text-right text-sm">
                <p>{Number(s.weight_kg).toFixed(1)} kg</p>
                <p className="text-gym-muted">
                  {Number(s.body_fat_percent).toFixed(1)}% BF
                </p>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
