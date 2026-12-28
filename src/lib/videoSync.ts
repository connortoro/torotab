export interface SyncPoint {
  /** Quarter notes from the start of the parsed score, including fractional beats. */
  beat: number;
  /** Absolute video time at normal speed. */
  seconds: number;
}

export interface PerformanceVideo {
  videoId: string;
  points: SyncPoint[];
}

// A shared YouTube link can start at the first note after an intro.
export function youtubeStart(url: string): number {
  const params = new URL(url).searchParams;
  const value = params.get("t") ?? params.get("start") ?? "";
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s?)?$/.exec(value);
  if (!match) return 0;
  return Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
}

export const youtubeIdPattern = /^[\w-]{11}$/;

export function youtubeId(input: string): string | null {
  try {
    const url = new URL(input.trim());
    if (!["http:", "https:"].includes(url.protocol)) return null;
    const host = url.hostname.replace(/^(www|m|music)\./, "");
    const [, kind, id] = url.pathname.split("/");
    const value =
      host === "youtu.be"
        ? kind
        : ["youtube.com", "youtube-nocookie.com"].includes(host)
          ? kind === "watch"
            ? url.searchParams.get("v")
            : ["embed", "shorts", "live"].includes(kind)
              ? id
              : null
          : null;
    return value && youtubeIdPattern.test(value) ? value : null;
  } catch {
    return null;
  }
}

// Keep bare IDs for existing YouTube links. Instagram shortcodes can look identical.
export const instagramId = /^instagram:([\w-]{5,20})$/;

// Post IDs exceed Number.MAX_SAFE_INTEGER. Keep them as strings throughout.
export const tiktokId = /^tiktok:([1-9][0-9]{17,19})$/;

export function performanceId(input: string): string | null {
  const youtube = youtubeId(input);
  if (youtube) return youtube;
  try {
    const url = new URL(input);
    if (!/^https?:$/.test(url.protocol)) return null;
    if (/^(www\.|m\.)?tiktok\.com$/.test(url.hostname)) {
      const match = /^\/(?:@[\w.]+\/video|player\/v1|embed\/v2)\/(\d+)\/?$/.exec(url.pathname);
      const id = "tiktok:" + match?.[1];
      return tiktokId.test(id) ? id : null;
    }
    if (!/^(www\.|m\.)?instagram\.com$/.test(url.hostname)) return null;
    const match = /^\/(?:p|reels?)\/([\w-]{5,20})\/?$/.exec(url.pathname);
    return match ? "instagram:" + match[1] : null;
  } catch {
    return null;
  }
}

export function validVideo(video: PerformanceVideo, totalBeats: number): boolean {
  return (
    typeof video?.videoId === "string" &&
    (youtubeIdPattern.test(video.videoId) || instagramId.test(video.videoId) || tiktokId.test(video.videoId)) &&
    Array.isArray(video.points) &&
    video.points.length <= 20000 &&
    video.points[0]?.beat === 0 &&
    video.points.every(
      (p, i, points) =>
        Number.isFinite(p?.beat) &&
        p.beat <= totalBeats &&
        Number.isFinite(p.seconds) &&
        p.seconds >= 0 &&
        (!i || (p.beat > points[i - 1].beat && p.seconds > points[i - 1].seconds)),
    )
  );
}
