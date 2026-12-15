export type LegatoType = "hammer" | "pull";

export type BendType =
  | "bend"
  | "bendRelease"
  | "release"
  | "prebend"
  | "prebendBend"
  | "prebendRelease"
  | "hold";

export interface TabBendPoint {
  /** Normalized time position along the note's playback duration (0..1) */
  position: number;
  /** Pitch offset in semitones relative to the fretted note (e.g. 1 = half-step, 2 = full-step) */
  semitones: number;
}

export interface TabNote {
  id: string;
  measureIndex: number;
  /** Start position in quarter-note beats from the beginning of the song */
  startBeat: number;
  /** Duration in quarter-note beats */
  durationBeats: number;
  /** Total playback duration in beats when tied to following continuation note(s) */
  tiedDurationBeats?: number;
  /** 0 = highest string (top line), N-1 = lowest string (bottom line) */
  stringIndex: number;
  /** Staff and string within a track. Null for notation with no physical string. */
  stringKey?: string | null;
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
  bendType?: BendType;
  bendPoints?: TabBendPoint[];
  hasVibrato?: boolean;
  slideSemitones?: number;
  letRing?: boolean;
  staccato?: boolean;
  brushDelayBeats?: number;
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
  program?: number;
  hasStrings?: boolean;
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
