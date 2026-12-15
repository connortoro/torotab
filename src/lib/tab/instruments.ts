import type { TabTrack } from "./types";

export type GuitarTone = "acoustic" | "electric" | "drive";
export type Instrument = GuitarTone | "drums" | "bass" | "strings" | "wind" | "keys" | "timpani";

export function isGuitar(sound: Instrument): sound is GuitarTone {
  return sound === "acoustic" || sound === "electric" || sound === "drive";
}

// Guitar Pro and MusicXML supply zero-based General MIDI programs. Names
// help with plain tabs and scores exported with a placeholder piano patch.
export function instrumentFor(track: TabTrack): Instrument {
  if (track.isPercussion) return "drums";
  const p = track.program ?? 0;
  if (p >= 32 && p <= 39) return "bass";
  if (p === 29 || p === 30) return "drive";
  if (p >= 26 && p <= 31) return "electric";
  if (p === 24 || p === 25) return "acoustic";
  if (p === 47) return "timpani";
  if (p >= 40 && p <= 51) return "strings";
  if (p >= 52 && p <= 87) return "wind";
  const name = track.name.toLowerCase();
  if (/\bbass\b/.test(name)) return "bass";
  if (/distort|overdrive|overdriven|metal/.test(name)) return "drive";
  if (/electric|clean|\blead guitar\b/.test(name)) return "electric";
  if (/guitar|gtr|nylon|acoustic/.test(name)) return "acoustic";
  if (p === 0 && track.hasStrings && /^track \d+$/.test(name)) return "acoustic";
  return "keys";
}
