import type { PerformancePlayer } from "@/lib/audio/playbackEngine";
import { useEffect, useRef } from "react";

let api: Promise<void> | undefined;
function loadApi() {
  if (typeof YT !== "undefined" && YT.Player) return Promise.resolve();
  return (api ??= new Promise<void>((resolve, reject) => {
    const global = window as Window & { onYouTubeIframeAPIReady?: () => void };
    global.onYouTubeIframeAPIReady = resolve;
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      api = undefined;
      reject(new Error("YouTube unavailable"));
    };
    document.head.append(script);
  }));
}

export interface Props {
  videoId: string;
  onReady: (player: PerformancePlayer | null) => void;
  onState: (player: PerformancePlayer, state: YT.PlayerState) => void;
  onError: (message: string, unavailable?: boolean) => void;
  onRate: (rate: number) => void;
}

export function YouTubePlayer(props: Props) {
  const container = useRef<HTMLDivElement>(null);
  const events = useRef(props);
  events.current = props;
  const { videoId } = props;
  useEffect(() => {
    let disposed = false;
    let player: YT.Player | undefined;
    const fail = () => {
      clearTimeout(timeout);
      if (!disposed)
        events.current.onError("YouTube is unavailable. Play will use the tab’s instruments.", true);
    };
    const timeout = window.setTimeout(fail, 15000);
    loadApi()
      .then(() => {
        if (disposed) return;
        const mount = document.createElement("div");
        container.current!.append(mount);
        player = new YT.Player(mount, {
          videoId,
          width: "100%",
          height: "100%",
          playerVars: { playsinline: 1, origin: location.origin, rel: 0 },
          events: {
            onReady: (e) => {
              clearTimeout(timeout);
              if (!disposed) events.current.onReady(e.target);
            },
            onStateChange: (e) => {
              if (!disposed) events.current.onState(e.target, e.data);
            },
            onPlaybackRateChange: (e) => {
              if (!disposed) events.current.onRate(e.data);
            },
            onAutoplayBlocked: () => {
              if (!disposed) events.current.onError("Press play in the YouTube player to start.");
            },
            onError: fail,
          },
        });
      })
      .catch(fail);
    return () => {
      disposed = true;
      clearTimeout(timeout);
      events.current.onReady(null);
      player?.destroy();
    };
  }, [videoId]);

  return (
    <div
      ref={container}
      className="h-full w-full overflow-hidden rounded-lg bg-black"
    />
  );
}
