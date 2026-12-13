export type LegatoType = "hammer" | "pull";

export interface TabNote {
  id: string;
  measureIndex: number;
  /** Start position in quarter-note beats from the beginning of the song */
  startBeat: number;
  /** Duration in quarter-note beats */
  durationBeats: number;
  /** 0 = highest string (top line), N-1 = lowest string (bottom line) */
  stringIndex: number;
  fret: number;
  midi: number;
  isDead: boolean;
  isGhost: boolean;
  isHarmonic: boolean;
  isPalmMuted: boolean;
  isTiedContinuation: boolean;
  /** Legato articulation arriving at this note from a previous note on the same string */
  legato?: LegatoType;
  legatoFromBeat?: number;
  slideOut?: "up" | "down" | "legato" | "shift";
  hasBend?: boolean;
  hasVibrato?: boolean;
  velocity: number;
}

export interface TabChord {
  beat: number;
  name: string;
}

export interface TabMeasure {
  index: number;
  number: number;
  startBeat: number;
  durationBeats: number;
  timeSignature: [number, number];
  bpm: number;
  section?: string;
}

export interface TabTrack {
  index: number;
  name: string;
  isPercussion: boolean;
  /** MIDI note numbers from top (highest) string to bottom (lowest) string */
  tuningMidi: number[];
  /** Human-readable tuning labels (e.g. E, B, G, D, A, E or Eb, Bb, ...) */
  tuningNames: string[];
  capo: number;
  notes: TabNote[];
  chords: TabChord[];
}

export interface TabSong {
  title: string;
  artist: string;
  album?: string;
  sourceFormat: string;
  fileName?: string;
  initialBpm: number;
  totalBeats: number;
  measures: TabMeasure[];
  tracks: TabTrack[];
}

const NOTE_NAMES_FLAT = [
  "C",
  "D♭",
  "D",
  "E♭",
  "E",
  "F",
  "G♭",
  "G",
  "A♭",
  "A",
  "B♭",
  "B",
];

const NOTE_NAMES_SHARP = [
  "C",
  "C♯",
  "D",
  "D♯",
  "E",
  "F",
  "F♯",
  "G",
  "G♯",
  "A",
  "A♯",
  "B",
];

export function midiToTuningLabel(midi: number, preferFlats = true): string {
  const pc = ((midi % 12) + 12) % 12;
  return preferFlats ? NOTE_NAMES_FLAT[pc] : NOTE_NAMES_SHARP[pc];
}
