import { useEffect, useRef } from "react";
import { PerformancePlayer, PlayerState } from "@/lib/audio/playbackEngine";
import type { Props } from "./YouTubePlayer";

const origin = "https://www.tiktok.com";

// https://developers.tiktok.com/docs/en/embed-player
// TikTok's /player/v1 app renders a static cover image when autoplay=0 and
// neither emits onPlayerReady nor binds postMessage command listeners until the
// user clicks inside the iframe. Loading with autoplay=1 mounts the video
// player and command bus immediately; we intercept its one-time muted autoplay
// so the video sits paused, unmuted, and primed until the user presses Play.
//
// TikTok also wraps HTMLMediaElement timeupdate (~250ms) in a 500ms leading +
// trailing throttle, so trailing onCurrentTime samples arrive ~230-250ms stale,
// and every error emits deprecated onError(1) right before onPlayerError({errorCode}).
export function connectTikTok(frame: HTMLIFrameElement, events: { current: Props }) {
  let seconds = 0;
  let sampledAt = 0;
  let correction = 0;
  let duration = Infinity;
  let desiredSeek: number | null = null;
  let pendingSeek: { target: number; until: number } | null = null;
  let state: YT.PlayerState = PlayerState.UNSTARTED;
  let ready = false;
  let mediaPrimed = false;
  let wantPlay = false;
  let autoplayHandled = false;
  let suppressingAutoplay = false;
  let expectingAutoplayPause = false;
  let mutedByAutoplay = false;
  let lastTimeMsgAt = -Infinity;
  let lastReportedTime = -1;
  let playStartedAt = 0;
  let awaitingFreshSample = false;
  let pauseAbortUntil = 0;
  let startTimer: number | undefined;

  function clearStart() {
    clearTimeout(startTimer);
    startTimer = undefined;
  }

  function send(type: "play" | "pause" | "seekTo" | "unMute", value?: number) {
    const message = { "x-tiktok-player": true, type };
    frame.contentWindow?.postMessage(value === undefined ? message : { ...message, value }, origin);
  }

  function armStartTimer(ms: number, canRetry: boolean) {
    clearStart();
    startTimer = window.setTimeout(() => {
      if (!wantPlay || state === PlayerState.PLAYING) {
        clearStart();
        return;
      }
      if (canRetry) {
        if (state !== PlayerState.BUFFERING) send("play");
        armStartTimer(state === PlayerState.BUFFERING ? 7000 : 3000, false);
        return;
      }
      clearStart();
      wantPlay = false;
      events.current.onError("TikTok didn’t start. Retry with Space or press play in the video.");
    }, ms);
  }

  function requestPlay() {
    wantPlay = true;
    suppressingAutoplay = false;
    if (mutedByAutoplay) send("unMute");
    if (state === PlayerState.PLAYING) {
      clearStart();
      return;
    }
    send("play");
    armStartTimer(1000, true);
  }

  function position(now: number) {
    if (state !== PlayerState.PLAYING) return seconds;
    // Bound drift if the iframe stops reporting without a buffering event.
    const elapsed = Math.min(1.5, Math.max(0, (now - sampledAt) / 1000));
    return Math.min(duration, seconds + elapsed + correction * Math.min(1, elapsed));
  }

  function anchor(time: number, now: number, drift = 0) {
    seconds = Math.max(0, Math.min(duration, time));
    sampledAt = now;
    correction = drift;
  }

  function sendSeek(target: number, now: number) {
    anchor(target, now);
    pendingSeek = { target, until: now + 1500 };
    awaitingFreshSample = false;
    send("seekTo", target);
  }

  const player: PerformancePlayer = {
    interpolatesTime: true,
    getCurrentTime: () => position(performance.now()),
    getPlayerState: () => state,
    playVideo: requestPlay,
    pauseVideo: () => {
      if (startTimer !== undefined) pauseAbortUntil = performance.now() + 600;
      wantPlay = false;
      suppressingAutoplay = false;
      clearStart();
      send("pause");
    },
    seekTo: target => {
      const now = performance.now();
      anchor(target, now);
      // A cold iframe has no seekable media yet. Keep the latest restored or
      // user-selected time locally until media is primed.
      if (!mediaPrimed) {
        desiredSeek = target;
        return;
      }
      desiredSeek = null;
      sendSeek(target, now);
    },
  };

  function disconnect() {
    clearTimeout(timeout);
    clearStart();
    window.removeEventListener("message", receive);
    events.current.onReady(null);
    frame.removeAttribute("src");
  }

  function rateLimitMessage() {
    const loc = window.location;
    if (loc && /^(localhost|127\.0\.0\.1|\[?::1\]?)$/i.test(loc.hostname)) {
      const alt = `${loc.protocol}//torotab.localhost${loc.port ? `:${loc.port}` : ""}`;
      return `TikTok rate-limits localhost embeds. Open ${alt} to sync. Play will use the tab’s instruments.`;
    }
    return "TikTok rate-limited this embed. Allow cross-site referrers or try again later. Play will use the tab’s instruments.";
  }

  function fail(message = "TikTok video unavailable. Play will use the tab’s instruments.") {
    disconnect();
    events.current.onError(message, true);
  }

  function receive({ source, origin: sender, data }: MessageEvent) {
    if (sender !== origin || source !== frame.contentWindow || data?.["x-tiktok-player"] !== true) return;
    const { type, value } = data;

    if (type === "onMute") {
      const muted = Boolean(value);
      if (muted && !autoplayHandled) {
        autoplayHandled = true;
        mutedByAutoplay = true;
        if (wantPlay) {
          send("unMute");
        } else if (!mediaPrimed) {
          suppressingAutoplay = true;
        }
      } else if (!muted) {
        mutedByAutoplay = false;
      }
      return;
    }

    if (type === "onError") {
      // TikTok always emits deprecated onError(1) immediately before
      // onPlayerError({ errorCode, errorType }), even for recoverable 3001/3002.
      if (Number(value) === 1) return;
    }

    if (type === "onPlayerError" || type === "onError") {
      const code = Number(value?.errorCode ?? value?.code ?? value);
      if (ready && (code === 3002 || code === 3001)) {
        clearStart();
        if (code === 3002 && suppressingAutoplay && !wantPlay) {
          // Background autoplay=1 warm-up was blocked before user asked to play.
          suppressingAutoplay = false;
          if (mutedByAutoplay) send("unMute");
          return;
        }
        if (code === 3001 && !wantPlay && performance.now() < pauseAbortUntil) {
          // User paused before an in-flight play() resolved (AbortError).
          return;
        }
        wantPlay = false;
        events.current.onError(code === 3002
          ? "The browser blocked TikTok playback. Press play in the video to allow it."
          : "TikTok couldn’t play this video. Retry with Space or press play in the video.");
      } else if (code === 2005) {
        fail(rateLimitMessage());
      } else {
        fail();
      }
      return;
    }

    if (type === "onPlayerReady" && !ready) {
      clearTimeout(timeout);
      ready = true;
      events.current.onReady(player);
      return;
    }

    if (type === "onCurrentTime" && Number.isFinite(value?.currentTime) && value.currentTime >= 0) {
      if (Number.isFinite(value.duration) && value.duration > 0) duration = value.duration;
      if (!mediaPrimed || (suppressingAutoplay && !wantPlay)) return;

      const now = performance.now();
      const reported = value.currentTime as number;
      const estimated = position(now);

      if (pendingSeek && now < pendingSeek.until) {
        const matches = state === PlayerState.PLAYING
          ? reported >= pendingSeek.target - 0.4 && reported <= estimated + 0.5
          : Math.abs(reported - pendingSeek.target) <= 0.4;
        if (!matches) return;
        const trailingTick = reported > pendingSeek.target + 0.05 && now - sampledAt < 800;
        pendingSeek = null;
        lastTimeMsgAt = now;
        lastReportedTime = reported;
        const drift = reported - estimated;
        // A delayed first tick can already be well past the seek target.
        // Apply the same throttle allowance as during continuous playback.
        if (state === PlayerState.PLAYING && trailingTick && drift >= -0.32 && drift <= 0) {
          anchor(estimated, now);
        } else if (state === PlayerState.PLAYING && Math.abs(drift) < 0.2) {
          anchor(estimated, now, drift);
        } else {
          anchor(reported, now);
        }
        return;
      }
      pendingSeek = null;

      const dt = now - lastTimeMsgAt;
      const advanced = lastReportedTime < 0 || reported > lastReportedTime + 0.01;
      lastTimeMsgAt = now;
      lastReportedTime = reported;

      if (state !== PlayerState.PLAYING) {
        const moved = Math.abs(reported - seconds) > 0.05;
        anchor(reported, now);
        if (state === PlayerState.PAUSED && moved) {
          events.current.onState(player, PlayerState.PAUSED);
        }
        return;
      }

      const drift = reported - estimated;
      if (awaitingFreshSample) {
        awaitingFreshSample = false;
        if (now - playStartedAt < 350 && dt >= 550) {
          // Leading-edge timeupdate right after playing has ~0ms throttle lag.
          if (Math.abs(drift) < 0.2) anchor(estimated, now, drift);
          else anchor(reported, now);
          return;
        }
      }

      if (drift > 0) {
        // Delivery/throttle delay is non-negative, so positive drift means our
        // clock is genuinely behind the video.
        if (drift < 0.2) anchor(estimated, now, drift);
        else anchor(reported, now);
      } else if (drift < -0.55) {
        // Exceeds TikTok's 500ms throttle window: backward scrub, replay, or stall.
        anchor(reported, now);
      } else if (dt >= 800) {
        // Unthrottled / slow leading cadence (e.g. 1Hz).
        if (Math.abs(drift) < 0.2) anchor(estimated, now, drift);
        else anchor(reported, now);
      } else if (!advanced) {
        // Media time did not advance across samples: genuine stall.
        anchor(reported, now);
      } else if (drift < -0.32) {
        // Beyond typical ~250ms trailing throttle lag: ease back only the excess.
        anchor(estimated, now, drift + 0.25);
      } else {
        // Within expected trailing throttle lag and progressing normally:
        // refresh sampledAt so the 1.5s deadman clamp never trips.
        anchor(estimated, now, 0);
      }
      return;
    }

    if (type === "onStateChange" && ready && [-1, 0, 1, 2, 3].includes(value)) {
      const now = performance.now();
      // TikTok and YouTube share the same state codes, including buffering.
      if (value === PlayerState.PLAYING) {
        clearStart();
        const wasPrimed = mediaPrimed;
        mediaPrimed = true;
        if (suppressingAutoplay && !wantPlay) {
          expectingAutoplayPause = true;
          send("pause");
          send("unMute");
          const target = desiredSeek !== null && desiredSeek > 0 &&
            (!Number.isFinite(duration) || desiredSeek < duration - 0.25)
            ? desiredSeek : 0;
          desiredSeek = null;
          sendSeek(target, now);
          return;
        }
        wantPlay = true;
        if (mutedByAutoplay) send("unMute");
        if (!wasPrimed && desiredSeek !== null) {
          const target = desiredSeek;
          desiredSeek = null;
          if (target > 0 && (!Number.isFinite(duration) || target < duration - 0.25)) {
            sendSeek(target, now);
          }
        } else if (state === PlayerState.ENDED && !pendingSeek) {
          anchor(0, now);
        }
      } else if (value === PlayerState.BUFFERING) {
        if (suppressingAutoplay && !wantPlay) return;
        if (startTimer !== undefined && wantPlay) {
          // Player acknowledged playback and is buffering media.
          armStartTimer(8000, false);
        }
      } else if (value === PlayerState.PAUSED) {
        if (expectingAutoplayPause) {
          expectingAutoplayPause = false;
          suppressingAutoplay = false;
          if (wantPlay) return;
          state = PlayerState.PAUSED;
          return;
        }
        if (startTimer !== undefined && wantPlay && !mediaPrimed) {
          // Ignore the initial paused notification racing a queued Play.
          return;
        }
        wantPlay = false;
        clearStart();
      } else if (value === PlayerState.ENDED) {
        wantPlay = false;
        suppressingAutoplay = false;
        expectingAutoplayPause = false;
        clearStart();
      }
      if (state === value) return;
      const pos = pendingSeek ? pendingSeek.target : position(now);
      anchor(pos, now);
      state = value;
      if (value === PlayerState.PLAYING) {
        playStartedAt = now;
        awaitingFreshSample = !pendingSeek;
      }
      events.current.onState(player, state);
    }
  }

  const timeout = window.setTimeout(() => fail(), 15000);
  window.addEventListener("message", receive);
  frame.src = origin + "/player/v1/" + events.current.videoId.slice("tiktok:".length) + "?loop=0&autoplay=1&rel=0";
  return disconnect;
}

export function TikTokPlayer(props: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const events = useRef(props);
  events.current = props;
  useEffect(() => connectTikTok(frame.current!, events), [props.videoId]);

  return (
    <iframe
      ref={frame}
      title="TikTok performance"
      referrerPolicy="strict-origin-when-cross-origin"
      allow="autoplay; encrypted-media; fullscreen"
      className="h-full w-full rounded-lg border-0 bg-black"
    />
  );
}
