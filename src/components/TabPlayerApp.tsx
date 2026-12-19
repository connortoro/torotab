"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  FolderOpen,
  Loader2,
  RotateCcw,
  Repeat,
  Search,
  Upload,
} from "lucide-react";
import { DEFAULT_BACKING, TabPlaybackEngine } from "@/lib/audio/playbackEngine";
import {
  DEFAULT_SETTINGS,
  PersistedTabSource,
  SETTINGS_STORAGE_KEY,
  clearLocalTabData,
  loadLocalTabData,
  loadSession,
  loadTone,
  saveTone,
  loadSettings,
  saveLocalTabData,
  saveSession,
  saveSettings,
} from "@/lib/storage/localPrefs";
import { StoredTabMeta } from "@/lib/storage/types";
import {
  parseTabBytes,
  pickDefaultTrackIndex,
} from "@/lib/tab/parser";
import { GuitarTone, instrumentFor, isGuitar } from "@/lib/tab/instruments";
import { TabSong } from "@/lib/tab/types";
import {
  THEME_ORDER,
  THEMES,
  ThemeId,
  applyThemeCssVars,
} from "@/lib/theme";
import { FretboardView } from "./FretboardView";
import { TabSearchModal } from "./TabSearchModal";
import { PerformancePanel } from "./PerformancePanel";
import { TabSheet } from "./TabSheet";

const TONE_LABELS: Record<GuitarTone, string> = {
  acoustic: "Acoustic",
  electric: "Electric · clean",
  drive: "Electric · drive",
};

const ACCEPTED_EXTENSIONS =
  ".gp,.gp3,.gp4,.gp5,.gpx,.xml,.musicxml,.mxl,.atex,.txt,.tab";

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

const BrandGlyph: React.FC<{ accent: string; accent2: string }> = ({
  accent,
  accent2,
}) => (
  <svg
    width="20"
    height="16"
    viewBox="0 0 24 20"
    aria-label="torotab"
    className="block text-fg-2"
  >
    <g fill="currentColor" opacity="0.55">
      {[2, 5, 8, 11, 14, 17].map((y) => (
        <rect key={y} x="0" y={y} width="24" height="1" />
      ))}
    </g>
    <rect x="6" y="12" width="4.5" height="4.5" rx="1.25" fill={accent2} />
    <rect x="14" y="6" width="5" height="5" rx="1.5" fill={accent} />
  </svg>
);

const PlayGlyph: React.FC = () => (
  <svg width="11" height="13" viewBox="0 0 13 15" aria-hidden="true">
    <path d="M0 0L13 7.5L0 15Z" fill="currentColor" />
  </svg>
);

const PauseGlyph: React.FC = () => (
  <svg width="10" height="12" viewBox="0 0 12 14" aria-hidden="true">
    <rect x="0" y="0" width="4" height="14" rx="1" fill="currentColor" />
    <rect x="8" y="0" width="4" height="14" rx="1" fill="currentColor" />
  </svg>
);

const Divider: React.FC<{ className?: string }> = ({ className = "" }) => (
  <span
    aria-hidden="true"
    className={`mx-1.5 h-5 w-px shrink-0 bg-line ${className}`}
  />
);

interface IconBtnProps {
  onClick: () => void;
  disabled?: boolean;
  label: string;
  small?: boolean;
  children: React.ReactNode;
}

const IconBtn: React.FC<IconBtnProps> = ({
  onClick,
  disabled,
  label,
  small,
  children,
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-label={label}
    title={label}
    className={`grid shrink-0 place-items-center rounded-md text-fg-1 transition-colors duration-150 hover:bg-fg-0/[0.06] hover:text-fg-0 disabled:text-fg-3 disabled:hover:bg-transparent cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/60 ${
      small ? "h-7 w-7 text-[15px] leading-none" : "h-8 w-8"
    }`}
  >
    {children}
  </button>
);

interface ToggleProps {
  label: string;
  on: boolean;
  onClick: () => void;
  title?: string;
  tone?: "primary" | "secondary";
}

const Toggle: React.FC<ToggleProps> = ({
  label,
  on,
  onClick,
  title,
  tone = "primary",
}) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    title={title}
    className={`flex h-8 shrink-0 items-center gap-2 rounded-md px-2.5 text-[13px] font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/60 ${
      on
        ? "bg-fg-0/[0.08] text-fg-0"
        : "text-fg-2 hover:bg-fg-0/[0.05] hover:text-fg-0"
    }`}
  >
    <span
      className={`h-1.5 w-1.5 rounded-full transition-colors duration-150 ${
        on
          ? tone === "secondary"
            ? "bg-accent-2"
            : "bg-amber"
          : "bg-fg-3"
      }`}
    />
    {label}
  </button>
);

const ThemeDropup: React.FC<{
  themeId: ThemeId;
  onSelect: (id: ThemeId) => void;
}> = ({ themeId, onSelect }) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const active = THEMES[themeId];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Select color theme"
        onClick={() => setOpen((v) => !v)}
        className={`flex h-8 items-center gap-2 rounded-md px-2 text-[13px] text-fg-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/60 ${
          open ? "bg-fg-0/[0.08]" : "hover:bg-fg-0/[0.06]"
        }`}
      >
        <span aria-hidden="true" className="flex items-center -space-x-1">
          <span
            className="h-2.5 w-2.5 rounded-full ring-1 ring-ink-1"
            style={{ backgroundColor: active.swatch }}
          />
          <span
            className="h-2.5 w-2.5 rounded-full ring-1 ring-ink-1"
            style={{ backgroundColor: active.swatch2 }}
          />
        </span>
        <span className="leading-none">{active.label}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-fg-2 transition-transform duration-150 ${
            open ? "rotate-180 text-fg-0" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Color themes"
          className="absolute right-0 bottom-full z-50 mb-2.5 w-56 origin-bottom-right rounded-lg border border-line-2/85 bg-ink-1/96 p-1.5 shadow-[0_18px_48px_rgba(0,0,0,0.65)] backdrop-blur-xl"
        >
          <div className="px-2 pt-1 pb-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-fg-3">
            Theme
          </div>
          <div className="flex flex-col gap-0.5">
            {THEME_ORDER.map((id) => {
              const t = THEMES[id];
              const isSelected = id === themeId;
              return (
                <button
                  key={id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onSelect(id);
                    setOpen(false);
                  }}
                  className={`group flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors duration-100 cursor-pointer ${
                    isSelected
                      ? "bg-fg-0/[0.08] text-fg-0"
                      : "text-fg-1 hover:bg-fg-0/[0.05] hover:text-fg-0"
                  }`}
                >
                  {/* 4-chip mini palette preview: canvas bg, elevated surface, primary & secondary accents */}
                  <span
                    aria-hidden="true"
                    className="flex h-5 w-11 shrink-0 overflow-hidden rounded-[4px] ring-1 ring-white/10"
                  >
                    <span
                      className="flex-1"
                      style={{ backgroundColor: t.css.ink0 }}
                    />
                    <span
                      className="flex-1"
                      style={{ backgroundColor: t.css.ink2 }}
                    />
                    <span
                      className="flex-1"
                      style={{ backgroundColor: t.swatch }}
                    />
                    <span
                      className="flex-1"
                      style={{ backgroundColor: t.swatch2 }}
                    />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
                    {t.label}
                  </span>
                  <Check
                    className={`h-3.5 w-3.5 shrink-0 transition-opacity ${
                      isSelected
                        ? "opacity-100 text-amber"
                        : "opacity-0"
                    }`}
                    strokeWidth={2.25}
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export const TabPlayerApp: React.FC = () => {
  const engineRef = useRef<TabPlaybackEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new TabPlaybackEngine();
  }
  const engine = engineRef.current;

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [themeId, setThemeId] = useState<ThemeId>(DEFAULT_SETTINGS.themeId);
  const theme = THEMES[themeId];

  const [song, setSong] = useState<TabSong | null>(null);
  const [tones, setTones] = useState<(GuitarTone | undefined)[]>([]);
  const [backing, setBacking] = useState(DEFAULT_BACKING);
  const [trackIndex, setTrackIndex] = useState(0);
  const [videoStatus, setVideoStatus] = useState<"loading" | "ready" | "off">("off");
  const videoReady = videoStatus === "ready";
  const [loop, setLoop] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loadingSounds, setLoadingSounds] = useState(false);
  const [currentBeat, setCurrentBeat] = useState(0);
  const [currentMeasureIndex, setCurrentMeasureIndex] = useState(0);

  const [tempoScale, setTempoScale] = useState(1.0);
  const [showFretboard, setShowFretboard] = useState(
    DEFAULT_SETTINGS.showFretboard
  );
  const [leftHanded, setLeftHanded] = useState(DEFAULT_SETTINGS.leftHanded);
  const [metronome, setMetronome] = useState(DEFAULT_SETTINGS.metronome);

  const [isLoading, setIsLoading] = useState(true);
  const playbackPending = isLoading || videoStatus === "loading";
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isMac, setIsMac] = useState(true);

  const [loadedFile, setLoadedFile] = useState<File | null>(null);
  const [savedTab, setSavedTab] = useState<Pick<StoredTabMeta, "id" | "videoCount"> | null>(null);
  const savedTabId = savedTab?.id ?? null;
  const [isUploading, setIsUploading] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [libraryRefreshKey, setLibraryRefreshKey] = useState(0);

  const settingsHydratedRef = useRef(false);
  const activeSourceRef = useRef<PersistedTabSource | null>(null);
  const trackIndexRef = useRef(0);
  const tempoScaleRef = useRef(1.0);
  const lastBeatSaveAtRef = useRef(0);

  const persistSession = useCallback(
    (overrides?: {
      source?: PersistedTabSource;
      trackIndex?: number;
      tempoScale?: number;
      currentBeat?: number;
    }) => {
      const source = overrides?.source ?? activeSourceRef.current;
      if (!source) return;
      saveSession({
        source,
        trackIndex: overrides?.trackIndex ?? trackIndexRef.current,
        tempoScale: overrides?.tempoScale ?? tempoScaleRef.current,
        currentBeat: overrides?.currentBeat ?? engine.getCurrentBeat(),
      });
    },
    [engine]
  );

  // Sync settings to localStorage whenever they change (after initial hydration)
  useEffect(() => {
    if (!settingsHydratedRef.current) return;
    saveSettings({
      themeId,
      showFretboard,
      leftHanded,
      metronome,
    });
  }, [themeId, showFretboard, leftHanded, metronome]);

  // Keep settings synced across browser tabs
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== SETTINGS_STORAGE_KEY) return;
      const next = loadSettings();
      setThemeId(next.themeId);
      setShowFretboard(next.showFretboard);
      setLeftHanded(next.leftHanded);
      setMetronome(next.metronome);
      engine.setMetronome(next.metronome);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [engine]);

  // Flush playhead position before reload / tab close
  useEffect(() => {
    const flush = () => {
      persistSession({ currentBeat: engine.getCurrentBeat() });
    };
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", flush);
    };
  }, [engine, persistSession]);

  const toggleLeftHanded = useCallback(() => {
    setLeftHanded((prev) => !prev);
  }, []);

  useEffect(() => {
    applyThemeCssVars(theme);
  }, [theme]);

  const activeTrack = useMemo(() => {
    if (!song) return null;
    return song.tracks[trackIndex] ?? song.tracks[0] ?? null;
  }, [song, trackIndex]);

  const defaultSound = activeTrack && instrumentFor(activeTrack);

  const applyLoadedSong = useCallback(
    (
      loaded: TabSong,
      options?: {
        trackIndex?: number;
        tempoScale?: number;
        currentBeat?: number;
        scrollToTop?: boolean;
      }
    ) => {
      const requestedTrack = options?.trackIndex;
      const validTrack =
        typeof requestedTrack === "number" &&
        Number.isInteger(requestedTrack) &&
        requestedTrack >= 0 &&
        requestedTrack < loaded.tracks.length &&
        !loaded.tracks[requestedTrack]?.isPercussion
          ? requestedTrack
          : pickDefaultTrackIndex(loaded);

      const nextTempo =
        typeof options?.tempoScale === "number" &&
        Number.isFinite(options.tempoScale)
          ? Math.round(Math.max(0.25, Math.min(1.5, options.tempoScale)) * 100) /
            100
          : 1.0;

      const nextBeat =
        typeof options?.currentBeat === "number" &&
        Number.isFinite(options.currentBeat)
          ? Math.max(0, Math.min(loaded.totalBeats, options.currentBeat))
          : 0;

      engine.loadSong(loaded, validTrack);
      engine.setLoop(false);
      setLoop(false);
      setVideoStatus("off");
      setTones(loaded.tracks.map((track, i) => {
        const tone = loadTone(loaded, track);
        if (tone) engine.setGuitarTone(i, tone);
        return tone;
      }));
      engine.setTempoScale(nextTempo);
      if (nextBeat > 0) {
        engine.seek(nextBeat);
      }

      trackIndexRef.current = validTrack;
      tempoScaleRef.current = nextTempo;

      setSong(loaded);
      setTrackIndex(validTrack);
      setTempoScale(nextTempo);
      setIsPlaying(false);
      setLoadingSounds(false);
      setCurrentBeat(nextBeat);
      setCurrentMeasureIndex(engine.getMeasureAtBeat(nextBeat));
      setError(null);

      if (options?.scrollToTop !== false) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }

      return {
        trackIndex: validTrack,
        tempoScale: nextTempo,
        currentBeat: nextBeat,
      };
    },
    [engine]
  );

  const loadLibraryTab = useCallback(
    async (tab: StoredTabMeta) => {
      setSearchOpen(false);
      setIsLoading(true);
      setError(null);
      setUploadNotice(null);
      try {
        const res = await fetch(`/api/tabs/${encodeURIComponent(tab.id)}`);
        if (!res.ok) throw new Error("Failed to load tab from library.");
        const buf = await res.arrayBuffer();
        const parsed = await parseTabBytes(new Uint8Array(buf), tab.fileName);
        const applied = applyLoadedSong(parsed);
        setLoadedFile(null);
        setSavedTab(tab);
        const source: PersistedTabSource = {
          kind: "library",
          tabId: tab.id,
          fileName: tab.fileName,
        };
        activeSourceRef.current = source;
        clearLocalTabData();
        persistSession({ source, ...applied });
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to load tab from library."
        );
      } finally {
        setIsLoading(false);
      }
    },
    [applyLoadedSong, persistSession]
  );

  const loadSampleTab = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setUploadNotice(null);
    try {
      // Prefer loading from the persisted library first (defaults to Canon Rock if present)
      const listRes = await fetch("/api/tabs", { cache: "no-store" });
      if (listRes.ok) {
        const data = await listRes.json();
        const tabs: StoredTabMeta[] = Array.isArray(data.tabs) ? data.tabs : [];
        const initial =
          tabs.find((t) => t.fileName.toLowerCase() === "canon.gp") ?? tabs[0];
        if (initial) {
          const tabRes = await fetch(
            `/api/tabs/${encodeURIComponent(initial.id)}`
          );
          if (tabRes.ok) {
            const buf = await tabRes.arrayBuffer();
            const parsed = await parseTabBytes(
              new Uint8Array(buf),
              initial.fileName
            );
            const applied = applyLoadedSong(parsed);
            setLoadedFile(null);
            setSavedTab(initial);
            const source: PersistedTabSource = {
              kind: "library",
              tabId: initial.id,
              fileName: initial.fileName,
            };
            activeSourceRef.current = source;
            clearLocalTabData();
            persistSession({ source, ...applied });
            return;
          }
        }
      }

      const res = await fetch("/samples/canon.gp");
      if (!res.ok) throw new Error("Sample tab file not found.");
      const buf = await res.arrayBuffer();
      const parsed = await parseTabBytes(new Uint8Array(buf), "canon.gp");
      const applied = applyLoadedSong(parsed);
      setLoadedFile(null);
      setSavedTab(null);
      const source: PersistedTabSource = { kind: "sample" };
      activeSourceRef.current = source;
      clearLocalTabData();
      persistSession({ source, ...applied });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load sample tab."
      );
    } finally {
      setIsLoading(false);
    }
  }, [applyLoadedSong, persistSession]);

  // Initial mount: hydrate settings and restore previously open tab (or fallback to sample)
  useEffect(() => {
    let cancelled = false;

    setIsMac(
      /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent)
    );

    const savedSettings = loadSettings();
    setThemeId(savedSettings.themeId);
    setShowFretboard(savedSettings.showFretboard);
    setLeftHanded(savedSettings.leftHanded);
    setMetronome(savedSettings.metronome);
    engine.setMetronome(savedSettings.metronome);
    settingsHydratedRef.current = true;

    const restoreInitialTab = async () => {
      const session = loadSession();
      if (session) {
        setIsLoading(true);
        setError(null);
        setUploadNotice(null);
        try {
          if (session.source.kind === "library") {
            const res = await fetch(
              `/api/tabs/${encodeURIComponent(session.source.tabId)}`,
              { cache: "no-store" }
            );
            if (res.ok) {
              const buf = await res.arrayBuffer();
              if (cancelled) return;
              const headerName = res.headers.get("X-Tab-Filename");
              const fileName =
                session.source.fileName ||
                (headerName ? decodeURIComponent(headerName) : "tab.gp");
              const parsed = await parseTabBytes(new Uint8Array(buf), fileName);
              if (cancelled) return;
              const applied = applyLoadedSong(parsed, {
                trackIndex: session.trackIndex,
                tempoScale: session.tempoScale,
                currentBeat: session.currentBeat,
                scrollToTop: false,
              });
              setLoadedFile(null);
              setSavedTab({
                id: session.source.tabId,
                videoCount: Number(res.headers.get("X-Tab-Video-Count")),
              });
              const source: PersistedTabSource = {
                kind: "library",
                tabId: session.source.tabId,
                fileName,
              };
              activeSourceRef.current = source;
              persistSession({ source, ...applied });
              setIsLoading(false);
              return;
            }
          } else if (session.source.kind === "local") {
            const localData = loadLocalTabData();
            if (localData && localData.fileName === session.source.fileName) {
              const parsed = await parseTabBytes(
                localData.bytes,
                localData.fileName
              );
              if (cancelled) return;
              const restoredFile = new File(
                [new Uint8Array(localData.bytes)],
                localData.fileName,
                { type: localData.mimeType }
              );
              const applied = applyLoadedSong(parsed, {
                trackIndex: session.trackIndex,
                tempoScale: session.tempoScale,
                currentBeat: session.currentBeat,
                scrollToTop: false,
              });
              setLoadedFile(restoredFile);
              setSavedTab(null);
              const source: PersistedTabSource = {
                kind: "local",
                fileName: localData.fileName,
                mimeType: localData.mimeType,
              };
              activeSourceRef.current = source;
              persistSession({ source, ...applied });
              setIsLoading(false);
              return;
            }
          } else if (session.source.kind === "sample") {
            const res = await fetch("/samples/canon.gp");
            if (res.ok) {
              const buf = await res.arrayBuffer();
              if (cancelled) return;
              const parsed = await parseTabBytes(
                new Uint8Array(buf),
                "canon.gp"
              );
              if (cancelled) return;
              const applied = applyLoadedSong(parsed, {
                trackIndex: session.trackIndex,
                tempoScale: session.tempoScale,
                currentBeat: session.currentBeat,
                scrollToTop: false,
              });
              setLoadedFile(null);
              setSavedTab(null);
              const source: PersistedTabSource = { kind: "sample" };
              activeSourceRef.current = source;
              persistSession({ source, ...applied });
              setIsLoading(false);
              return;
            }
          }
        } catch {
          // Saved tab could not be restored; fall through to default sample tab
        }
      }

      if (!cancelled) {
        await loadSampleTab();
      }
    };

    void restoreInitialTab();

    return () => {
      cancelled = true;
      engine.destroy();
    };
  }, [applyLoadedSong, engine, loadSampleTab, persistSession]);

  useEffect(() => {
    engine.setOnEnded(() => {
      setIsPlaying(false);
      persistSession({ currentBeat: engine.getCurrentBeat() });
    });
    return () => engine.setOnEnded(null);
  }, [engine, persistSession]);

  const handleFile = useCallback(
    async (file: File) => {
      setIsLoading(true);
      setError(null);
      setUploadNotice(null);
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const parsed = await parseTabBytes(bytes, file.name);
        const applied = applyLoadedSong(parsed);
        setLoadedFile(file);
        setSavedTab(null);
        const source: PersistedTabSource = {
          kind: "local",
          fileName: file.name,
          mimeType: file.type || "application/octet-stream",
        };
        activeSourceRef.current = source;
        saveLocalTabData(file.name, file.type, bytes);
        persistSession({ source, ...applied });
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not parse tab file."
        );
      } finally {
        setIsLoading(false);
      }
    },
    [applyLoadedSong, persistSession]
  );

  const handleUploadCurrent = useCallback(async () => {
    if (!loadedFile || isUploading) return;
    setIsUploading(true);
    setError(null);
    setUploadNotice(null);
    try {
      const formData = new FormData();
      formData.append("file", loadedFile);
      if (song?.title) formData.append("title", song.title);
      if (song?.artist) formData.append("artist", song.artist);

      const res = await fetch("/api/tabs", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to upload tab.");
      }
      setSavedTab(data.tab);
      setLoadedFile(null);
      setLibraryRefreshKey((k) => k + 1);
      setUploadNotice(data.alreadyExists ? "Already saved" : "Saved");
      const source: PersistedTabSource = {
        kind: "library",
        tabId: data.tab.id,
        fileName: data.tab.fileName ?? loadedFile.name,
      };
      activeSourceRef.current = source;
      clearLocalTabData();
      persistSession({ source });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload tab.");
    } finally {
      setIsUploading(false);
    }
  }, [isUploading, loadedFile, persistSession, song]);

  const openPicker = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const togglePlay = useCallback(() => {
    if (!song || playbackPending) return;
    setError(null);
    void engine.togglePlay().catch((error) => {
      console.error("Playback failed", error);
      setIsPlaying(false);
      setError(videoReady ? "Couldn’t start YouTube playback." : "Couldn’t load the instruments. Press play to retry.");
    }).finally(() => setLoadingSounds(engine.getIsLoadingSounds()));
    setLoadingSounds(engine.getIsLoadingSounds());
    const playing = engine.getIsPlaying();
    setIsPlaying(playing);
    if (!playing) {
      persistSession({ currentBeat: engine.getCurrentBeat() });
    }
  }, [engine, persistSession, playbackPending, song, videoReady]);

  const restart = useCallback(() => {
    if (!song) return;
    engine.seek(0);
    setCurrentBeat(0);
    setCurrentMeasureIndex(0);
    persistSession({ currentBeat: 0 });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [engine, persistSession, song]);

  const handleSeek = useCallback(
    (beat: number) => {
      engine.seek(beat);
      setCurrentBeat(beat);
      setCurrentMeasureIndex(engine.getMeasureAtBeat(beat));
      persistSession({ currentBeat: beat });
    },
    [engine, persistSession]
  );

  const updateTempoScale = useCallback(
    (next: number) => {
      const clamped = Math.round(Math.max(0.25, Math.min(1.5, next)) * 100) / 100;
      tempoScaleRef.current = clamped;
      setTempoScale(clamped);
      engine.setTempoScale(clamped);
      persistSession({ tempoScale: clamped });
    },
    [engine, persistSession]
  );

  const handleTrackChange = useCallback(
    (nextIdx: number) => {
      trackIndexRef.current = nextIdx;
      setTrackIndex(nextIdx);
      engine.setTrackIndex(nextIdx);
      persistSession({ trackIndex: nextIdx });
    },
    [engine, persistSession]
  );

  const toggleMetronome = useCallback(() => {
    setMetronome((prev) => {
      const next = !prev;
      engine.setMetronome(next);
      return next;
    });
  }, [engine]);

  const handlePlayheadUpdate = useCallback(
    (beat: number, measureIdx: number) => {
      setIsPlaying(engine.getIsPlaying());
      setCurrentBeat(beat);
      setCurrentMeasureIndex(measureIdx);
      const now = Date.now();
      if (now - lastBeatSaveAtRef.current >= 1000) {
        lastBeatSaveAtRef.current = now;
        persistSession({ currentBeat: beat });
      }
    },
    [engine, persistSession]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "o") {
        e.preventDefault();
        fileInputRef.current?.click();
        return;
      }

      if (searchOpen) return;

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "SELECT" ||
          target.tagName === "TEXTAREA")
      ) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (e.code === "ArrowLeft" && song) {
        e.preventDefault();
        handleSeek(Math.max(0, engine.getCurrentBeat() - 4));
      } else if (e.code === "ArrowRight" && song) {
        e.preventDefault();
        handleSeek(Math.min(song.totalBeats, engine.getCurrentBeat() + 4));
      } else if (e.code === "KeyR" && !e.metaKey && !e.ctrlKey && song) {
        e.preventDefault();
        restart();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [engine, handleSeek, restart, searchOpen, song, togglePlay]);

  // Global drag-and-drop
  useEffect(() => {
    let dragCounter = 0;

    const onDragEnter = (e: DragEvent) => {
      e.preventDefault();
      dragCounter++;
      if (e.dataTransfer?.types.includes("Files")) {
        setIsDraggingFile(true);
      }
    };

    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
    };

    const onDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragCounter--;
      if (dragCounter <= 0) {
        dragCounter = 0;
        setIsDraggingFile(false);
      }
    };

    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounter = 0;
      setIsDraggingFile(false);
      const file = e.dataTransfer?.files?.[0];
      if (file) {
        void handleFile(file);
      }
    };

    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [handleFile]);

  const clickActive = metronome && !videoReady;
  const effectiveBpm = song
    ? Math.round(
        engine.getBaseBpmAtBeat(currentBeat) * tempoScale
      )
    : 120;

  const currentSec = song ? engine.getCurrentTimeSec() : 0;
  const totalSec = song ? engine.getTotalDurationSec() : 0;
  const progressRatio =
    totalSec > 0 ? Math.max(0, Math.min(1, currentSec / totalSec)) : 0;

  return (
    <div className="paper-backdrop min-h-screen w-full text-fg-0">
      {/* Paper-tooth grain layers: base texture + subtle viewport overlay */}
      <div aria-hidden="true" className="paper-bg-tooth" />
      <div aria-hidden="true" className="paper-grain-overlay" />

      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_EXTENSIONS}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleFile(file);
          e.target.value = "";
        }}
      />

      {/* Naturally scrolling page content (header + centered title scroll away as you read) */}
      <div className="relative z-10 mx-auto w-full max-w-[1280px] px-4 pt-6 pb-56 sm:pb-40 xl:pb-32 sm:px-8 sm:pt-8 lg:px-12">
        {/* TOP NAV (scrolls away cleanly): Logo on left, Upload, Search & Load buttons on right */}
        <header className="flex items-center justify-between gap-4">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="group flex items-center gap-2.5 rounded-lg py-1 pr-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/60"
          >
            <div className="paper-card grid h-9 w-9 place-items-center rounded-lg bg-ink-1 ring-1 ring-inset ring-line transition-colors duration-150 group-hover:ring-line-2">
              <BrandGlyph
                accent={theme.css.accent}
                accent2={theme.css.accent2}
              />
            </div>
            <span className="font-mono text-[14px] font-semibold tracking-tight text-fg-0">
              torotab
            </span>
          </a>

          <div className="flex items-center gap-2">
            {/* Persist currently loaded local tab to library */}
            {loadedFile && !savedTabId && (
              <button
                type="button"
                onClick={() => void handleUploadCurrent()}
                disabled={isUploading}
                title="Save this tab to your persistent library"
                className="group flex h-9 items-center gap-2 rounded-md border border-amber/40 bg-amber/12 px-3.5 text-[13px] font-medium tracking-[-0.01em] text-fg-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_1px_2px_rgba(0,0,0,0.25)] transition-all duration-150 hover:border-amber/70 hover:bg-amber/18 active:translate-y-px disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/60"
              >
                {isUploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-amber" />
                ) : (
                  <Upload
                    className="h-3.5 w-3.5 text-amber transition-transform duration-150 group-hover:-translate-y-0.5"
                    strokeWidth={2}
                  />
                )}
                <span>{isUploading ? "Uploading…" : "Upload"}</span>
              </button>
            )}

            {uploadNotice && savedTabId && (
              <span className="flex h-9 items-center gap-1.5 rounded-md border border-line bg-ink-1/80 px-3 text-[12px] font-medium text-fg-1">
                <Check className="h-3.5 w-3.5 text-amber" strokeWidth={2.25} />
                {uploadNotice}
              </span>
            )}

            {/* Search saved tabs */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search saved tabs"
              title={`Search tabs (${isMac ? "⌘K" : "Ctrl K"})`}
              className="grid h-9 w-9 place-items-center rounded-md border border-line bg-ink-1 text-fg-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_1px_2px_rgba(0,0,0,0.35)] transition-all duration-150 hover:border-line-2 hover:bg-ink-2 hover:text-fg-0 active:translate-y-px cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/60"
            >
              <Search className="h-4 w-4" strokeWidth={2} />
            </button>

            {/* Crisp machined Load Tab button */}
            <button
              type="button"
              onClick={openPicker}
              title="Load a tab from your computer — or drop a file anywhere"
              className="group flex h-9 items-center gap-2.5 rounded-md border border-line bg-ink-1 px-3.5 text-[13px] font-medium tracking-[-0.01em] text-fg-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_1px_2px_rgba(0,0,0,0.35)] transition-all duration-150 hover:border-line-2 hover:bg-ink-2 active:translate-y-px cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/60"
            >
              <FolderOpen
                className="h-3.5 w-3.5 text-amber transition-transform duration-150 group-hover:-translate-y-0.5"
                strokeWidth={2}
              />
              <span>{isDraggingFile ? "Release to load" : "Load tab"}</span>
              <span
                aria-hidden="true"
                className="hidden h-3.5 w-px bg-line-2/80 sm:block"
              />
              <kbd className="hidden font-mono text-[11px] font-normal text-fg-2 transition-colors group-hover:text-fg-1 sm:inline">
                {isMac ? "⌘O" : "Ctrl O"}
              </kbd>
            </button>
          </div>
        </header>

        {/* BIG CENTERED SONG TITLE (scrolls away with the page) */}
        <div className="mt-10 mb-10 text-center sm:mt-14 sm:mb-12">
          <h1
            className={`text-3xl font-semibold tracking-[-0.025em] sm:text-4xl ${
              song ? "text-fg-0" : "text-fg-2"
            }`}
          >
            {song ? song.title : "No tab loaded"}
          </h1>
          {song && (
            <p className="mt-2 text-[15px] text-fg-1">{song.artist}</p>
          )}
        </div>

        {/* Error Banner */}
        {error && (
          <div
            role="alert"
            className="mb-6 flex items-center gap-3 rounded-lg border border-alert/30 bg-alert/[0.08] py-2.5 pl-4 pr-2 text-[13px]"
          >
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-alert" />
            <span className="min-w-0 flex-1 truncate text-fg-0">{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="rounded-md px-2 py-1 text-[12px] text-fg-1 hover:bg-fg-0/[0.06] hover:text-fg-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Main Content: Optional Fretboard + Full-Page Stacked Tab Sheet */}
        {isLoading ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center gap-4">
            <div className="relative h-1 w-[120px] overflow-hidden rounded-full bg-line">
              <div className="animate-slide-bar h-1 w-6 rounded-full bg-amber" />
            </div>
            <span className="text-[13px] text-fg-2">Loading tablature…</span>
          </div>
        ) : song && activeTrack ? (
          <div className="flex flex-col gap-6">
            {savedTab && (
              <PerformancePanel
                key={savedTab.id}
                id={savedTab.id}
                hasVideo={!!savedTab.videoCount}
                engine={engine}
                onStatus={setVideoStatus}
                onTempo={updateTempoScale}
                onSaved={() => {
                  setSavedTab({ ...savedTab, videoCount: 1 });
                  setLibraryRefreshKey(k => k + 1);
                }}
              />
            )}
            {activeTrack.capo > 0 && (
              <p className="text-sm text-fg-2">
                <strong className="text-fg">Capo on fret {activeTrack.capo}</strong>
                {" · "}Count frets from the capo. 0 means an open string.
              </p>
            )}
            {showFretboard && (
              <section className="paper-card h-[148px] overflow-hidden rounded-xl border border-line bg-ink-1 sm:h-[164px]">
                <FretboardView
                  song={song}
                  track={activeTrack}
                  engine={engine}
                  theme={theme}
                  leftHanded={leftHanded}
                  onToggleLeftHanded={toggleLeftHanded}
                />
              </section>
            )}

            <section>
              <TabSheet
                song={song}
                track={activeTrack}
                engine={engine}
                isPlaying={isPlaying}
                measuresPerRow={4}
                theme={theme}
                onSeek={handleSeek}
                onPlayheadUpdate={handlePlayheadUpdate}
              />
            </section>
          </div>
        ) : (
          <div className="flex min-h-[360px] flex-col items-center justify-center rounded-xl border border-dashed border-line-2 bg-ink-1/50 px-6 text-center">
            <span className="text-[12px] font-medium text-amber">
              No tab loaded
            </span>
            <h2 className="mt-1.5 text-[26px] font-semibold tracking-[-0.02em] text-fg-0">
              Drop a tab to begin
            </h2>
            <p className="mt-1.5 text-[12px] text-fg-2">
              GP · GP3–5 · GPX · MusicXML · AlphaTex · ASCII
            </p>
            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={openPicker}
                className="flex h-10 items-center gap-2 rounded-lg bg-amber px-4 text-[13px] font-medium text-ink-0 transition-colors duration-150 hover:bg-amber-hi cursor-pointer"
              >
                <FolderOpen className="h-4 w-4" strokeWidth={2} />
                Load file
              </button>
              <button
                type="button"
                onClick={() => void loadSampleTab()}
                className="h-10 rounded-lg px-4 text-[13px] font-medium text-fg-1 ring-1 ring-inset ring-line transition-colors duration-150 hover:bg-fg-0/[0.06] hover:text-fg-0 cursor-pointer"
              >
                Load sample
              </button>
            </div>
          </div>
        )}
      </div>

      {/* =====================================================================
          FIXED BOTTOM PLAYER DOCK (everything lives here, stuck to the bottom)
          ===================================================================== */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-4 sm:px-8 lg:px-12">
        <footer
          className={`paper-card pointer-events-auto mx-auto w-full max-w-[1280px] rounded-t-xl border border-b-0 bg-ink-1/92 px-3 py-3.5 shadow-[0_-8px_32px_rgba(0,0,0,0.45)] backdrop-blur-md transition-[border-color,box-shadow] duration-150 sm:px-4 sm:py-4 ${
            isDraggingFile
              ? "border-amber/60 ring-4 ring-amber/10"
              : "border-line-2/75"
          }`}
        >
          <div className="flex flex-wrap items-center gap-x-1 gap-y-2.5">
            {/* Play/Pause */}
            <button
              type="button"
              onClick={togglePlay}
              disabled={!song || playbackPending}
              aria-label={loadingSounds ? "Cancel playback while sounds load" : isPlaying ? "Pause" : "Play"}
              title={isPlaying ? "Pause (Space)" : "Play (Space)"}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-amber text-ink-0 transition-[background-color,transform] duration-150 hover:bg-amber-hi active:scale-95 disabled:bg-ink-2 disabled:text-fg-3 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber focus-visible:ring-offset-2 focus-visible:ring-offset-ink-1"
            >
              {loadingSounds || playbackPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isPlaying ? (
                <PauseGlyph />
              ) : (
                <span className="translate-x-px">
                  <PlayGlyph />
                </span>
              )}
            </button>

            <IconBtn onClick={restart} disabled={!song} label="Restart (R)">
              <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
            </IconBtn>

            <button type="button" aria-label="Loop song" aria-pressed={loop}
              title="Loop song" disabled={!song}
              className="cursor-pointer rounded-md p-2 text-fg-1 hover:bg-fg-0/10 aria-pressed:bg-amber/15 aria-pressed:text-amber"
              onClick={() => { engine.setLoop(!loop); setLoop(!loop); }}>
              <Repeat size={16} />
            </button>
            <div className="ml-1.5 hidden items-baseline gap-1.5 sm:flex">
              <span className="text-[12px] text-fg-2">Bar</span>
              <span className="font-mono text-[13px] tabular-nums text-fg-0">
                {song ? currentMeasureIndex + 1 : "—"}
              </span>
              {song && (
                <span className="font-mono text-[13px] tabular-nums text-fg-2">
                  /{song.measures.length}
                </span>
              )}
            </div>

            <Divider className="hidden min-[1400px]:block" />

            {/* Inline Progress Scrubber */}
            {song && (
              <div className="order-last flex basis-full items-center gap-3 px-1 min-[1400px]:order-none min-[1400px]:basis-auto min-[1400px]:flex-1 min-[1400px]:px-2">
                <span className="w-10 text-right font-mono text-[12px] tabular-nums text-fg-1">
                  {formatDuration(currentSec)}
                </span>
                <div
                  role="slider"
                  aria-label="Song progress"
                  aria-valuemin={0}
                  aria-valuemax={Math.round(song.totalBeats)}
                  aria-valuenow={Math.round(currentBeat)}
                  tabIndex={0}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(
                      0,
                      Math.min(1, (e.clientX - rect.left) / rect.width)
                    );
                    const targetSec =
                      ratio * engine.getTotalDurationSec() * tempoScale;
                    handleSeek(engine.songSecToBeat(targetSec));
                  }}
                  className="group relative h-4 flex-1 cursor-pointer focus-visible:outline-none"
                >
                  <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-fg-0/12 transition-[height] group-hover:h-1.5" />
                  <div
                    className="absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-amber transition-[height] group-hover:h-1.5"
                    style={{ width: `${progressRatio * 100}%` }}
                  />
                  <div
                    className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fg-0 opacity-0 shadow-[0_0_0_3px_var(--color-ink-1)] transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                    style={{ left: `${progressRatio * 100}%` }}
                  />
                </div>
                <span className="w-10 font-mono text-[12px] tabular-nums text-fg-2">
                  {formatDuration(totalSec)}
                </span>
              </div>
            )}

            <Divider className="hidden min-[1400px]:block" />

            {/* Tempo */}
            <div className="ml-auto flex items-center gap-1 min-[1400px]:ml-0">
              <IconBtn
                small
                onClick={() => updateTempoScale(tempoScale - (videoReady ? .25 : .05))}
                label="Decrease tempo"
              >
                −
              </IconBtn>
              <input
                type="range"
                aria-label="Tempo speed"
                className="studio-slider hidden w-24 md:block lg:w-28"
                min={0.25}
                max={1.5}
                step={videoReady ? .25 : .05}
                value={tempoScale}
                onChange={(e) => updateTempoScale(Number(e.target.value))}
                style={
                  {
                    "--fill": `${((tempoScale - 0.25) / 1.25) * 100}%`,
                  } as React.CSSProperties
                }
              />
              <IconBtn
                small
                onClick={() => updateTempoScale(tempoScale + (videoReady ? .25 : .05))}
                label="Increase tempo"
              >
                +
              </IconBtn>
              <button
                type="button"
                disabled={videoReady}
                aria-pressed={clickActive}
                onClick={toggleMetronome}
                title={videoReady ? "Performance tempo" :
                  clickActive
                    ? "Metronome on — click to turn off"
                    : "Metronome off — click to turn on"
                }
                className={`ml-0.5 flex h-7 items-baseline gap-1 rounded-md px-2 pt-[5px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/60 ${
                  clickActive
                    ? "bg-amber/15 text-amber ring-1 ring-inset ring-amber/35 hover:bg-amber/20"
                    : "text-fg-0 hover:bg-fg-0/[0.06]"
                }`}
              >
                <span
                  className={`w-[3ch] text-right font-mono text-[13px] tabular-nums ${
                    clickActive ? "text-amber" : "text-fg-0"
                  }`}
                >
                  {effectiveBpm}
                </span>
                <span
                  className={`text-[11px] ${
                    clickActive ? "text-amber/80" : "text-fg-2"
                  }`}
                >
                  BPM
                </span>
              </button>
              {tempoScale !== 1 && (
                <button
                  type="button"
                  onClick={() => updateTempoScale(1)}
                  title="Click to reset tempo to 100%"
                  className="flex h-7 items-center rounded-md px-1.5 font-mono text-[11px] text-accent-2 transition-colors duration-150 hover:bg-fg-0/[0.06] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/60"
                >
                  {Math.round(tempoScale * 100)}%
                </button>
              )}
            </div>

            <Divider />

            {/* Track Dropdown */}
            {song && song.tracks.length > 1 && (
              <div className="relative">
                <select
                  aria-label="Select instrument track"
                  value={trackIndex}
                  onChange={(e) => handleTrackChange(Number(e.target.value))}
                  className="h-8 max-w-[152px] appearance-none truncate rounded-md bg-transparent pl-2.5 pr-7 text-[13px] text-fg-0 hover:bg-fg-0/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/60 cursor-pointer"
                >
                  {song.tracks.map((t, i) => (
                    <option
                      key={t.index}
                      value={i}
                      disabled={t.isPercussion}
                      className="bg-ink-1 text-fg-0"
                    >
                      {t.name}
                      {t.isPercussion ? " (Drums)" : ""}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-2" />
              </div>
            )}

            {!videoReady && song && activeTrack && defaultSound && isGuitar(defaultSound) && (
              <div className="relative">
                <select
                  aria-label="Guitar tone"
                  title="Guitar tone for this part"
                  value={tones[trackIndex] ?? ""}
                  onChange={(e) => {
                    const tone = (e.target.value || undefined) as GuitarTone | undefined;
                    engine.setGuitarTone(trackIndex, tone ?? defaultSound);
                    saveTone(song, activeTrack, tone);
                    setTones(prev => prev.map((old, i) => i === trackIndex ? tone : old));
                  }}
                  className="h-8 cursor-pointer appearance-none rounded-md bg-transparent pl-2 pr-6 text-[13px] text-fg-0 hover:bg-fg-0/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/60"
                >
                  <option value="" className="bg-ink-1">Auto · {TONE_LABELS[defaultSound]}</option>
                  {Object.entries(TONE_LABELS).map(([tone, label]) => (
                    <option key={tone} value={tone} className="bg-ink-1">{label}</option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-2" />
              </div>
            )}

            {!videoReady && song && song.tracks.length > 1 && (
              <label className="flex items-center gap-2 px-2 text-xs text-fg-1" title="Volume of the other parts. Slide to zero to solo.">
                <span className="w-11">{backing === 0 ? "Solo" : "Backing"}</span>
                <input
                  type="range"
                  aria-label="Backing volume"
                  min={0} max={100} step={1}
                  value={Math.round(backing * 100)}
                  aria-valuetext={backing === 0 ? "Solo" : Math.round(backing * 100) + "%"}
                  onChange={(e) => {
                    const level = Number(e.target.value) / 100;
                    setBacking(level);
                    engine.setBacking(level);
                  }}
                  className="studio-slider w-16"
                  style={{ "--fill": backing * 100 + "%" } as React.CSSProperties}
                />
              </label>
            )}

            {/* Custom Theme Drop-Up with visual palette previews */}
            <ThemeDropup themeId={themeId} onSelect={setThemeId} />

            <Toggle
              label="Neck"
              on={showFretboard}
              onClick={() => setShowFretboard((v) => !v)}
              title={showFretboard ? "Hide Fretboard" : "Show Fretboard"}
              tone="secondary"
            />
          </div>
        </footer>
      </div>

      {/* Tab Library Search Modal */}
      <TabSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelect={(tab) => void loadLibraryTab(tab)}
        activeTabId={savedTabId}
        refreshKey={libraryRefreshKey}
      />

      {/* Drag-and-Drop Overlay */}
      {isDraggingFile && (
        <div className="pointer-events-none fixed inset-0 z-50 bg-ink-0/80 backdrop-blur-sm">
          <div className="absolute inset-6 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-amber/70 bg-amber/[0.04] text-center">
            <span className="text-[13px] font-medium text-amber">
              Release to load
            </span>
            <p className="text-[30px] font-semibold tracking-[-0.02em] text-fg-0">
              Drop your tab
            </p>
            <p className="text-[12px] text-fg-2">
              GP · GP3–5 · GPX · MusicXML · AlphaTex · ASCII
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
