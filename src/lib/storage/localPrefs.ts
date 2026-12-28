import type { TabSong, TabTrack } from "../tab/types";
import type { GuitarTone } from "../tab/instruments";
import { THEMES, ThemeId } from "@/lib/theme";

export const SETTINGS_STORAGE_KEY = "torotab:settings:v1";
export const SESSION_STORAGE_KEY = "torotab:session:v1";
export const LOCAL_TAB_DATA_STORAGE_KEY = "torotab:localTabData:v1";
const LEGACY_LEFT_HANDED_KEY = "torotab:leftHanded";

// Stay comfortably under the ~5MB localStorage quota after base64 expansion (~4MB)
const MAX_LOCAL_TAB_BYTES = 3 * 1024 * 1024;

export interface PersistedSettings {
  themeId: ThemeId;
  showFretboard: boolean;
  leftHanded: boolean;
  metronome: boolean;
}

export const DEFAULT_SETTINGS: PersistedSettings = {
  themeId: "nord",
  showFretboard: true,
  leftHanded: false,
  metronome: false,
};

export type PersistedTabSource =
  | { kind: "library"; tabId: string; fileName?: string }
  | { kind: "local"; fileName: string; mimeType?: string }
  | { kind: "sample" };

export interface PersistedSession {
  source: PersistedTabSource;
  trackIndex: number;
  tempoScale: number;
  currentBeat: number;
}

export interface PersistedLocalTabData {
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
}

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(THEMES, value);
}

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadSettings(): PersistedSettings {
  const storage = getStorage();
  if (!storage) return { ...DEFAULT_SETTINGS };

  let legacyLeftHanded = false;
  try {
    legacyLeftHanded = storage.getItem(LEGACY_LEFT_HANDED_KEY) === "1";
  } catch {
    // Ignore storage read errors
  }

  try {
    const raw = storage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_SETTINGS,
        leftHanded: legacyLeftHanded,
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedSettings> | null;
    if (!parsed || typeof parsed !== "object") {
      return { ...DEFAULT_SETTINGS, leftHanded: legacyLeftHanded };
    }
    return {
      themeId: isThemeId(parsed.themeId)
        ? parsed.themeId
        : DEFAULT_SETTINGS.themeId,
      showFretboard:
        typeof parsed.showFretboard === "boolean"
          ? parsed.showFretboard
          : DEFAULT_SETTINGS.showFretboard,
      leftHanded:
        typeof parsed.leftHanded === "boolean"
          ? parsed.leftHanded
          : legacyLeftHanded,
      metronome:
        typeof parsed.metronome === "boolean"
          ? parsed.metronome
          : DEFAULT_SETTINGS.metronome,
    };
  } catch {
    return { ...DEFAULT_SETTINGS, leftHanded: legacyLeftHanded };
  }
}

export function saveSettings(settings: PersistedSettings): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    // Keep legacy key in sync in case anything reads it
    storage.setItem(LEGACY_LEFT_HANDED_KEY, settings.leftHanded ? "1" : "0");
  } catch {
    // Ignore quota / storage access errors
  }
}

export function loadSession(): PersistedSession | null {
  const storage = getStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedSession> | null;
    if (!parsed || typeof parsed !== "object" || !parsed.source) return null;

    const src = parsed.source as Partial<PersistedTabSource>;
    let source: PersistedTabSource | null = null;
    if (src.kind === "library" && typeof src.tabId === "string" && src.tabId) {
      source = {
        kind: "library",
        tabId: src.tabId,
        fileName: typeof src.fileName === "string" ? src.fileName : undefined,
      };
    } else if (
      src.kind === "local" &&
      typeof src.fileName === "string" &&
      src.fileName
    ) {
      source = {
        kind: "local",
        fileName: src.fileName,
        mimeType: typeof src.mimeType === "string" ? src.mimeType : undefined,
      };
    } else if (src.kind === "sample") {
      source = { kind: "sample" };
    }

    if (!source) return null;

    const trackIndex =
      typeof parsed.trackIndex === "number" &&
      Number.isInteger(parsed.trackIndex) &&
      parsed.trackIndex >= 0
        ? parsed.trackIndex
        : 0;

    const tempoScale =
      typeof parsed.tempoScale === "number" && Number.isFinite(parsed.tempoScale)
        ? Math.round(Math.max(0.25, Math.min(1.5, parsed.tempoScale)) * 100) /
          100
        : 1.0;

    const currentBeat =
      typeof parsed.currentBeat === "number" &&
      Number.isFinite(parsed.currentBeat) &&
      parsed.currentBeat >= 0
        ? parsed.currentBeat
        : 0;

    return { source, trackIndex, tempoScale, currentBeat };
  } catch {
    return null;
  }
}

export function saveSession(session: PersistedSession): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore quota / storage access errors
  }
}

function uint8ToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...chunk));
  }
  return btoa(parts.join(""));
}

function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function saveLocalTabData(
  fileName: string,
  mimeType: string,
  bytes: Uint8Array
): boolean {
  const storage = getStorage();
  if (!storage) return false;

  if (bytes.byteLength > MAX_LOCAL_TAB_BYTES) {
    clearLocalTabData();
    return false;
  }

  try {
    const payload = {
      fileName,
      mimeType: mimeType || "application/octet-stream",
      base64: uint8ToBase64(bytes),
    };
    storage.setItem(LOCAL_TAB_DATA_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    // Quota exceeded or storage unavailable; clear stale data so reload won't open an older file
    clearLocalTabData();
    return false;
  }
}

export function loadLocalTabData(): PersistedLocalTabData | null {
  const storage = getStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(LOCAL_TAB_DATA_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      fileName?: unknown;
      mimeType?: unknown;
      base64?: unknown;
    } | null;
    if (
      !parsed ||
      typeof parsed.fileName !== "string" ||
      typeof parsed.base64 !== "string"
    ) {
      return null;
    }
    const bytes = base64ToUint8(parsed.base64);
    return {
      fileName: parsed.fileName,
      mimeType:
        typeof parsed.mimeType === "string"
          ? parsed.mimeType
          : "application/octet-stream",
      bytes,
    };
  } catch {
    return null;
  }
}

export function clearLocalTabData(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(LOCAL_TAB_DATA_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

// Keep overrides with the score and part, even when switching library tabs.
function toneKey(song: TabSong, track: TabTrack) {
  return "torotab:tone:v1:" + JSON.stringify([
    song.fileName, song.artist, song.title, track.index, track.name,
  ]);
}

export function loadTone(song: TabSong, track: TabTrack): GuitarTone | undefined {
  try {
    const value = getStorage()?.getItem(toneKey(song, track));
    if (value === "acoustic" || value === "electric" || value === "drive") return value;
  } catch {
    // Use the score's instrument if storage is unavailable.
  }
}

export function saveTone(song: TabSong, track: TabTrack, value?: GuitarTone) {
  try {
    const key = toneKey(song, track);
    if (value) getStorage()?.setItem(key, value);
    else getStorage()?.removeItem(key);
  } catch {
    // The in-memory selection still works without storage.
  }
}
