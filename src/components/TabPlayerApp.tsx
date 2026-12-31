"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import {
  Check,
  ChevronDown,
  FolderOpen,
  Loader2,
  RotateCcw,
  Search,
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
import {
  ClientTabBundle,
  fetchTabBundle,
  fetchTabList,
  getCachedTabBundle,
  invalidateTabList,
  seedTabBundle,
  seedTabList,
  updateCachedBundleVideos,
} from "@/lib/storage/tabCache";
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
import { PerformanceVideo, validVideo, youtubeIdPattern } from "@/lib/videoSync";
import { FretboardView } from "./FretboardView";
import { TabSearchModal } from "./TabSearchModal";
import { PerformancePanel } from "./PerformancePanel";
import { TabSheet } from "./TabSheet";
import { preloadYouTubeApi } from "./YouTubePlayer";

const UploadModal = dynamic(
  () => import("./UploadModal").then((m) => m.UploadModal),
  { ssr: false }
);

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

const MetronomeGlyph: React.FC = () => (
  <svg
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M5.5 20h13L15 4H9L5.5 20Z" />
    <path d="M8 15.5h8" />
    <path d="M12 15.5 17 6.5" />
    <circle cx="15.2" cy="9.7" r="1.5" fill="currentColor" stroke="none" />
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
    className={`transport-toggle flex h-8 shrink-0 items-center gap-2 rounded-md px-2.5 text-[13px] font-medium transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/60 ${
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
}> = React.memo(function ThemeDropup({ themeId, onSelect }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const active = THEMES[themeId];

  // The controls wrap on narrow screens. Keep the menu within the viewport
  // even when its trigger ends up at the beginning of a new line.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const menu = root?.querySelector<HTMLElement>(".theme-menu");
    if (!open || !root || !menu) return;
    const position = () => {
      const bounds = root.getBoundingClientRect();
      menu.style.right = Math.min(0, bounds.right - menu.offsetWidth - 12) + "px";
      menu.style.maxHeight = Math.max(80, bounds.top - 22) + "px";
    };
    // The parent's layout effect applies the new fonts and control sizes.
    const frame = requestAnimationFrame(position);
    window.addEventListener("resize", position);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", position);
    };
  }, [open, themeId]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="relative"
      onKeyDown={(e) => {
        if (e.code === "Space" && (open || triggerRef.current?.matches(":focus-visible"))) {
          e.stopPropagation();
        }
      }}
    >
      <button
        type="button"
        ref={triggerRef}
        aria-controls={open ? "theme-menu" : undefined}
        aria-expanded={open}
        aria-label="Select theme"
        onClick={() => setOpen((v) => !v)}
        className={`theme-trigger flex h-8 items-center gap-2 rounded-md px-2 text-[13px] text-fg-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/60 ${
          open ? "bg-fg-0/[0.08]" : "hover:bg-fg-0/[0.06]"
        }`}
      >
        <span aria-hidden="true" className="flex items-center -space-x-1">
          <span
            className="h-2.5 w-2.5 rounded-full ring-1 ring-ink-1"
            style={{ backgroundColor: active.css.accent }}
          />
          <span
            className="h-2.5 w-2.5 rounded-full ring-1 ring-ink-1"
            style={{ backgroundColor: active.css.accent2 }}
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
          id="theme-menu"
          role="group"
          aria-label="Themes"
          className="theme-menu absolute right-0 bottom-full z-50 mb-2.5 w-[min(17rem,90vw)] overflow-y-auto origin-bottom-right rounded-lg border border-line-2/85 bg-ink-1 p-1.5 shadow-[0_18px_48px_rgba(0,0,0,0.65)] backdrop-blur-xl"
        >
          <div className="px-2 pt-1 pb-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-fg-2">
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
                  aria-pressed={isSelected}
                  onClick={(event) => {
                    onSelect(id);
                    setOpen(false);
                    if (event.detail === 0) triggerRef.current?.focus();
                  }}
                  className={`group flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors duration-100 cursor-pointer ${
                    isSelected
                      ? "bg-fg-0/[0.08] text-fg-0"
                      : "text-fg-1 hover:bg-fg-0/[0.05] hover:text-fg-0"
                  }`}
                >
                  <span aria-hidden="true" className={`theme-sample sample-${id}`}>
                    <span>Aa</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-semibold">{t.label}</span>
                    <span className="block text-[11px] text-fg-2">{t.description}</span>
                  </span>
                  <Check
                    className={`h-3.5 w-3.5 shrink-0 transition-opacity ${
                      isSelected ? "opacity-100 text-amber" : "opacity-0"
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
});

export interface TabPlayerAppProps {
  initialTabs?: StoredTabMeta[];
  initialBundle?: ClientTabBundle | null;
}

export const TabPlayerApp: React.FC<TabPlayerAppProps> = ({
  initialTabs,
  initialBundle,
}) => {
  const initialTrackIdx = useMemo(
    () => (initialBundle?.song ? pickDefaultTrackIndex(initialBundle.song) : 0),
    // Only computed once for initial hydration
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const engineRef = useRef<TabPlaybackEngine | null>(null);
  if (!engineRef.current) {
    const eng = new TabPlaybackEngine();
    if (initialBundle?.song) {
      eng.loadSong(initialBundle.song, initialTrackIdx);
    }
    engineRef.current = eng;
  }
  const engine = engineRef.current;

  const [themeId, setThemeId] = useState<ThemeId>(DEFAULT_SETTINGS.themeId);
  const theme = THEMES[themeId];

  const [song, setSong] = useState<TabSong | null>(
    () => initialBundle?.song ?? null
  );
  const titleRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const title = titleRef.current;
    if (themeId !== "blood" || !title) return;

    // Balanced lines can be much narrower than the heading's layout box.
    const text = document.createRange();
    text.selectNodeContents(title);
    const alignHilts = () => {
      const width = text.getBoundingClientRect().width;
      title.parentElement?.style.setProperty("--title-half-width", `${width / 2}px`);
    };
    const observer = new ResizeObserver(alignHilts);
    observer.observe(title);
    document.fonts.addEventListener("loadingdone", alignHilts);
    alignHilts();
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", alignHilts);
      title.parentElement?.style.removeProperty("--title-half-width");
    };
  }, [themeId, song?.title]);

  const [tones, setTones] = useState<(GuitarTone | undefined)[]>(() =>
    initialBundle?.song ? initialBundle.song.tracks.map(() => undefined) : []
  );
  const [backing, setBacking] = useState(DEFAULT_BACKING);
  const [trackIndex, setTrackIndex] = useState(initialTrackIdx);
  const [sourceSlot, setSourceSlot] = useState<HTMLDivElement | null>(null);
  const [videoStatus, setVideoStatus] = useState<"loading" | "ready" | "fixedRate" | "off">(
    () => (initialBundle?.videos?.length ? "loading" : "off")
  );
  const fixedRate = videoStatus === "fixedRate";
  const videoReady = videoStatus === "ready" || fixedRate;
  const [isPlaying, setIsPlaying] = useState(false);
  const [loadingSounds, setLoadingSounds] = useState(false);

  const [tempoScale, setTempoScale] = useState(1.0);
  const [showFretboard, setShowFretboard] = useState(
    DEFAULT_SETTINGS.showFretboard
  );
  const [leftHanded, setLeftHanded] = useState(DEFAULT_SETTINGS.leftHanded);
  const [metronome, setMetronome] = useState(DEFAULT_SETTINGS.metronome);

  const [isLoading, setIsLoading] = useState(() => !initialBundle?.song);
  const [isSwitchingTab, setIsSwitchingTab] = useState(false);
  const [playQueued, setPlayQueued] = useState(false);
  const playbackPending = isLoading || isSwitchingTab || videoStatus === "loading";
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isMac, setIsMac] = useState(true);

  const [loadedFile, setLoadedFile] = useState<File | null>(null);
  const [savedTab, setSavedTab] = useState<Pick<
    StoredTabMeta,
    "id" | "videoCount"
  > | null>(() =>
    initialBundle?.tab
      ? { id: initialBundle.tab.id, videoCount: initialBundle.tab.videoCount }
      : null
  );
  const [savedVideos, setSavedVideos] = useState<PerformanceVideo[] | undefined>(
    () => initialBundle?.videos
  );
  const savedTabId = savedTab?.id ?? null;
  const [upload, setUpload] = useState<{ file: File | null } | null>(null);
  const [imported, setImported] = useState<{
    tabId: string;
    videoId?: string;
    revision: number;
  }>();
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [libraryRefreshKey, setLibraryRefreshKey] = useState(0);

  // Direct DOM refs for 0-re-render playback progress / time updates
  const currentTimeRef = useRef<HTMLSpanElement | null>(null);
  const totalTimeRef = useRef<HTMLSpanElement | null>(null);
  const scrubberFillRef = useRef<HTMLDivElement | null>(null);
  const scrubberThumbRef = useRef<HTMLDivElement | null>(null);
  const scrubberSliderRef = useRef<HTMLDivElement | null>(null);
  const scrubberDraggingRef = useRef(false);
  const scrubberLastBeatRef = useRef(0);

  const settingsHydratedRef = useRef(false);
  const activeSourceRef = useRef<PersistedTabSource | null>(
    initialBundle?.tab
      ? {
          kind: "library",
          tabId: initialBundle.tab.id,
          fileName: initialBundle.tab.fileName,
        }
      : null
  );
  const trackIndexRef = useRef(initialTrackIdx);
  const tempoScaleRef = useRef(1.0);
  const lastBeatSaveAtRef = useRef(0);
  const loadSeqRef = useRef(0);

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

  // Zero-re-render dock playhead telemetry loop (updates DOM directly, 0% CPU when idle!)
  useEffect(() => {
    let rafId = 0;
    let disposed = false;
    let lastCur = "";
    let lastTot = "";
    let lastAriaBeat = -1;

    const syncDom = () => {
      rafId = 0;
      if (disposed) return;

      const playing = engine.getIsPlaying();

      const beat = engine.getCurrentBeat();
      const curSec = engine.getCurrentTimeSec();
      const totSec = engine.getTotalDurationSec();
      const ratio = totSec > 0 ? Math.max(0, Math.min(1, curSec / totSec)) : 0;

      const curText = formatDuration(curSec);
      if (currentTimeRef.current && curText !== lastCur) {
        lastCur = curText;
        currentTimeRef.current.textContent = curText;
      }

      const totText = formatDuration(totSec);
      if (totalTimeRef.current && totText !== lastTot) {
        lastTot = totText;
        totalTimeRef.current.textContent = totText;
      }

      if (scrubberFillRef.current) {
        scrubberFillRef.current.style.transform = `scaleX(${ratio})`;
      }
      if (scrubberThumbRef.current) {
        scrubberThumbRef.current.style.left = `${ratio * 100}%`;
      }

      const roundedBeat = Math.round(beat);
      if (scrubberSliderRef.current && roundedBeat !== lastAriaBeat) {
        lastAriaBeat = roundedBeat;
        scrubberSliderRef.current.setAttribute(
          "aria-valuenow",
          String(roundedBeat)
        );
      }

      if (playing) {
        const now = Date.now();
        if (now - lastBeatSaveAtRef.current >= 1500) {
          lastBeatSaveAtRef.current = now;
          persistSession({ currentBeat: beat });
        }
        rafId = requestAnimationFrame(syncDom);
      }
    };

    const scheduleSync = () => {
      if (disposed) return;
      // A blocked play can start and stop before the first animation frame.
      // Reflect both transport events even when the DOM updates are batched.
      setIsPlaying(engine.getIsPlaying());
      if (rafId === 0) rafId = requestAnimationFrame(syncDom);
    };

    const unsub = engine.subscribe(scheduleSync);
    syncDom();

    return () => {
      disposed = true;
      if (rafId !== 0) cancelAnimationFrame(rafId);
      unsub();
    };
  }, [engine, song, persistSession]);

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

  useLayoutEffect(() => {
    if (settingsHydratedRef.current) applyThemeCssVars(theme);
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
        hasIncomingVideo?: boolean;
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

      const rawBeat =
        typeof options?.currentBeat === "number" &&
        Number.isFinite(options.currentBeat)
          ? Math.max(0, Math.min(loaded.totalBeats, options.currentBeat))
          : 0;
      const nextBeat = rawBeat >= loaded.totalBeats - 0.1 ? 0 : rawBeat;

      engine.loadSong(loaded, validTrack);
      engine.setLoop(false);
      setVideoStatus(options?.hasIncomingVideo ? "loading" : "off");
      setTones(
        loaded.tracks.map((track, i) => {
          const tone = loadTone(loaded, track);
          if (tone) engine.setGuitarTone(i, tone);
          return tone;
        })
      );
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

  const applyLibraryBundle = useCallback(
    (
      bundle: ClientTabBundle,
      options?: {
        trackIndex?: number;
        tempoScale?: number;
        currentBeat?: number;
        scrollToTop?: boolean;
      }
    ) => {
      const hasYouTube = bundle.videos.some(
        (v) => youtubeIdPattern.test(v.videoId)
      );
      if (hasYouTube) void preloadYouTubeApi();

      const applied = applyLoadedSong(bundle.song, {
        ...options,
        hasIncomingVideo: bundle.videos.length > 0,
      });
      setLoadedFile(null);
      setSavedTab({ id: bundle.tab.id, videoCount: bundle.videos.length });
      setSavedVideos(bundle.videos);
      const source: PersistedTabSource = {
        kind: "library",
        tabId: bundle.tab.id,
        fileName: bundle.tab.fileName,
      };
      activeSourceRef.current = source;
      clearLocalTabData();
      persistSession({ source, ...applied });
    },
    [applyLoadedSong, persistSession]
  );

  const loadLibraryTab = useCallback(
    async (tab: StoredTabMeta) => {
      const seq = ++loadSeqRef.current;
      setPlayQueued(false);
      setSearchOpen(false);
      setError(null);
      setUploadNotice(null);

      // Instant 0ms path if already in memory cache (e.g., from hover prefetch or previous visit!)
      const memHit = getCachedTabBundle(tab.id);
      if (memHit) {
        applyLibraryBundle(memHit);
        setIsLoading(false);
        setIsSwitchingTab(false);
        return;
      }

      if (song) setIsSwitchingTab(true);
      else setIsLoading(true);

      try {
        const bundle = await fetchTabBundle(tab.id, {
          onRevalidate: (fresh) => {
            if (activeSourceRef.current?.kind === "library" &&
                activeSourceRef.current.tabId === fresh.tab.id) {
              setSavedVideos(fresh.videos);
              setSavedTab({ id: fresh.tab.id, videoCount: fresh.videos.length });
            }
          },
        });
        if (seq !== loadSeqRef.current) return;
        applyLibraryBundle(bundle);
      } catch (err) {
        if (seq !== loadSeqRef.current) return;
        setError(
          err instanceof Error ? err.message : "Failed to load tab from library."
        );
      } finally {
        if (seq === loadSeqRef.current) {
          setIsLoading(false);
          setIsSwitchingTab(false);
        }
      }
    },
    [applyLibraryBundle, song]
  );

  const loadSampleTab = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setIsLoading(true);
    setError(null);
    setUploadNotice(null);
    try {
      const tabs = await fetchTabList();
      if (seq !== loadSeqRef.current) return;
      const initial =
        tabs.find((t) => t.id === "halo-fingerstyle-guitar-cover-a6d804ec") ??
        tabs.find((t) => t.fileName.toLowerCase() === "halo.gp5") ??
        tabs.find((t) => t.fileName.toLowerCase() === "canon.gp") ??
        tabs[0];
      if (initial) {
        const bundle = await fetchTabBundle(initial.id);
        if (seq !== loadSeqRef.current) return;
        applyLibraryBundle(bundle);
        return;
      }

      const res = await fetch("/samples/canon.gp");
      if (!res.ok) throw new Error("Sample tab file not found.");
      const buf = await res.arrayBuffer();
      if (seq !== loadSeqRef.current) return;
      const parsed = await parseTabBytes(new Uint8Array(buf), "canon.gp");
      if (seq !== loadSeqRef.current) return;
      const applied = applyLoadedSong(parsed);
      setLoadedFile(null);
      setSavedTab(null);
      setSavedVideos(undefined);
      const source: PersistedTabSource = { kind: "sample" };
      activeSourceRef.current = source;
      clearLocalTabData();
      persistSession({ source, ...applied });
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setError(
        err instanceof Error ? err.message : "Failed to load sample tab."
      );
    } finally {
      if (seq === loadSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, [applyLibraryBundle, applyLoadedSong, persistSession]);

  // Initial mount: seed caches from SSR data, hydrate settings, and restore session seamlessly
  useEffect(() => {
    let cancelled = false;

    if (initialTabs && initialTabs.length > 0) {
      seedTabList(initialTabs);
    }
    if (initialBundle) {
      seedTabBundle(initialBundle);
      if (initialBundle.videos.some((v) => youtubeIdPattern.test(v.videoId))) {
        void preloadYouTubeApi();
      }
    }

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

      // Fast path: SSR already hydrated the exact tab we need! Zero network, no engine reset!
      if (
        initialBundle &&
        (!session ||
          (session.source.kind === "library" &&
            session.source.tabId === initialBundle.tab.id))
      ) {
        const loaded = initialBundle.song;
        const requestedTrack = session?.trackIndex;
        const validTrack =
          typeof requestedTrack === "number" &&
          Number.isInteger(requestedTrack) &&
          requestedTrack >= 0 &&
          requestedTrack < loaded.tracks.length &&
          !loaded.tracks[requestedTrack]?.isPercussion
            ? requestedTrack
            : initialTrackIdx;
        const nextTempo =
          typeof session?.tempoScale === "number" &&
          Number.isFinite(session.tempoScale)
            ? Math.round(
                Math.max(0.25, Math.min(1.5, session.tempoScale)) * 100
              ) / 100
            : 1.0;
        const rawBeat =
          typeof session?.currentBeat === "number" &&
          Number.isFinite(session.currentBeat)
            ? Math.max(0, Math.min(loaded.totalBeats, session.currentBeat))
            : 0;
        const nextBeat = rawBeat >= loaded.totalBeats - 0.1 ? 0 : rawBeat;

        if (validTrack !== trackIndexRef.current) {
          trackIndexRef.current = validTrack;
          engine.setTrackIndex(validTrack);
          setTrackIndex(validTrack);
        }
        setTones(
          loaded.tracks.map((track, i) => {
            const tone = loadTone(loaded, track);
            if (tone) engine.setGuitarTone(i, tone);
            return tone;
          })
        );
        if (nextTempo !== 1.0) {
          tempoScaleRef.current = nextTempo;
          engine.setTempoScale(nextTempo);
          setTempoScale(nextTempo);
        }
        if (nextBeat > 0) {
          engine.seek(nextBeat);
        }
        const source: PersistedTabSource = {
          kind: "library",
          tabId: initialBundle.tab.id,
          fileName: initialBundle.tab.fileName,
        };
        activeSourceRef.current = source;
        persistSession({
          source,
          trackIndex: validTrack,
          tempoScale: nextTempo,
          currentBeat: nextBeat,
        });
        setIsLoading(false);
        return;
      }

      if (session) {
        if (!initialBundle) setIsLoading(true);
        else setIsSwitchingTab(true);
        setError(null);
        setUploadNotice(null);
        try {
          if (session.source.kind === "library") {
            const bundle = await fetchTabBundle(session.source.tabId, {
              onRevalidate: (fresh) => {
                if (
                  !cancelled &&
                  activeSourceRef.current?.kind === "library" &&
                  activeSourceRef.current.tabId === fresh.tab.id
                ) {
                  setSavedVideos(fresh.videos);
                  setSavedTab({
                    id: fresh.tab.id,
                    videoCount: fresh.videos.length,
                  });
                }
              },
            });
            if (cancelled) return;
            applyLibraryBundle(bundle, {
              trackIndex: session.trackIndex,
              tempoScale: session.tempoScale,
              currentBeat: session.currentBeat,
              scrollToTop: false,
            });
            setIsLoading(false);
            setIsSwitchingTab(false);
            return;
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
              setSavedVideos(undefined);
              const source: PersistedTabSource = {
                kind: "local",
                fileName: localData.fileName,
                mimeType: localData.mimeType,
              };
              activeSourceRef.current = source;
              persistSession({ source, ...applied });
              setIsLoading(false);
              setIsSwitchingTab(false);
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
              setSavedVideos(undefined);
              const source: PersistedTabSource = { kind: "sample" };
              activeSourceRef.current = source;
              persistSession({ source, ...applied });
              setIsLoading(false);
              setIsSwitchingTab(false);
              return;
            }
          }
        } catch {
          // Saved tab could not be restored; fall through to default tab
        }
      }

      if (!cancelled) {
        if (initialBundle) {
          applyLibraryBundle(initialBundle, { scrollToTop: false });
          setIsLoading(false);
          setIsSwitchingTab(false);
        } else {
          await loadSampleTab();
        }
      }
    };

    void restoreInitialTab();

    return () => {
      cancelled = true;
      engine.destroy();
    };
    // Run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
        setSavedVideos(undefined);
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

  const saveUpload = useCallback(
    async (file: File) => {
      const formData = new FormData();
      let videoId: string | undefined;
      let bundledVideo: PerformanceVideo | undefined;
      if (/\.torotab$/i.test(file.name)) {
        if (file.size > 18 * 1024 * 1024)
          throw new Error("Bundle exceeds 18 MB.");
        try {
          const bundle = JSON.parse(await file.text());
          if (
            bundle?.version !== 1 ||
            typeof bundle.fileName !== "string" ||
            typeof bundle.score !== "string" ||
            !validVideo(bundle.video, Infinity)
          ) {
            throw new Error();
          }
          const bytes = Uint8Array.from(atob(bundle.score), (c) =>
            c.charCodeAt(0)
          );
          file = new File([bytes], bundle.fileName);
          videoId = bundle.video.videoId;
          bundledVideo = bundle.video;
          formData.append("video", JSON.stringify(bundle.video));
        } catch {
          throw new Error(
            "Invalid .torotab file. Export it again with the youtube-to-tab skill."
          );
        }
      }
      if (file.size > 10 * 1024 * 1024) throw new Error("Score exceeds 10 MB.");
      const parsed = await parseTabBytes(
        new Uint8Array(await file.arrayBuffer()),
        file.name
      );
      formData.append("file", file);
      const res = await fetch("/api/tabs", { method: "POST", body: formData });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.tab)
        throw new Error(data?.error || "Failed to upload tab.");

      invalidateTabList();
      const videos = bundledVideo ? [bundledVideo] : undefined;
      if (videos) {
        seedTabBundle({ tab: data.tab, song: parsed, videos });
      }

      const applied = applyLoadedSong(parsed, {
        hasIncomingVideo: Boolean(data.tab.videoCount),
      });
      setError(null);
      setImported((prev) => ({
        tabId: data.tab.id,
        videoId,
        revision: (prev?.revision ?? 0) + 1,
      }));
      setSavedTab(data.tab);
      setSavedVideos(videos);
      setLoadedFile(null);
      setLibraryRefreshKey((k) => k + 1);
      setUploadNotice(data.alreadyExists ? "Already saved" : "Saved");
      const source: PersistedTabSource = {
        kind: "library",
        tabId: data.tab.id,
        fileName: data.tab.fileName,
      };
      activeSourceRef.current = source;
      clearLocalTabData();
      persistSession({ source, ...applied });
    },
    [applyLoadedSong, persistSession]
  );

  const openPicker = useCallback(
    () => setUpload({ file: loadedFile }),
    [loadedFile]
  );

  const togglePlay = useCallback(() => {
    if (playbackPending) {
      setPlayQueued(queued => !queued);
      return;
    }
    if (!song) return;
    setError(null);
    void engine
      .togglePlay()
      .catch((err) => {
        console.error("Playback failed", err);
        setIsPlaying(false);
        setError(
          videoReady
            ? "Couldn’t start video playback."
            : "Couldn’t load the instruments. Press play to retry."
        );
      })
      .finally(() => setLoadingSounds(engine.getIsLoadingSounds()));
    setLoadingSounds(engine.getIsLoadingSounds());
    const playing = engine.getIsPlaying();
    setIsPlaying(playing);
    if (!playing) {
      persistSession({ currentBeat: engine.getCurrentBeat() });
    }
  }, [engine, persistSession, playbackPending, song, videoReady]);

  // Space can arrive before the saved song or its iframe is ready. Only
  // consume the request after both have loaded, and never pause a native start.
  useEffect(() => {
    if (!playQueued) return;
    if (error || upload || searchOpen) {
      setPlayQueued(false);
    } else if (!playbackPending) {
      setPlayQueued(false);
      if (song && !engine.getIsPlaying()) togglePlay();
    }
  }, [playQueued, playbackPending, error, upload, searchOpen, engine, song, togglePlay]);

  const restart = useCallback(() => {
    if (!song) return;
    engine.seek(0, { interactive: true });
    persistSession({ currentBeat: 0 });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [engine, persistSession, song]);

  const handleSeek = useCallback(
    (beat: number) => {
      engine.seek(beat, { interactive: true });
      persistSession({ currentBeat: beat });
    },
    [engine, persistSession]
  );

  const handleSeekPreview = useCallback(
    (beat: number) => {
      engine.seek(beat, { preview: true });
    },
    [engine]
  );

  const updateTempoScale = useCallback(
    (next: number, options?: { fromPlayer?: boolean }) => {
      const clamped =
        Math.round(Math.max(0.25, Math.min(1.5, next)) * 100) / 100;
      const sameValue =
        clamped === tempoScaleRef.current &&
        Math.abs(engine.getTempoScale() - clamped) < 1e-4;
      const needsPlayerCorrection =
        Boolean(options?.fromPlayer) && Math.abs(clamped - next) > 1e-4;
      if (sameValue && !needsPlayerCorrection) return;
      tempoScaleRef.current = clamped;
      setTempoScale(clamped);
      engine.setTempoScale(clamped, {
        fromPlayer: Boolean(options?.fromPlayer) && !needsPlayerCorrection,
      });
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

  const handleVideoSaved = useCallback((videos: PerformanceVideo[]) => {
    setSavedTab((prev) => {
      if (!prev) return prev;
      updateCachedBundleVideos(prev.id, videos);
      return { ...prev, videoCount: videos.length };
    });
    setSavedVideos(videos);
    invalidateTabList();
    setLibraryRefreshKey((k) => k + 1);
  }, []);

  const handleCloseSearch = useCallback(() => setSearchOpen(false), []);
  const handleSelectSearchTab = useCallback(
    (tab: StoredTabMeta) => {
      void loadLibraryTab(tab);
    },
    [loadLibraryTab]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (upload) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "o") {
        e.preventDefault();
        openPicker();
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
        if (!e.repeat) togglePlay();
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
  }, [
    upload,
    openPicker,
    engine,
    handleSeek,
    restart,
    searchOpen,
    song,
    togglePlay,
  ]);

  // Global drag-and-drop
  useEffect(() => {
    if (upload) return;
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
      if (file && /\.torotab$/i.test(file.name)) {
        setUpload({ file });
      } else if (file) {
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
  }, [handleFile, upload]);

  const scrubberPointerToBeat = useCallback(
    (el: HTMLDivElement, clientX: number) => {
      const rect = el.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const targetSec = ratio * engine.getTotalDurationSec() * tempoScaleRef.current;
      return engine.songSecToBeat(targetSec);
    },
    [engine]
  );

  const clickActive = metronome && !videoReady;

  return (
    <div className="paper-backdrop min-h-screen w-full text-fg-0">
      <title>{song?.title?.trim() || "torotab"}</title>
      {/* Paper-tooth grain layers: base backdrop + subtle tactile viewport grain */}
      <div aria-hidden="true" className="paper-bg-stage">
        <div className="paper-bg-tooth" />
      </div>
      <div aria-hidden="true" className="paper-grain-overlay" />

      {/* Slim top loading indicator during fast tab switches */}
      {isSwitchingTab && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden bg-line/40"
        >
          <div className="animate-slide-bar h-full w-32 bg-amber" />
        </div>
      )}

      {upload && (
        <UploadModal
          initial={upload.file}
          accept={ACCEPTED_EXTENSIONS + ",.torotab"}
          onClose={() => setUpload(null)}
          onSave={saveUpload}
          onLocal={(file) => {
            setUpload(null);
            void handleFile(file);
          }}
        />
      )}

      {/* Naturally scrolling page content */}
      <div className="relative z-10 mx-auto w-full max-w-[1680px] px-3 pt-6 pb-56 sm:pb-40 xl:pb-32 sm:px-5 sm:pt-8 lg:px-6">
        {/* TOP NAV */}
        <header className="player-header flex items-center justify-between gap-4">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="group flex items-center gap-2.5 rounded-lg py-1 pr-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/60"
          >
            <Image
              src={`/themes/${themeId === "nord-light" ? "nord" : themeId}-logo.svg`}
              className="brand-logo"
              alt=""
              width={36}
              height={36}
              unoptimized
            />
            <span className="wordmark font-mono text-[14px] font-semibold tracking-tight text-fg-0">
              torotab
            </span>
          </a>

          <div className="flex items-center gap-2">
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
              {themeId === "folio" ? (
                <Image src="/themes/folio-search.svg" alt="" width={21} height={21} unoptimized />
              ) : (
                <Search className="h-4 w-4" strokeWidth={2} />
              )}
            </button>

            {/* Load Tab button */}
            <button
              type="button"
              onClick={openPicker}
              title="Load a tab from your computer — or drop a file anywhere"
              className="group flex h-9 items-center gap-2.5 rounded-md border border-line bg-ink-1 px-3.5 text-[13px] font-medium tracking-[-0.01em] text-fg-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_1px_2px_rgba(0,0,0,0.35)] transition-all duration-150 hover:border-line-2 hover:bg-ink-2 active:translate-y-px cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/60"
            >
              {themeId === "folio" ? (
                <Image src="/themes/folio-load.svg" alt="" width={22} height={22} unoptimized />
              ) : (
                <FolderOpen
                  className="h-3.5 w-3.5 text-amber transition-transform duration-150 group-hover:-translate-y-0.5"
                  strokeWidth={2}
                />
              )}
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

        <div className="song-heading mt-10 mb-10 text-center sm:mt-14 sm:mb-12">
          <div className="song-credit">
            <h1
              className={`text-3xl font-semibold tracking-[-0.025em] sm:text-4xl ${
                song ? "text-fg-0" : "text-fg-2"
              }`}
            >
              <span ref={titleRef}>{song ? song.title : "No tab loaded"}</span>
            </h1>
            {song && (
              <p className="mt-2 text-[15px] text-fg-1">
                {song.artist}
                {activeTrack && activeTrack.capo > 0 && (
                  <>
                    {song.artist && (
                      <span className="mx-2 text-fg-3">·</span>
                    )}
                    <span className="text-fg-2">Capo {activeTrack.capo}</span>
                  </>
                )}
              </p>
            )}
          </div>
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

        {/* Main Content: Performance Video + Optional Fretboard + Stacked Tab Sheet */}
        {isLoading ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center gap-4">
            <div className="relative h-1 w-[120px] overflow-hidden rounded-full bg-line">
              <div className="animate-slide-bar h-1 w-6 rounded-full bg-amber" />
            </div>
            <span className="text-[13px] text-fg-2">Loading tablature…</span>
          </div>
        ) : song && activeTrack ? (
          <div
            className={`flex flex-col gap-6 transition-opacity duration-150 ${
              isSwitchingTab ? "opacity-75" : "opacity-100"
            }`}
          >
            {savedTab && (
              <PerformancePanel
                sourceSlot={sourceSlot}
                preferredVideo={
                  imported?.tabId === savedTab.id ? imported.videoId : undefined
                }
                id={savedTab.id}
                hasVideo={!!savedTab.videoCount}
                initialVideos={savedVideos}
                engine={engine}
                onStatus={setVideoStatus}
                onTempo={updateTempoScale}
                onSaved={handleVideoSaved}
              />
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
                onSeekPreview={handleSeekPreview}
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
          FIXED BOTTOM PLAYER DOCK
          ===================================================================== */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 sm:px-5 lg:px-6"
        style={{ contain: "layout style" }}
      >
        <footer
          className={`paper-card pointer-events-auto mx-auto w-full max-w-[1680px] rounded-t-xl border border-b-0 bg-ink-1/95 px-3 py-3.5 shadow-[0_-8px_32px_rgba(0,0,0,0.45)] backdrop-blur-md transition-[border-color,box-shadow] duration-150 sm:px-4 sm:py-4 ${
            isDraggingFile
              ? "border-amber/60 ring-4 ring-amber/10"
              : "border-line-2/75"
          }`}
        >
          <div className="transport-controls flex flex-wrap items-center gap-x-1 gap-y-2.5">
            {/* Play/Pause */}
            <button
              type="button"
              onClick={togglePlay}
              disabled={!song && !playbackPending}
              aria-label={
                playQueued || loadingSounds
                  ? "Cancel pending playback"
                  : isPlaying
                    ? "Pause"
                    : "Play"
              }
              title={playQueued ? "Cancel pending playback (Space)" : isPlaying ? "Pause (Space)" : "Play (Space)"}
              className="transport-play grid h-9 w-9 shrink-0 place-items-center rounded-full bg-amber text-ink-0 transition-[background-color,transform] duration-150 hover:bg-amber-hi active:scale-95 disabled:bg-ink-2 disabled:text-fg-3 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber focus-visible:ring-offset-2 focus-visible:ring-offset-ink-1"
            >
              {loadingSounds || playQueued ? (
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

            <Divider className="hidden min-[1400px]:block" />

            {/* Inline Progress Scrubber (GPU-composited scaleX, zero React re-renders!) */}
            {song && (
              <div className="order-last flex basis-full items-center gap-3 px-1 min-[1400px]:order-none min-[1400px]:basis-auto min-[1400px]:flex-1 min-[1400px]:px-2">
                <span
                  ref={currentTimeRef}
                  className="w-10 text-right font-mono text-[12px] tabular-nums text-fg-1"
                >
                  0:00
                </span>
                <div
                  ref={scrubberSliderRef}
                  role="slider"
                  aria-label="Song progress"
                  aria-valuemin={0}
                  aria-valuemax={Math.round(song.totalBeats)}
                  aria-valuenow={0}
                  tabIndex={0}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    const beat = scrubberPointerToBeat(e.currentTarget, e.clientX);
                    scrubberDraggingRef.current = true;
                    scrubberLastBeatRef.current = beat;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    handleSeekPreview(beat);
                  }}
                  onPointerMove={(e) => {
                    if (!scrubberDraggingRef.current) return;
                    const beat = scrubberPointerToBeat(e.currentTarget, e.clientX);
                    scrubberLastBeatRef.current = beat;
                    handleSeekPreview(beat);
                  }}
                  onPointerUp={(e) => {
                    if (!scrubberDraggingRef.current) return;
                    scrubberDraggingRef.current = false;
                    try {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    } catch {
                      // ignore
                    }
                    handleSeek(scrubberLastBeatRef.current);
                  }}
                  onPointerCancel={(e) => {
                    if (!scrubberDraggingRef.current) return;
                    scrubberDraggingRef.current = false;
                    try {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    } catch {
                      // ignore
                    }
                    handleSeek(scrubberLastBeatRef.current);
                  }}
                  className="group relative h-4 flex-1 cursor-pointer touch-none focus-visible:outline-none"
                >
                  <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-fg-0/12 transition-[height] group-hover:h-1.5" />
                  <div
                    ref={scrubberFillRef}
                    className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 origin-left rounded-full bg-amber transition-[height] group-hover:h-1.5"
                    style={{ transform: "scaleX(0)" }}
                  />
                  <div
                    ref={scrubberThumbRef}
                    className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fg-0 opacity-0 shadow-[0_0_0_3px_var(--color-ink-1)] transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                    style={{ left: "0%" }}
                  />
                </div>
                <span
                  ref={totalTimeRef}
                  className="w-10 font-mono text-[12px] tabular-nums text-fg-2"
                >
                  {formatDuration(engine.getTotalDurationSec())}
                </span>
              </div>
            )}

            <Divider className="hidden min-[1400px]:block" />

            <div ref={setSourceSlot} className="empty:hidden" />

            {/* Tempo */}
            <div className="transport-tempo ml-auto flex shrink-0 items-center gap-2 px-1 min-[1400px]:ml-0">
              <div className="flex shrink-0 items-center">
                <button
                  type="button"
                  disabled={videoReady}
                  aria-label={videoReady ? "Tempo" : "Toggle metronome"}
                  aria-pressed={!videoReady ? clickActive : undefined}
                  onClick={toggleMetronome}
                  title={
                    videoReady
                      ? "Tempo"
                      : clickActive
                        ? "Metronome on — click to turn off"
                        : "Metronome off — click to turn on"
                  }
                  className={`grid h-7 w-7 shrink-0 place-items-center rounded-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/60 ${
                    videoReady
                      ? "cursor-default text-fg-2"
                      : clickActive
                        ? "cursor-pointer bg-amber/15 text-amber ring-1 ring-inset ring-amber/35 hover:bg-amber/20"
                        : "cursor-pointer text-fg-2 hover:bg-fg-0/[0.06] hover:text-fg-0"
                  }`}
                >
                  <MetronomeGlyph />
                </button>
                <button
                  type="button"
                  disabled={tempoScale === 1}
                  onClick={() => updateTempoScale(1)}
                  title={
                    tempoScale === 1
                      ? "Tempo 100%"
                      : "Click to reset tempo to 100%"
                  }
                  aria-label={
                    tempoScale === 1
                      ? "Tempo 100%"
                      : `Tempo ${Math.round(tempoScale * 100)}%, click to reset to 100%`
                  }
                  className={`flex h-7 w-10 shrink-0 items-center justify-center rounded-md font-mono text-[12px] tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/60 ${
                    tempoScale === 1
                      ? "cursor-default text-fg-1"
                      : "cursor-pointer text-accent-2 hover:bg-fg-0/[0.06]"
                  }`}
                >
                  {Math.round(tempoScale * 100)}%
                </button>
              </div>
              <input
                type="range"
                aria-label="Tempo speed"
                className="studio-slider w-20 shrink-0 sm:w-24"
                min={25}
                max={150}
                disabled={fixedRate}
                title={fixedRate ? "Turn on Synth to change speed" : undefined}
                step={videoReady ? 25 : 5}
                value={Math.round(tempoScale * 100)}
                aria-valuetext={`${Math.round(tempoScale * 100)}%`}
                onChange={(e) =>
                  updateTempoScale(Number(e.target.value) / 100)
                }
                style={
                  {
                    "--fill": `${((tempoScale - 0.25) / 1.25) * 100}%`,
                  } as React.CSSProperties
                }
              />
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

            {!videoReady &&
              song &&
              activeTrack &&
              defaultSound &&
              isGuitar(defaultSound) && (
                <div className="relative">
                  <select
                    aria-label="Guitar tone"
                    title="Guitar tone for this part"
                    value={tones[trackIndex] ?? ""}
                    onChange={(e) => {
                      const tone = (e.target.value || undefined) as
                        | GuitarTone
                        | undefined;
                      engine.setGuitarTone(trackIndex, tone ?? defaultSound);
                      saveTone(song, activeTrack, tone);
                      setTones((prev) =>
                        prev.map((old, i) => (i === trackIndex ? tone : old))
                      );
                    }}
                    className="h-8 cursor-pointer appearance-none rounded-md bg-transparent pl-2 pr-6 text-[13px] text-fg-0 hover:bg-fg-0/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/60"
                  >
                    <option value="" className="bg-ink-1">
                      Auto · {TONE_LABELS[defaultSound]}
                    </option>
                    {Object.entries(TONE_LABELS).map(([tone, label]) => (
                      <option key={tone} value={tone} className="bg-ink-1">
                        {label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-2" />
                </div>
              )}

            {!videoReady && song && song.tracks.length > 1 && (
              <label
                className="flex items-center gap-2 px-2 text-xs text-fg-1"
                title="Volume of the other parts. Slide to zero to solo."
              >
                <span className="w-11">
                  {backing === 0 ? "Solo" : "Backing"}
                </span>
                <input
                  type="range"
                  aria-label="Backing volume"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(backing * 100)}
                  aria-valuetext={
                    backing === 0 ? "Solo" : Math.round(backing * 100) + "%"
                  }
                  onChange={(e) => {
                    const level = Number(e.target.value) / 100;
                    setBacking(level);
                    engine.setBacking(level);
                  }}
                  className="studio-slider w-16"
                  style={
                    { "--fill": backing * 100 + "%" } as React.CSSProperties
                  }
                />
              </label>
            )}

            {/* Theme Drop-Up */}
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
        onClose={handleCloseSearch}
        onSelect={handleSelectSearchTab}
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
