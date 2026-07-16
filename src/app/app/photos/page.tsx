"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useLiveQuery } from "dexie-react-hooks";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { db } from "@/lib/db";
import {
  deletePhotoSet,
  listPhotoSetsWithThumbs,
  savePhotoSet,
} from "@/lib/photos/local";
import { useToast } from "@/components/ui/Toast";

type Pose = "front" | "side" | "back";

function useObjectUrl(blob?: Blob | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

function PoseThumb({
  blob,
  label,
}: {
  blob?: Blob;
  label: string;
}) {
  const url = useObjectUrl(blob ?? null);
  return (
    <div className="overflow-hidden rounded-control border border-gym-border bg-gym-surface2">
      <div className="relative aspect-[3/4] w-full">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={label} className="size-full object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center text-xs text-gym-dim">
            No {label}
          </div>
        )}
      </div>
      <p className="px-2 py-1.5 text-center text-xs text-gym-muted capitalize">{label}</p>
    </div>
  );
}

function ComparisonSlider({
  left,
  right,
  pose,
}: {
  left?: Blob;
  right?: Blob;
  pose: Pose;
}) {
  const leftUrl = useObjectUrl(left ?? null);
  const rightUrl = useObjectUrl(right ?? null);
  const [pct, setPct] = useState(50);

  if (!leftUrl || !rightUrl) {
    return (
      <p className="text-sm text-gym-muted">
        Both dates need a {pose} photo to compare.
      </p>
    );
  }

  return (
    <div className="relative mx-auto aspect-[3/4] w-full max-w-md overflow-hidden rounded-control border border-gym-border">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={rightUrl} alt="Later" className="absolute inset-0 size-full object-cover" />
      <div
        className="absolute inset-0 overflow-hidden"
        style={{ clipPath: `inset(0 ${100 - pct}% 0 0)` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={leftUrl} alt="Earlier" className="absolute inset-0 size-full object-cover" />
      </div>
      <div
        className="pointer-events-none absolute inset-y-0 w-0.5 bg-gym-blue"
        style={{ left: `${pct}%` }}
      />
      <input
        type="range"
        min={5}
        max={95}
        value={pct}
        onChange={(e) => setPct(Number(e.target.value))}
        className="absolute bottom-3 left-1/2 z-10 w-[80%] -translate-x-1/2"
        aria-label="Comparison slider"
      />
    </div>
  );
}

export default function PhotosPage() {
  const { toast } = useToast();
  const [takenOn, setTakenOn] = useState(() => new Date().toISOString().slice(0, 10));
  const [files, setFiles] = useState<Partial<Record<Pose, File>>>({});
  const [busy, setBusy] = useState(false);
  const [compareA, setCompareA] = useState("");
  const [compareB, setCompareB] = useState("");
  const [comparePose, setComparePose] = useState<Pose>("front");

  const tick = useLiveQuery(() => db.photoSets.count());
  const [rows, setRows] = useState<
    Awaited<ReturnType<typeof listPhotoSetsWithThumbs>>
  >([]);

  useEffect(() => {
    void listPhotoSetsWithThumbs().then(setRows);
  }, [tick]);

  const compareLeft = useMemo(
    () => rows.find((r) => r.set.id === compareA),
    [rows, compareA],
  );
  const compareRight = useMemo(
    () => rows.find((r) => r.set.id === compareB),
    [rows, compareB],
  );

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const photos = (["front", "side", "back"] as Pose[])
      .filter((p) => files[p])
      .map((pose) => ({ pose, file: files[pose]! }));
    if (!photos.length) {
      toast("Choose at least one pose photo", "error");
      return;
    }
    setBusy(true);
    try {
      await savePhotoSet({ takenOn, photos });
      setFiles({});
      toast("Photo set saved", "success");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-gym-muted">Photos</p>
        <h1 className="text-2xl font-semibold">Progress photos</h1>
        <p className="mt-1 text-sm text-gym-muted">
          Front, side, back · stored privately on this device · cloud backup when unlocked
        </p>
      </div>

      <Card>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="flex justify-center sm:w-40">
              <Image
                src="/brand/photo-alignment-overlay.svg"
                alt="Pose alignment guide"
                width={140}
                height={190}
                className="opacity-80"
              />
            </div>
            <div className="flex-1 space-y-3">
              <div>
                <label className="mb-1.5 block text-sm text-gym-muted">Date</label>
                <Input
                  type="date"
                  value={takenOn}
                  onChange={(e) => setTakenOn(e.target.value)}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {(["front", "side", "back"] as Pose[]).map((pose) => (
                  <label key={pose} className="block text-sm">
                    <span className="mb-1.5 block capitalize text-gym-muted">{pose}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="block w-full text-xs text-gym-muted file:mr-2 file:rounded-control file:border-0 file:bg-gym-blue/20 file:px-2 file:py-1.5 file:text-gym-blue"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        setFiles((prev) => ({ ...prev, [pose]: file }));
                      }}
                    />
                  </label>
                ))}
              </div>
              <Button type="submit" disabled={busy}>
                {busy ? "Saving…" : "Save photo set"}
              </Button>
            </div>
          </div>
        </form>
      </Card>

      {rows.length >= 2 && (
        <Card>
          <h2 className="font-medium">Compare</h2>
          <p className="mt-1 text-sm text-gym-muted">
            Pick two dates and drag the slider
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <label className="text-sm">
              <span className="mb-1 block text-gym-muted">Earlier</span>
              <select
                className="focus-ring w-full rounded-control border border-gym-border bg-gym-surface2 px-3 py-2"
                value={compareA}
                onChange={(e) => setCompareA(e.target.value)}
              >
                <option value="">Select…</option>
                {rows.map((r) => (
                  <option key={r.set.id} value={r.set.id}>
                    {r.set.takenOn}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-gym-muted">Later</span>
              <select
                className="focus-ring w-full rounded-control border border-gym-border bg-gym-surface2 px-3 py-2"
                value={compareB}
                onChange={(e) => setCompareB(e.target.value)}
              >
                <option value="">Select…</option>
                {rows.map((r) => (
                  <option key={r.set.id} value={r.set.id}>
                    {r.set.takenOn}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-gym-muted">Pose</span>
              <select
                className="focus-ring w-full rounded-control border border-gym-border bg-gym-surface2 px-3 py-2 capitalize"
                value={comparePose}
                onChange={(e) => setComparePose(e.target.value as Pose)}
              >
                <option value="front">Front</option>
                <option value="side">Side</option>
                <option value="back">Back</option>
              </select>
            </label>
          </div>
          <div className="mt-4">
            <ComparisonSlider
              pose={comparePose}
              left={compareLeft?.photos.find((p) => p.pose === comparePose)?.blob}
              right={compareRight?.photos.find((p) => p.pose === comparePose)?.blob}
            />
          </div>
        </Card>
      )}

      <div className="space-y-3">
        <h2 className="text-lg font-medium">Timeline</h2>
        {rows.length === 0 ? (
          <Card>
            <p className="text-sm text-gym-muted">
              Add your first photo set — every four weeks is enough.
            </p>
          </Card>
        ) : (
          rows.map(({ set, photos }) => (
            <Card key={set.id}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-medium">{set.takenOn}</h3>
                  <p className="text-xs text-gym-dim">
                    {set.syncStatus === "synced" ? "Backed up" : "On this device"}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    if (!window.confirm("Delete this photo set?")) return;
                    await deletePhotoSet(set.id);
                    toast("Deleted", "info");
                  }}
                >
                  Delete
                </Button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(["front", "side", "back"] as Pose[]).map((pose) => (
                  <PoseThumb
                    key={pose}
                    label={pose}
                    blob={photos.find((p) => p.pose === pose)?.blob}
                  />
                ))}
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
