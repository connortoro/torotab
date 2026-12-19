import { useEffect, useRef } from "react";
import { PerformancePlayer, PlayerState } from "@/lib/audio/playbackEngine";
import type { Props } from "./YouTubePlayer";

export function InstagramPlayer(props: Props) {
  const element = useRef<HTMLVideoElement>(null);
  const events = useRef(props);
  events.current = props;
  const { videoId } = props;

  useEffect(() => {
    const video = element.current!;
    const controller = new AbortController();
    const { signal } = controller;
    const player: PerformancePlayer = {
      getCurrentTime: () => video.currentTime,
      getPlayerState: () => video.ended ? PlayerState.ENDED : video.paused ? PlayerState.PAUSED : PlayerState.PLAYING,
      seekTo: seconds => { video.currentTime = seconds; },
      setPlaybackRate: rate => { video.playbackRate = rate; },
      pauseVideo: () => video.pause(),
      playVideo: () => {
        void video.play().catch(error => {
          if (!signal.aborted && error.name !== "AbortError")
            events.current.onError("Press play in the Instagram video to start.");
        });
      },
    };
    const fail = () => {
      clearTimeout(timeout);
      controller.abort();
      events.current.onError("Instagram video unavailable. Play will use the tab’s instruments.", true);
    };
    const timeout = window.setTimeout(fail, 15000);
    video.addEventListener("error", fail, { signal });
    video.addEventListener("loadedmetadata", () => {
      clearTimeout(timeout);
      events.current.onReady(player);
    }, { once: true, signal });
    for (const event of ["playing", "pause", "ended"]) {
      video.addEventListener(event, () => {
        if (event === "pause" && video.ended) return;
        events.current.onState(player, player.getPlayerState());
      }, { signal });
    }
    video.addEventListener("ratechange", () => events.current.onRate(video.playbackRate), { signal });
    video.src = "/api/instagram?id=" + encodeURIComponent(videoId);
    return () => {
      controller.abort();
      clearTimeout(timeout);
      events.current.onReady(null);
      video.removeAttribute("src");
      video.load();
    };
  }, [videoId]);

  return <video ref={element} controls playsInline preload="metadata" aria-label="Instagram performance"
    className="h-full w-full rounded-lg bg-black object-contain" />;
}
