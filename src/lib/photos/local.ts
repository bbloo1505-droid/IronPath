import { db } from "@/lib/db";
import type {
  PhotoSetRecord,
  ProgressPhotoRecord,
} from "@/lib/db/types";

const MAX_EDGE = 1600;
const JPEG_QUALITY = 0.82;

export async function compressImageFile(file: File): Promise<{
  blob: Blob;
  width: number;
  height: number;
  mimeType: string;
}> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Compress failed"))),
      "image/jpeg",
      JPEG_QUALITY,
    );
  });

  return { blob, width, height, mimeType: "image/jpeg" };
}

export async function savePhotoSet(input: {
  takenOn: string;
  notes?: string;
  photos: { pose: "front" | "side" | "back"; file: File }[];
}): Promise<PhotoSetRecord> {
  if (!input.photos.length) throw new Error("Add at least one photo");

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const set: PhotoSetRecord = {
    id,
    clientId: id,
    takenOn: input.takenOn,
    notes: input.notes,
    createdAt: now,
    updatedAt: now,
    syncStatus: "pending",
  };

  const photoRows: ProgressPhotoRecord[] = [];
  for (const item of input.photos) {
    const compressed = await compressImageFile(item.file);
    photoRows.push({
      id: crypto.randomUUID(),
      photoSetId: id,
      pose: item.pose,
      mimeType: compressed.mimeType,
      blob: compressed.blob,
      width: compressed.width,
      height: compressed.height,
      createdAt: now,
    });
  }

  await db.transaction("rw", db.photoSets, db.photos, async () => {
    await db.photoSets.put(set);
    await db.photos.bulkPut(photoRows);
  });

  // Best-effort cloud backup (non-blocking for local success)
  void uploadPhotoSetToCloud(set, photoRows).catch(() => undefined);

  return set;
}

async function uploadPhotoSetToCloud(
  set: PhotoSetRecord,
  photos: ProgressPhotoRecord[],
) {
  const form = new FormData();
  form.set("takenOn", set.takenOn);
  form.set("clientId", set.clientId);
  if (set.notes) form.set("notes", set.notes);
  for (const photo of photos) {
    form.append(
      photo.pose,
      new File([photo.blob], `${photo.pose}.jpg`, { type: photo.mimeType }),
    );
  }
  const res = await fetch("/api/photos", { method: "POST", body: form });
  if (!res.ok) return;
  const data = (await res.json()) as {
    photos?: { pose: string; storagePath: string }[];
  };
  if (!data.photos?.length) return;
  for (const remote of data.photos) {
    const local = photos.find((p) => p.pose === remote.pose);
    if (!local) continue;
    await db.photos.put({ ...local, storagePath: remote.storagePath });
  }
  await db.photoSets.put({ ...set, syncStatus: "synced" });
}

export async function deletePhotoSet(id: string) {
  const photos = await db.photos.where("photoSetId").equals(id).toArray();
  await db.transaction("rw", db.photoSets, db.photos, async () => {
    await db.photos.bulkDelete(photos.map((p) => p.id));
    await db.photoSets.delete(id);
  });
}

export async function listPhotoSetsWithThumbs() {
  const sets = await db.photoSets.orderBy("takenOn").reverse().toArray();
  return Promise.all(
    sets.map(async (set) => {
      const photos = await db.photos.where("photoSetId").equals(set.id).toArray();
      return { set, photos };
    }),
  );
}
