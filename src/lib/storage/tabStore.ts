import { PerformanceVideo, validVideo } from "../videoSync";
import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { del, list, put } from "@vercel/blob";
import { parseTabBytes } from "@/lib/tab/parser";
import { StorageMode, StoredTabMeta } from "./types";

interface StoredTabRecord extends StoredTabMeta {
  videos?: PerformanceVideo[];
  storedFile?: string;
  blobUrl?: string;
}

const LOCAL_ROOT = path.join(process.cwd(), "data", "tabs");
const LOCAL_FILES_DIR = path.join(LOCAL_ROOT, "files");
const LOCAL_INDEX_PATH = path.join(LOCAL_ROOT, "index.json");

const BLOB_INDEX_PREFIX = "torotab/index";
const BLOB_FILES_PREFIX = "torotab/files";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export function getStorageMode(): StorageMode {
  return process.env.BLOB_READ_WRITE_TOKEN ? "vercel-blob" : "local";
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "tab"
  );
}

function sanitizeFileName(fileName: string): string {
  const base = path.basename(fileName || "untitled.gp").trim();
  return base.replace(/[^\w.\- ()'&+]/g, "_") || "untitled.gp";
}

function toPublicMeta(record: StoredTabRecord): StoredTabMeta {
  return {
    id: record.id,
    videoCount: record.videos?.length,
    title: record.title,
    artist: record.artist,
    fileName: record.fileName,
    format: record.format,
    bpm: record.bpm,
    measureCount: record.measureCount,
    trackCount: record.trackCount,
    sizeBytes: record.sizeBytes,
    sha256: record.sha256,
    createdAt: record.createdAt,
  };
}

async function readLocalIndex(): Promise<StoredTabRecord[]> {
  try {
    const raw = await fs.readFile(LOCAL_INDEX_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredTabRecord[]) : [];
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
      return [];
    }
    throw err;
  }
}

async function writeLocalIndex(records: StoredTabRecord[]): Promise<void> {
  await fs.mkdir(LOCAL_ROOT, { recursive: true });
  await fs.writeFile(
    LOCAL_INDEX_PATH,
    JSON.stringify(records, null, 2) + "\n",
    "utf8"
  );
}

async function readBlobIndex(): Promise<StoredTabRecord[]> {
  const { blobs } = await list({ prefix: BLOB_INDEX_PREFIX, limit: 20 });
  if (blobs.length === 0) return [];
  const latest = [...blobs].sort(
    (a, b) =>
      new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
  )[0];
  const res = await fetch(latest.url, { cache: "no-store" });
  if (!res.ok) throw new Error("Cannot read library index.");
  const parsed = await res.json();
  if (!Array.isArray(parsed)) throw new Error("Invalid library index.");
  return parsed;
}

async function writeBlobIndex(records: StoredTabRecord[]): Promise<void> {
  const { blobs: existing } = await list({
    prefix: BLOB_INDEX_PREFIX,
    limit: 20,
  });
  await put(
    `${BLOB_INDEX_PREFIX}-${Date.now()}.json`,
    JSON.stringify(records, null, 2) + "\n",
    {
      access: "public",
      addRandomSuffix: true,
      contentType: "application/json",
    }
  );
  if (existing.length > 0) {
    await del(existing.map((b) => b.url)).catch(() => {});
  }
}

async function readIndex(): Promise<StoredTabRecord[]> {
  return getStorageMode() === "vercel-blob"
    ? readBlobIndex()
    : readLocalIndex();
}

async function writeIndex(records: StoredTabRecord[]): Promise<void> {
  if (getStorageMode() === "vercel-blob") {
    await writeBlobIndex(records);
  } else {
    await writeLocalIndex(records);
  }
}

export async function listTabs(query?: string): Promise<StoredTabMeta[]> {
  const records = await readIndex();
  const q = query?.trim().toLowerCase();
  const filtered = q
    ? records.filter((r) =>
        `${r.title} ${r.artist} ${r.fileName} ${r.format}`
          .toLowerCase()
          .includes(q)
      )
    : records;

  return filtered.map(toPublicMeta);
}

export async function getTabWithBytes(
  id: string
): Promise<{ meta: StoredTabMeta; bytes: Buffer } | null> {
  const records = await readIndex();
  const record = records.find((r) => r.id === id);
  if (!record) return null;

  if (getStorageMode() === "vercel-blob") {
    if (!record.blobUrl) return null;
    const res = await fetch(record.blobUrl, { cache: "no-store" });
    if (!res.ok) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    return { meta: toPublicMeta(record), bytes };
  }

  if (!record.storedFile) return null;
  const filePath = path.join(LOCAL_FILES_DIR, path.basename(record.storedFile));
  try {
    const bytes = await fs.readFile(filePath);
    return { meta: toPublicMeta(record), bytes };
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
      return null;
    }
    throw err;
  }
}

export async function saveTab(
  bytes: Buffer,
  rawFileName: string,
  overrides?: { title?: string; artist?: string; video?: PerformanceVideo }
): Promise<{ meta: StoredTabMeta; alreadyExists: boolean }> {
  if (bytes.length === 0) {
    throw new Error("Uploaded file is empty.");
  }
  if (bytes.length > MAX_UPLOAD_BYTES) {
    throw new Error("Tab file exceeds the 10 MB upload limit.");
  }

  const fileName = sanitizeFileName(rawFileName);
  const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");

  const records = await readIndex();
  const existing = records.find((r) => r.sha256 === sha256);
  if (existing && overrides?.video === undefined) {
    return { meta: toPublicMeta(existing), alreadyExists: true };
  }

  // Validate and extract metadata using the same parser the player uses
  const parsed = await parseTabBytes(new Uint8Array(bytes), fileName);

  let video = overrides?.video;
  if (video !== undefined) {
    if (!validVideo(video, parsed.totalBeats) || video.points.length < 2 ||
        video.points.at(-1)?.beat !== parsed.totalBeats) {
      throw new Error("Invalid video link or incomplete timing map for this score.");
    }
    video = { videoId: video.videoId, points: video.points.map(({ beat, seconds }) => ({ beat, seconds })) };
    if (existing) {
      const videos = existing.videos ??= [];
      const prior = videos.find(v => v.videoId === video?.videoId);
      if (prior && JSON.stringify(prior.points) !== JSON.stringify(video.points)) {
        throw new Error("This video already has different timing. The saved sync was left unchanged.");
      }
      if (!prior) {
        videos.push(video);
        await writeIndex(records);
      }
      return { meta: toPublicMeta(existing), alreadyExists: !!prior };
    }
  }

  const baseName = fileName.replace(/\.[^/.]+$/, "");
  let title = overrides?.title?.trim() || parsed.title?.trim() || "";
  let artist = overrides?.artist?.trim() || parsed.artist?.trim() || "";

  if (!title || artist === "Unknown Artist") {
    const parts = baseName.split(" - ");
    if (parts.length >= 2) {
      if (!artist || artist === "Unknown Artist") artist = parts[0].trim();
      if (!title || title === baseName) title = parts.slice(1).join(" - ").trim();
    }
  }
  if (!title) title = baseName || "Untitled";
  if (!artist) artist = "Unknown Artist";

  const id = `${slugify(title)}-${sha256.slice(0, 8)}`;
  const ext = path.extname(fileName) || ".gp";
  const storedFile = `${id}${ext}`;

  const record: StoredTabRecord = {
    videos: video ? [video] : undefined,
    id,
    title,
    artist,
    fileName,
    format: parsed.sourceFormat,
    bpm: parsed.initialBpm,
    measureCount: parsed.measures.length,
    trackCount: parsed.tracks.length,
    sizeBytes: bytes.length,
    sha256,
    createdAt: new Date().toISOString(),
  };

  if (getStorageMode() === "vercel-blob") {
    const blob = await put(`${BLOB_FILES_PREFIX}/${storedFile}`, bytes, {
      access: "public",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/octet-stream",
    });
    record.blobUrl = blob.url;
  } else {
    await fs.mkdir(LOCAL_FILES_DIR, { recursive: true });
    await fs.writeFile(path.join(LOCAL_FILES_DIR, storedFile), bytes);
    record.storedFile = storedFile;
  }

  const nextRecords = [record, ...records];
  await writeIndex(nextRecords);

  return { meta: toPublicMeta(record), alreadyExists: false };
}

export async function deleteTab(id: string): Promise<boolean> {
  const records = await readIndex();
  const target = records.find((r) => r.id === id);
  if (!target) return false;

  if (getStorageMode() === "vercel-blob") {
    if (target.blobUrl) {
      await del(target.blobUrl).catch(() => {});
    }
  } else if (target.storedFile) {
    const filePath = path.join(LOCAL_FILES_DIR, path.basename(target.storedFile));
    await fs.unlink(filePath).catch(() => {});
  }

  const remaining = records.filter((r) => r.id !== id);
  await writeIndex(remaining);
  return true;
}

export async function getVideos(id: string) {
  const record = (await readIndex()).find(r => r.id === id);
  return record ? record.videos ?? [] : null;
}

export async function saveVideo(id: string, video: PerformanceVideo) {
  if (!validVideo(video, Infinity)) return { error: "Invalid video or synchronization points." };
  const tab = await getTabWithBytes(id);
  if (!tab) return null;
  const song = await parseTabBytes(new Uint8Array(tab.bytes), tab.meta.fileName);
  if (!validVideo(video, song.totalBeats)) return { error: "Point beyond the last bar." };

  const records = await readIndex();
  const record = records.find(r => r.id === id);
  if (!record) return null;
  const videos = record.videos ??= [];
  const index = videos.findIndex(v => v.videoId === video.videoId);
  videos[index < 0 ? videos.length : index] = {
    videoId: video.videoId,
    points: video.points.map(({ beat, seconds }) => ({ beat, seconds })),
  };
  await writeIndex(records);
  return videos;
}
