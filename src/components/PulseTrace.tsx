import { memo, useMemo } from "react";
import type { TabSong, TabTrack } from "@/lib/tab/types";

// A beat-based overview of the selected part. Each column counts attacks,
// so sustained notes and tied continuations don't inflate the activity.
export const PulseTrace = memo(function PulseTrace({
  song,
  track,
  progressRef,
}: {
  song: TabSong;
  track: TabTrack;
  progressRef: React.RefObject<SVGPathElement | null>;
}) {
  const trace = useMemo(() => {
    const bins = Array<number>(80).fill(0);
    const scale = bins.length / Math.max(1, song.totalBeats);
    for (const note of track.notes) {
      if (note.isTiedContinuation) continue;
      const index = Math.max(0, Math.min(bins.length - 1, Math.floor(note.startBeat * scale)));
      bins[index]++;
    }
    const peak = Math.max(1, ...bins);
    return bins.map((count, i) => {
      const height = 1 + Math.round(23 * Math.sqrt(count / peak));
      return `M${i * 4 + 2} ${26 - height}v${height * 2}`;
    }).join("");
  }, [song, track]);

  return (
    <div className="pulse-trace">
      <svg viewBox="0 0 320 52" preserveAspectRatio="none" aria-hidden="true" strokeWidth="2.5">
        <path d={trace} stroke="var(--color-accent-2)" opacity=".52" />
        <path ref={progressRef} d={trace} stroke="var(--color-amber)" />
      </svg>
      <div>
        <span>{song.measures.length} bars</span>
        <span>{song.measures[0]?.timeSignature.join("/")}</span>
        <span>{song.initialBpm} BPM</span>
      </div>
    </div>
  );
});
