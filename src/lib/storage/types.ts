export interface StoredTabMeta {
  id: string;
  title: string;
  artist: string;
  fileName: string;
  format: string;
  bpm: number;
  measureCount: number;
  trackCount: number;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
}

export type StorageMode = "vercel-blob" | "local";
