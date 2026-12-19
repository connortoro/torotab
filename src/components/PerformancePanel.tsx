import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Youtube } from "lucide-react";
import { TabPlaybackEngine } from "@/lib/audio/playbackEngine";
import { PerformanceVideo, youtubeId, youtubeStart } from "@/lib/videoSync";
import { YouTubePlayer } from "./YouTubePlayer";

const button =
  "inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1.5 hover:bg-fg-0/10 disabled:opacity-40";
const field = "min-w-0 rounded-md border border-line bg-ink-1 px-2 py-1.5 text-fg-0";

interface Props {
  id: string;
  hasVideo: boolean;
  engine: TabPlaybackEngine;
  onStatus: (status: "loading" | "ready" | "off") => void;
  onTempo: (rate: number) => void;
  onSaved: () => void;
}

export function PerformancePanel({ id, hasVideo, engine, onStatus, onTempo, onSaved }: Props) {
  const endpoint = `/api/tabs/${encodeURIComponent(id)}/videos`;
  const [videos, setVideos] = useState<PerformanceVideo[] | null>(hasVideo ? null : []);
  const [index, setIndex] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const [height, setHeight] = useState<number | null>(null);
  const [maxHeight, setMaxHeight] = useState(200);
  const [defaultHeight, setDefaultHeight] = useState(200);
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; height: number } | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const player = useRef<YT.Player | null>(null);
  const mounted = useRef(false);
  const video = videos?.[index];

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!hasVideo || videos !== null) return;
    const controller = new AbortController();
    onStatus("loading");
    fetch(endpoint, { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        const items: PerformanceVideo[] = await res.json();
        if (controller.signal.aborted) return;
        setVideos(items);
        if (!items.length) onStatus("off");
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setError("Couldn’t load video links.");
        onStatus("off");
      });
    return () => controller.abort();
  }, [endpoint, hasVideo, videos, onStatus]);

  useEffect(() => {
    const el = frame.current;
    if (!el || collapsed) return;
    const measure = () => {
      // Keep the video 16:9 and leave space for the sheet and transport.
      const limit = Math.min((el.clientWidth * 9) / 16, window.innerHeight * 0.56);
      setMaxHeight(Math.max(200, Math.floor(limit)));
      setDefaultHeight(Math.round(window.innerHeight * 0.42));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [video, collapsed]);

  const clampHeight = (value: number) => Math.max(200, Math.min(maxHeight, Math.round(value)));
  const videoHeight = clampHeight(height ?? defaultHeight);

  async function attach(url: string) {
    const videoId = youtubeId(url);
    if (!videoId) return setError("Enter a valid YouTube URL.");
    setSaving(true);
    setError("");
    try {
      const res = await fetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoId, points: [{ beat: 0, seconds: youtubeStart(url) }] }),
      });
      if (!res.ok) throw new Error();
      const items: PerformanceVideo[] = await res.json();
      if (!mounted.current) return;
      engine.pause();
      onStatus("loading");
      setVideos(items);
      setIndex(items.findIndex((v) => v.videoId === videoId));
      onSaved();
    } catch {
      setError("Couldn’t save the video. Try again.");
    } finally {
      setSaving(false);
    }
  }

  if (!video) {
    return (
      <div className="text-center text-xs text-fg-2">
        {videos &&
          (adding ? (
            <form
              className="mx-auto max-w-lg"
              onSubmit={(e) => {
                e.preventDefault();
                void attach(String(new FormData(e.currentTarget).get("url")));
              }}
            >
              <div className="flex gap-2">
                <input
                  className={field + " flex-1"}
                  name="url"
                  autoFocus
                  required
                  placeholder="Paste a YouTube URL"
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
              <p className="mt-2">The tab follows the written tempo starting at the link’s timestamp.</p>
            </form>
          ) : (
            <button className={button} onClick={() => setAdding(true)}>
              <Youtube size={16} /> Add YouTube
            </button>
          ))}
        {error && <p role="alert">{error}</p>}
      </div>
    );
  }

  return (
    <section
      data-performance
      className="paper-card sticky top-2 z-20 overflow-hidden rounded-xl border border-line bg-ink-1 text-xs text-fg-1 shadow-md"
    >
      <div ref={frame} hidden={collapsed}>
        <div className="mx-auto max-w-full" style={{ height: videoHeight, width: (videoHeight * 16) / 9 }}>
          <YouTubePlayer
            key={video.videoId}
            videoId={video.videoId}
            onReady={(p) => {
              if (player.current) engine.detachPlayer(player.current);
              player.current = p;
              if (!p) return;
              engine.setPerformance(video.points, p);
              onTempo(Math.round(engine.getTempoScale() * 4) / 4);
              onStatus("ready");
              setError("");
            }}
            onError={(message, unavailable) => {
              setError(message);
              if (unavailable) {
                engine.setPerformance(video.points);
                onStatus("off");
              } else {
                engine.pause();
                setCollapsed(false);
              }
            }}
            onRate={(rate) => {
              if (rate !== engine.getTempoScale()) onTempo(rate);
            }}
            onState={(p, state) => {
              if (state === YT.PlayerState.PLAYING) setError("");
              engine.videoStateChanged(p, state);
            }}
          />
        </div>
      </div>
      <div className="relative flex items-center gap-2 px-1">
        <Youtube className="ml-1 text-red-500" size={18} />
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
        {!collapsed && maxHeight > 200 && (
          <div
            role="separator"
            aria-label="Resize video"
            aria-orientation="horizontal"
            aria-valuemin={200}
            aria-valuemax={maxHeight}
            aria-valuenow={videoHeight}
            aria-valuetext={`${videoHeight} pixels high`}
            title="Drag to resize · Double-click to reset"
            tabIndex={0}
            className="group absolute left-1/2 grid h-full w-20 -translate-x-1/2 cursor-ns-resize touch-none select-none place-items-center rounded-md focus-visible:outline-amber"
            onPointerDown={(e) => {
              if (e.button !== 0 || !e.isPrimary) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { y: e.clientY, height: videoHeight };
            }}
            onPointerMove={(e) => {
              if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
              setHeight(clampHeight(drag.current.height + e.clientY - drag.current.y));
            }}
            onLostPointerCapture={() => {
              drag.current = null;
            }}
            onDoubleClick={() => setHeight(null)}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp") setHeight(clampHeight(videoHeight - 16));
              else if (e.key === "ArrowDown") setHeight(clampHeight(videoHeight + 16));
              else if (e.key === "Home") setHeight(200);
              else if (e.key === "End") setHeight(maxHeight);
              else return;
              e.preventDefault();
            }}
          >
            <span className="h-1 w-10 rounded-full bg-fg-2/60 group-hover:bg-amber group-focus-visible:bg-amber group-active:bg-amber" />
          </div>
        )}
        <button
          className={button + " ml-auto"}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed(!collapsed)}
        >
          {collapsed ? (
            <>
              Show video <ChevronDown size={16} />
            </>
          ) : (
            <>
              Collapse video <ChevronUp size={16} />
            </>
          )}
        </button>
      </div>
      {error && (
        <p role="alert" className="p-1 text-alert">
          {error}
        </p>
      )}
    </section>
  );
}
