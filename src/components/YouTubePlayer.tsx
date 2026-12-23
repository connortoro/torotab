import type { PerformancePlayer } from "@/lib/audio/playbackEngine";
import { useEffect, useRef } from "react";

let api: Promise<void> | undefined;

export function preloadYouTubeApi(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (typeof YT !== "undefined" && YT.Player) return Promise.resolve();
  return (api ??= new Promise<void>((resolve, reject) => {
    const global = window as Window & { onYouTubeIframeAPIReady?: () => void };
    const prev = global.onYouTubeIframeAPIReady;
    global.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => {
      api = undefined;
      reject(new Error("YouTube unavailable"));
    };
    document.head.append(script);
  }));
}

export interface Props {
  videoId: string;
  startSeconds?: number;
  onReady: (player: PerformancePlayer | null) => void;
  onState: (player: PerformancePlayer, state: YT.PlayerState) => void;
  onError: (message: string, unavailable?: boolean) => void;
  onRate: (rate: number) => void;
}

/**
 * Wraps the raw YT.Player so we can reuse the warm YouTube iframe across
 * tab switches without paying the 1.5-2.5s iframe boot cost every time.
 */
function createPlayerAdapter(
  raw: YT.Player,
  videoId: string,
  initialCuedSeconds: number | null
): PerformancePlayer {
  let justCuedSec = initialCuedSeconds;
  return {
    getCurrentTime: () => raw.getCurrentTime(),
    getPlayerState: () => raw.getPlayerState(),
    playVideo: () => {
      justCuedSec = null;
      raw.playVideo();
    },
    pauseVideo: () => raw.pauseVideo(),
    seekTo: (seconds, allowSeekAhead) => {
      justCuedSec = null;
      raw.seekTo(seconds, allowSeekAhead);
    },
    setPlaybackRate: (rate) => raw.setPlaybackRate(rate),
    cueVideoById: ((
      arg: string | YT.VideoByIdSettings,
      startSec?: number,
      suggestedQuality?: YT.SuggestedVideoQuality
    ) => {
      const targetId = typeof arg === "string" ? arg : arg.videoId;
      const targetStart = typeof arg === "string" ? startSec : arg.startSeconds;
      // Avoid a redundant second network cue if we just cued this exact video & timestamp
      if (
        justCuedSec !== null &&
        targetId === videoId &&
        typeof targetStart === "number" &&
        Math.abs(targetStart - justCuedSec) < 0.05
      ) {
        justCuedSec = null;
        return;
      }
      justCuedSec = null;
      if (typeof arg === "string") {
        raw.cueVideoById(arg, startSec, suggestedQuality);
      } else {
        raw.cueVideoById(arg);
      }
    }) as YT.Player["cueVideoById"],
    getVideoData: () => ({
      ...(raw.getVideoData ? raw.getVideoData() : ({} as YT.VideoData)),
      video_id: videoId,
    }),
  };
}

export function YouTubePlayer(props: Props) {
  const container = useRef<HTMLDivElement>(null);
  const events = useRef(props);
  events.current = props;

  const rawPlayerRef = useRef<YT.Player | null>(null);
  const adapterRef = useRef<PerformancePlayer | null>(null);
  const activeVideoIdRef = useRef<string>(props.videoId);
  const initialVideoIdRef = useRef<string>(props.videoId);
  const initialStartRef = useRef<number>(props.startSeconds ?? 0);

  // Mount the YouTube iframe ONCE and keep it warm across YouTube tab switches!
  useEffect(() => {
    let disposed = false;
    let player: YT.Player | undefined;
    const fail = () => {
      clearTimeout(timeout);
      if (!disposed) {
        events.current.onError(
          "YouTube is unavailable. Play will use the tab’s instruments.",
          true
        );
      }
    };
    const timeout = window.setTimeout(fail, 15000);

    preloadYouTubeApi()
      .then(() => {
        if (disposed || !container.current) return;
        const mount = document.createElement("div");
        container.current.append(mount);
        const startVid = activeVideoIdRef.current || initialVideoIdRef.current;
        player = new YT.Player(mount, {
          videoId: startVid,
          width: "100%",
          height: "100%",
          playerVars: { playsinline: 1, origin: location.origin, rel: 0 },
          events: {
            onReady: (e) => {
              clearTimeout(timeout);
              if (disposed) return;
              rawPlayerRef.current = e.target;
              const currentVid = activeVideoIdRef.current;
              const currentStart = initialStartRef.current;
              if (currentVid !== startVid) {
                // Video changed while the iframe was still booting
                e.target.cueVideoById(currentVid, currentStart);
                const adapter = createPlayerAdapter(e.target, currentVid, currentStart);
                adapterRef.current = adapter;
                events.current.onReady(adapter);
              } else {
                const adapter = createPlayerAdapter(e.target, currentVid, null);
                adapterRef.current = adapter;
                events.current.onReady(adapter);
              }
            },
            onStateChange: (e) => {
              if (!disposed && adapterRef.current) {
                events.current.onState(adapterRef.current, e.data);
              }
            },
            onPlaybackRateChange: (e) => {
              if (!disposed) events.current.onRate(e.data);
            },
            onAutoplayBlocked: () => {
              if (!disposed) {
                events.current.onError("Press play in the YouTube player to start.");
              }
            },
            onError: fail,
          },
        });
      })
      .catch(fail);

    return () => {
      disposed = true;
      clearTimeout(timeout);
      rawPlayerRef.current = null;
      adapterRef.current = null;
      events.current.onReady(null);
      player?.destroy();
    };
  }, []);

  // Fast-switch videos on the already-warm YouTube player (~150ms instead of 2s!)
  useEffect(() => {
    const startSec = props.startSeconds ?? 0;
    initialStartRef.current = startSec;
    if (activeVideoIdRef.current === props.videoId) return;
    activeVideoIdRef.current = props.videoId;

    const raw = rawPlayerRef.current;
    if (!raw) return;

    raw.pauseVideo();
    raw.cueVideoById(props.videoId, startSec);
    const adapter = createPlayerAdapter(raw, props.videoId, startSec);
    adapterRef.current = adapter;
    events.current.onReady(adapter);
  }, [props.videoId, props.startSeconds]);

  return (
    <div
      ref={container}
      className="h-full w-full overflow-hidden rounded-lg bg-black"
    />
  );
}
