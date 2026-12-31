import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronUp, Instagram, Video, Youtube } from "lucide-react";
import { PerformancePlayer, PlayerState, TabPlaybackEngine } from "@/lib/audio/playbackEngine";
import { PerformanceVideo, performanceId, validVideo, youtubeIdPattern, youtubeStart } from "@/lib/videoSync";
import { TikTokPlayer } from "./TikTokPlayer";
import { InstagramPlayer } from "./InstagramPlayer";
import { YouTubePlayer, preloadYouTubeApi } from "./YouTubePlayer";

const button =
  "inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1.5 hover:bg-fg-0/10 disabled:opacity-40";
const field = "min-w-0 rounded-md border border-line bg-ink-1 px-2 py-1.5 text-fg-0";
const VIDEO_PADDING = 6;
const MIN_VIDEO_HEIGHT = 140;
const DEFAULT_VIDEO_HEIGHT = 200;

interface Props {
  id: string;
  sourceSlot: HTMLDivElement | null;
  hasVideo: boolean;
  initialVideos?: PerformanceVideo[];
  preferredVideo?: string;
  engine: TabPlaybackEngine;
  onStatus: (status: "loading" | "ready" | "fixedRate" | "off") => void;
  onTempo: (rate: number, options?: { fromPlayer?: boolean }) => void;
  onSaved: (videos: PerformanceVideo[]) => void;
}

export const PerformancePanel = React.memo(function PerformancePanel({
  id,
  preferredVideo,
  sourceSlot,
  hasVideo,
  initialVideos,
  engine,
  onStatus,
  onTempo,
  onSaved,
}: Props) {
  const endpoint = `/api/tabs/${encodeURIComponent(id)}/videos`;
  const [videos, setVideos] = useState<PerformanceVideo[] | null>(() =>
    initialVideos !== undefined ? initialVideos : hasVideo ? null : []
  );
  const [index, setIndex] = useState(() => {
    if (!initialVideos?.length || !preferredVideo) return 0;
    return Math.max(0, initialVideos.findIndex((item) => item.videoId === preferredVideo));
  });
  const [synth, setSynth] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [height, setHeight] = useState<number | null>(null);
  const [maxHeight, setMaxHeight] = useState(DEFAULT_VIDEO_HEIGHT);
  const [defaultHeight, setDefaultHeight] = useState(DEFAULT_VIDEO_HEIGHT);
  const [isResizing, setIsResizing] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const drag = useRef<{ y: number; height: number } | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const player = useRef<PerformancePlayer | null>(null);
  const mounted = useRef(false);
  const prevTabIdRef = useRef(id);
  const prevVideosRef = useRef(initialVideos);

  const video = videos?.[index];

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const connect = useCallback((item: PerformanceVideo, p: PerformancePlayer) => {
    const rate = p.setPlaybackRate
      ? Math.max(0.25, Math.min(1.5, Math.round(engine.getTempoScale() * 4) / 4))
      : 1;
    if (rate !== engine.getTempoScale()) onTempo(rate);
    engine.setPerformance(item.points, p);
    onStatus(p.setPlaybackRate ? "ready" : "fixedRate");
  }, [engine, onTempo, onStatus]);

  // Sync state cleanly when switching tabs without tearing down the warm YouTube iframe!
  useEffect(() => {
    const tabChanged = prevTabIdRef.current !== id;
    const videosChanged = prevVideosRef.current !== initialVideos;
    if (!tabChanged && !videosChanged) return;
    prevTabIdRef.current = id;
    prevVideosRef.current = initialVideos;

    setError("");
    setAdding(false);
    if (tabChanged || !initialVideos?.length) setSynth(false);
    if (initialVideos !== undefined) {
      const targetId = synth && !tabChanged ? video?.videoId : preferredVideo;
      const nextIdx = targetId
        ? Math.max(0, initialVideos.findIndex((item) => item.videoId === targetId))
        : 0;
      setVideos(initialVideos);
      setIndex(nextIdx);
      if (initialVideos.length === 0) {
        if (player.current) {
          engine.detachPlayer(player.current);
          player.current = null;
        }
        onStatus("off");
      } else {
        const nextVid = initialVideos[nextIdx];
        const sameVideo = nextVid.videoId === video?.videoId;
        if (nextVid && youtubeIdPattern.test(nextVid.videoId)) {
          void preloadYouTubeApi();
        }
        if (synth && !tabChanged) {
          if (JSON.stringify(nextVid.points) !== JSON.stringify(video?.points)) {
            engine.setPerformance(nextVid.points);
          }
          onStatus("off");
        } else if (sameVideo && player.current) {
          if (tabChanged || JSON.stringify(nextVid.points) !== JSON.stringify(video?.points)) {
            connect(nextVid, player.current);
          }
        } else {
          onStatus("loading");
        }
      }
    } else if (hasVideo) {
      setVideos(null);
      setIndex(0);
    } else {
      setVideos([]);
      setIndex(0);
      if (player.current) {
        engine.detachPlayer(player.current);
        player.current = null;
      }
      onStatus("off");
    }
  }, [id, initialVideos, hasVideo, preferredVideo, engine, onStatus, connect, video, synth]);

  // If mounted with initialVideos containing a video, signal loading & pre-warm YT API immediately
  useEffect(() => {
    if (initialVideos && initialVideos.length > 0) {
      const first = initialVideos[index] ?? initialVideos[0];
      if (first && youtubeIdPattern.test(first.videoId)) {
        void preloadYouTubeApi();
      }
      onStatus("loading");
    }
    // Only on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fallback fetch ONLY when initialVideos was not bundled
  useEffect(() => {
    if (!hasVideo || videos !== null) return;
    const controller = new AbortController();
    onStatus("loading");
    fetch(endpoint, { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const items: PerformanceVideo[] = await res.json();
        if (controller.signal.aborted) return;
        const nextIdx = Math.max(
          0,
          items.findIndex((item) => item.videoId === preferredVideo)
        );
        setIndex(nextIdx);
        setVideos(items);
        if (!items.length) onStatus("off");
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setError("Couldn’t load video links.");
        onStatus("off");
      });
    return () => controller.abort();
  }, [endpoint, hasVideo, videos, onStatus, preferredVideo]);

  // Re-attach performance sync points when switching back to a tab that shares the same video or after song reload
  const activeVideoRef = useRef(video);
  activeVideoRef.current = video;

  useEffect(() => {
    // Measure available space, not the shrink-wrapped player, so dragging
    // can grow the video again after it has been made smaller.
    const el = panel.current;
    const container = el?.parentElement;
    if (!el || !container || collapsed || synth) return;
    const measure = () => {
      const availableWidth = container.clientWidth - (el.offsetWidth - el.clientWidth) - VIDEO_PADDING * 2;
      const limit = video && !youtubeIdPattern.test(video.videoId)
        ? window.innerHeight * 0.56
        : Math.min((availableWidth * 9) / 16, window.innerHeight * 0.56);
      setMaxHeight(Math.max(MIN_VIDEO_HEIGHT, Math.floor(limit)));
      setDefaultHeight(
        Math.min(DEFAULT_VIDEO_HEIGHT, Math.round(window.innerHeight * 0.22))
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    window.addEventListener("resize", measure, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [video, collapsed, synth]);

  const clampHeight = useCallback(
    (value: number) =>
      Math.max(MIN_VIDEO_HEIGHT, Math.min(maxHeight, Math.round(value))),
    [maxHeight]
  );
  const videoHeight = clampHeight(height ?? defaultHeight);

  const handlePlayerReady = useCallback(
    (p: PerformancePlayer | null) => {
      if (player.current && player.current !== p) {
        engine.detachPlayer(player.current);
      }
      player.current = p;
      const currentVideo = activeVideoRef.current;
      if (!p || !currentVideo) return;
      connect(currentVideo, p);
      setError("");
    },
    [engine, connect]
  );

  const handlePlayerError = useCallback(
    (message: string, unavailable?: boolean) => {
      setError(message);
      const currentVideo = activeVideoRef.current;
      if (unavailable && currentVideo) {
        setSynth(true);
        engine.setPerformance(currentVideo.points);
        onStatus("off");
      } else {
        engine.pause();
        setCollapsed(false);
      }
    },
    [engine, onStatus]
  );

  const handlePlayerRate = useCallback(
    (rate: number) => {
      if (engine.acceptPlayerRate(rate)) {
        onTempo(rate, { fromPlayer: true });
      }
    },
    [engine, onTempo]
  );

  const handlePlayerState = useCallback(
    (p: PerformancePlayer, state: YT.PlayerState) => {
      if (state === PlayerState.PLAYING) setError("");
      engine.videoStateChanged(p, state);
    },
    [engine]
  );

  async function attach(data: FormData) {
    const url = String(data.get("url"));
    const videoId = performanceId(url);
    if (!videoId) return setError("Enter a valid YouTube, Instagram or TikTok URL.");
    setSaving(true);
    setError("");
    try {
      let points = [{ beat: 0, seconds: youtubeIdPattern.test(videoId) ? youtubeStart(url) : 0 }];
      const file = data.get("sync");
      if (file instanceof File && file.size) {
        if (file.size > 1000000) return setError("Choose a sync file under 1 MB.");
        const sync = await file.text().then(JSON.parse).catch(() => null);
        if (!validVideo(sync, Infinity) || sync.videoId !== videoId)
          return setError("Choose a valid sync JSON file for this video.");
        points = sync.points;
      }
      const res = await fetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoId, points }),
      });
      if (res.status === 400) return setError("Check that the sync points fit this tab.");
      if (!res.ok) throw new Error();
      const items: PerformanceVideo[] = await res.json();
      if (!mounted.current) return;
      engine.pause();
      onStatus("loading");
      setVideos(items);
      setIndex(items.findIndex((v) => v.videoId === videoId));
      onSaved(items);
    } catch {
      setError("Couldn’t save the video. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const instagram = video?.videoId.startsWith("instagram:");

  const tiktok = video?.videoId.startsWith("tiktok:");
  const Player = tiktok ? TikTokPlayer : instagram ? InstagramPlayer : YouTubePlayer;

  if (!video) {
    return (
      <div className="video-attachment text-center text-xs text-fg-2">
        {videos &&
          (adding ? (
            <form
              className="mx-auto max-w-lg"
              onSubmit={(e) => {
                e.preventDefault();
                void attach(new FormData(e.currentTarget));
              }}
            >
              <div className="flex gap-2">
                <input
                  className={field + " flex-1"}
                  name="url"
                  autoFocus
                  required
                  placeholder="Paste a YouTube, Instagram or TikTok URL"
                />
                <button className={button} disabled={saving}>
                  Attach
                </button>
                <button
                  type="button"
                  className={button}
                  disabled={saving}
                  onClick={() => {
                    setAdding(false);
                    setError("");
                  }}
                >
                  Cancel
                </button>
              </div>
              <label className="mt-2 flex items-center gap-2">
                Sync map (optional)
                <input
                  type="file"
                  name="sync"
                  accept=".json"
                  className="min-w-0 flex-1 file:mr-2 file:cursor-pointer file:underline"
                />
              </label>
              <p className="mt-2">Without a map, playback follows the written tempo.</p>
            </form>
          ) : (
            <button className={button} onClick={() => setAdding(true)}>
              <Video size={16} /> Add video
            </button>
          ))}
        {error && <p role="alert">{error}</p>}
      </div>
    );
  }

  function toggleSynth() {
    if (!video) return;
    setError("");
    setSynth(!synth);
    if (!synth) {
      // Detach before the iframe unmounts so we can read its final beat.
      engine.setPerformance(video.points);
      onStatus("off");
    } else {
      engine.pause();
      onStatus("loading");
    }
  }

  return (
    <section
      ref={panel}
      hidden={synth && !error}
      data-performance
      className="paper-card sticky top-2 z-20 w-fit max-w-full self-center overflow-hidden rounded-xl border border-line bg-ink-1 text-xs text-fg-1 shadow-md"
      style={{ contain: "layout style" }}
    >
      {sourceSlot && createPortal(
        <button
          type="button"
          role="switch"
          aria-checked={synth}
          title={synth ? "Switch to video playback" : "Use synth playback for adjustable speed"}
          onClick={toggleSynth}
          className="flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs text-fg-1 hover:bg-fg-0/[0.06] hover:text-fg-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber/60"
        >
          <span
            aria-hidden="true"
            className={`flex h-3.5 w-6 items-center rounded-full p-0.5 transition-colors ${synth ? "bg-amber" : "bg-fg-0/20"}`}
          >
            <span className={`size-2.5 rounded-full transition-transform ${synth ? "translate-x-2.5 bg-ink-0" : "bg-fg-1"}`} />
          </span>
          Synth
        </button>,
        sourceSlot
      )}
      <div
        className={`video-frame ${isResizing ? "pointer-events-none" : ""}`}
        hidden={collapsed || synth}
        style={{
          padding: VIDEO_PADDING,
          height: videoHeight + VIDEO_PADDING * 2,
          width: (videoHeight * 16) / 9 + VIDEO_PADDING * 2,
          maxWidth: "100%",
        }}
      >
        {!synth && (
          <Player
            key={instagram || tiktok ? video.videoId : "youtube"}
            videoId={video.videoId}
            startSeconds={video.points[0]?.seconds ?? 0}
            onReady={handlePlayerReady}
            onError={handlePlayerError}
            onRate={handlePlayerRate}
            onState={handlePlayerState}
          />
        )}
      </div>
      <div hidden={synth} className={`flex items-center gap-1 px-1 ${collapsed ? "" : "@container"}`}>
        <div className={`flex items-center gap-1 ${collapsed ? "" : "min-w-0 flex-1"}`}>
          {tiktok ? (
            <a
              href={`https://www.tiktok.com/player/v1/${video.videoId.split(":")[1]}`}
              target="_blank"
              rel="noreferrer"
              className="ml-1 hover:underline"
              aria-label="Open on TikTok"
            >
              TikTok
            </a>
          ) : instagram ? (
            <a
              href={`https://www.instagram.com/p/${video.videoId.split(":")[1]}/`}
              target="_blank"
              rel="noreferrer"
              aria-label="Open on Instagram"
            >
              <Instagram className="ml-1 text-pink-500" size={18} />
            </a>
          ) : (
            <Youtube className="ml-1 text-red-500" size={18} />
          )}
          {videos && videos.length > 1 && (
            <select
              className={field}
              aria-label="Performance"
              value={index}
              onChange={(e) => {
                engine.pause();
                onStatus("loading");
                setError("");
                setIndex(Number(e.target.value));
              }}
            >
              {videos.map((v, i) => (
                <option key={v.videoId} value={i}>
                  Video {i + 1}
                </option>
              ))}
            </select>
          )}
        </div>
        {!collapsed && maxHeight > MIN_VIDEO_HEIGHT && (
          <div
            role="separator"
            aria-label="Resize video"
            aria-orientation="horizontal"
            aria-valuemin={MIN_VIDEO_HEIGHT}
            aria-valuemax={maxHeight}
            aria-valuenow={videoHeight}
            aria-valuetext={`${videoHeight} pixels high`}
            title="Drag to resize · Double-click to reset"
            tabIndex={0}
            className="group grid h-7 w-10 shrink-0 cursor-ns-resize touch-none select-none place-items-center rounded-md focus-visible:outline-amber"
            onPointerDown={(e) => {
              if (e.button !== 0 || !e.isPrimary) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { y: e.clientY, height: videoHeight };
              setIsResizing(true);
            }}
            onPointerMove={(e) => {
              if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
              setHeight(clampHeight(drag.current.height + e.clientY - drag.current.y));
            }}
            onLostPointerCapture={() => {
              drag.current = null;
              setIsResizing(false);
            }}
            onDoubleClick={() => setHeight(null)}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp") setHeight(clampHeight(videoHeight - 16));
              else if (e.key === "ArrowDown") setHeight(clampHeight(videoHeight + 16));
              else if (e.key === "Home") setHeight(MIN_VIDEO_HEIGHT);
              else if (e.key === "End") setHeight(maxHeight);
              else return;
              e.preventDefault();
            }}
          >
            <span className="h-1 w-full rounded-full bg-fg-2/60 group-hover:bg-amber group-focus-visible:bg-amber group-active:bg-amber" />
          </div>
        )}
        <div className="flex flex-1 justify-end whitespace-nowrap">
          <button
            className={button}
            aria-label={collapsed ? "Show video" : "Collapse video"}
            aria-expanded={!collapsed}
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? (
              <>
                Show video <ChevronDown size={16} />
              </>
            ) : (
              <>
                <span>Collapse<span className="hidden @[300px]:inline"> video</span></span>
                <ChevronUp size={16} />
              </>
            )}
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="p-1 text-alert">
          {error}
        </p>
      )}
    </section>
  );
});
