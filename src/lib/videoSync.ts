export interface SyncPoint {
  /** Quarter notes from the start of the parsed score, including fractional beats. */
  beat: number;
  /** Absolute YouTube time at normal speed. */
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

const idPattern = /^[\w-]{11}$/;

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
    return value && idPattern.test(value) ? value : null;
  } catch {
    return null;
  }
}

export function validVideo(video: PerformanceVideo, totalBeats: number): boolean {
  return (
    typeof video?.videoId === "string" &&
    idPattern.test(video.videoId) &&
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
