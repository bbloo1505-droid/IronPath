"use client";

import { FormEvent, useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { buildProgressReviewPack } from "@/lib/export/build-pack";
import { useToast } from "@/components/ui/Toast";

function defaultRange() {
  const end = new Date();
  const start = new Date();
  start.setMonth(start.getMonth() - 3);
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
  };
}

export default function ExportPage() {
  const { toast } = useToast();
  const defaults = useMemo(() => defaultRange(), []);
  const [rangeStart, setRangeStart] = useState(defaults.start);
  const [rangeEnd, setRangeEnd] = useState(defaults.end);
  const [includeJson, setIncludeJson] = useState(true);
  const [includePhotos, setIncludePhotos] = useState(true);
  const [includeSummaryHtml, setIncludeSummaryHtml] = useState(true);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (rangeStart > rangeEnd) {
      toast("Start date must be before end date", "error");
      return;
    }
    setBusy(true);
    try {
      const blob = await buildProgressReviewPack({
        rangeStart,
        rangeEnd,
        includeJson,
        includePhotos,
        includeSummaryHtml,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ironpath-review-${rangeStart}-to-${rangeEnd}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      toast("Progress Review Pack downloaded", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Export failed", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <div>
        <p className="text-sm text-gym-muted">Export</p>
        <h1 className="text-2xl font-semibold">Progress Review Pack</h1>
        <p className="mt-1 text-sm text-gym-muted">
          Excel-ready CSVs, printable HTML summary, optional JSON + photos
        </p>
      </div>

      <Card>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm text-gym-muted">From</label>
              <Input
                type="date"
                value={rangeStart}
                onChange={(e) => setRangeStart(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm text-gym-muted">To</label>
              <Input
                type="date"
                value={rangeEnd}
                onChange={(e) => setRangeEnd(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={includeSummaryHtml}
                onChange={(e) => setIncludeSummaryHtml(e.target.checked)}
              />
              Include printable summary.html (Print → Save as PDF)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={includeJson}
                onChange={(e) => setIncludeJson(e.target.checked)}
              />
              Include raw JSON backup
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={includePhotos}
                onChange={(e) => setIncludePhotos(e.target.checked)}
              />
              Include progress photos
            </label>
          </div>

          <p className="text-xs text-gym-dim">
            Always includes: workouts, sets, weights, readiness, recommendations,
            personal records, exercises, program.
          </p>

          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? "Building pack…" : "Download pack"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
