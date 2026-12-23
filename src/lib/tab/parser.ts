import { instrumentFor, isGuitar } from "./instruments";
import type * as AlphaTab from "@coderline/alphatab";
import { parseAsciiTab } from "./asciiParser";

let alphaTabPromise: Promise<typeof AlphaTab> | null = null;
function loadAlphaTab(): Promise<typeof AlphaTab> {
  if (!alphaTabPromise) {
    alphaTabPromise = import("@coderline/alphatab");
  }
  return alphaTabPromise;
}
import {
  BendType,
  LegatoType,
  TabBendPoint,
  TabChord,
  TabMeasure,
  TabNote,
  TabSong,
  TabTrack,
  midiToTuningLabel,
} from "./types";

const TICKS_PER_BEAT = 960;

function detectFormat(fileName?: string): string {
  if (!fileName) return "GP";
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  switch (ext) {
    case "gp":
    case "gp3":
    case "gp4":
    case "gp5":
    case "gpx":
      return ext.toUpperCase();
    case "xml":
    case "musicxml":
    case "mxl":
      return "MusicXML";
    case "atex":
      return "AlphaTex";
    case "txt":
    case "tab":
      return "ASCII";
    default:
      return ext.toUpperCase() || "TAB";
  }
}

function velocityFromDynamic(dynamicValue?: number): number {
  // alphaTab DynamicValue enum: PPP=0 .. FFF=7
  switch (dynamicValue) {
    case 0:
      return 0.35;
    case 1:
      return 0.45;
    case 2:
      return 0.55;
    case 3:
      return 0.68;
    case 4:
      return 0.78;
    case 5:
      return 0.88;
    case 6:
      return 0.95;
    case 7:
      return 1.0;
    default:
      return 0.82;
  }
}

function mapSlideOut(slideOutType?: number): TabNote["slideOut"] {
  // alphaTab SlideOutType: None=0, Shift=1, Legato=2, OutUp=3, OutDown=4
  switch (slideOutType) {
    case 1:
      return "shift";
    case 2:
      return "legato";
    case 3:
      return "up";
    case 4:
      return "down";
    default:
      return undefined;
  }
}

function mapBendType(
  rawType?: number,
  points?: TabBendPoint[]
): BendType | undefined {
  // alphaTab BendType: None=0, Custom=1, Bend=2, Release=3, BendRelease=4,
  // Hold=5, Prebend=6, PrebendBend=7, PrebendRelease=8
  switch (rawType) {
    case 2:
      return "bend";
    case 3:
      return "release";
    case 4:
      return "bendRelease";
    case 5:
      return "hold";
    case 6:
      return "prebend";
    case 7:
      return "prebendBend";
    case 8:
      return "prebendRelease";
    case 1: {
      if (!points || points.length === 0) return "bend";
      const first = points[0].semitones;
      const last = points[points.length - 1].semitones;
      const peak = Math.max(...points.map((p) => p.semitones));
      if (first > 0.05) {
        if (last < first - 0.05) return "prebendRelease";
        if (peak > first + 0.05) return "prebendBend";
        return "prebend";
      }
      if (peak > 0.05 && last < peak - 0.05) return "bendRelease";
      return "bend";
    }
    default:
      return undefined;
  }
}

function extractNoteBendAndTie(
  n: AlphaTab.model.Note,
  beatDurationBeats: number
): {
  hasBend: boolean;
  bendType?: BendType;
  bendPoints?: TabBendPoint[];
  tiedDurationBeats?: number;
} {
  const chain: AlphaTab.model.Note[] = [n];
  if (!n.isTieDestination && n.isTieOrigin && n.tieDestination) {
    const visited = new Set<AlphaTab.model.Note>([n]);
    let curr: AlphaTab.model.Note | null = n.tieDestination;
    while (curr && !visited.has(curr)) {
      visited.add(curr);
      chain.push(curr);
      curr = curr.isTieOrigin ? curr.tieDestination : null;
    }
  }

  const chainStartTicks = n.beat.absolutePlaybackStart;
  let totalTicks = Math.max(1, n.beat.playbackDuration);
  if (chain.length > 1) {
    const last = chain[chain.length - 1];
    const spanTicks =
      last.beat.absolutePlaybackStart +
      last.beat.playbackDuration -
      chainStartTicks;
    const sumTicks = chain.reduce(
      (acc, item) => acc + Math.max(1, item.beat.playbackDuration),
      0
    );
    totalTicks = Math.max(totalTicks, spanTicks, sumTicks);
  }

  const tiedDurationBeats =
    chain.length > 1
      ? Math.max(beatDurationBeats, totalTicks / TICKS_PER_BEAT)
      : undefined;

  const anyBend = chain.some(
    (item) =>
      Boolean(item.hasBend) && item.bendPoints && item.bendPoints.length > 0
  );

  if (!anyBend) {
    return {
      hasBend: Boolean(n.hasBend),
      bendType: mapBendType(n.bendType),
      tiedDurationBeats,
    };
  }

  const points: TabBendPoint[] = [];
  for (const item of chain) {
    const segStart = Math.max(
      0,
      (item.beat.absolutePlaybackStart - chainStartTicks) / totalTicks
    );
    const segSpan = Math.max(0, item.beat.playbackDuration / totalTicks);
    // A plain tie holds the previous pitch until the next bend begins.
    if (!item.hasBend || !item.bendPoints?.length) {
      const semitones = points.at(-1)?.semitones ?? 0;
      if (!points.length) points.push({ position: 0, semitones });
      points.push({ position: Math.min(1, segStart + segSpan), semitones });
    } else {
      for (const bp of item.bendPoints) {
        const localPos = Math.max(0, Math.min(1, bp.offset / 60));
        const pos = Math.max(0, Math.min(1, segStart + localPos * segSpan));
        const semitones = bp.value * 0.5;
        const prev = points[points.length - 1];
        if (
          prev &&
          Math.abs(prev.position - pos) < 1e-4 &&
          Math.abs(prev.semitones - semitones) < 1e-4
        ) {
          continue;
        }
        points.push({ position: pos, semitones });
      }
    }
  }

  return {
    hasBend: Boolean(n.hasBend) || points.length > 0,
    bendType: mapBendType(n.bendType, points),
    bendPoints: points.length > 0 ? points : undefined,
    tiedDurationBeats,
  };
}

function normalizeAlphaTabScore(
  score: AlphaTab.model.Score,
  fileName?: string
): TabSong {
  const initialBpm = score.tempo > 0 ? score.tempo : 120;
  let currentBpm = initialBpm;

  const measures: TabMeasure[] = score.masterBars.map((mb, idx) => {
    if (mb.tempoAutomations && mb.tempoAutomations.length > 0) {
      const firstTempo = mb.tempoAutomations[0].value;
      if (firstTempo > 0) currentBpm = firstTempo;
    }

    const startBeat = mb.start / TICKS_PER_BEAT;
    const nextMb = score.masterBars[idx + 1];
    const durationTicks = nextMb
      ? Math.max(1, nextMb.start - mb.start)
      : mb.calculateDuration();
    const durationBeats = durationTicks / TICKS_PER_BEAT;

    return {
      index: idx,
      number: idx + 1,
      startBeat,
      durationBeats,
      timeSignature: [
        mb.timeSignatureNumerator || 4,
        mb.timeSignatureDenominator || 4,
      ],
      bpm: currentBpm,
      section: mb.section?.text || undefined,
    };
  });

  const lastMeasure = measures[measures.length - 1];
  const totalBeats = lastMeasure
    ? lastMeasure.startBeat + lastMeasure.durationBeats
    : 4;

  const tracks: TabTrack[] = [];

  for (const track of score.tracks) {
    const staff = track.staves[0];
    if (!staff) continue;

    const isPercussion = staff.isPercussion;
    const rawTuning =
      staff.stringTuning?.tunings && staff.stringTuning.tunings.length > 0
        ? Array.from(staff.stringTuning.tunings)
        : [64, 59, 55, 50, 45, 40];

    const numStrings = rawTuning.length;
    // Detect if tuning is flat-based (like Eb standard) vs sharp/natural
    const preferFlats = true;
    const tuningNames = rawTuning.map((midi) =>
      midiToTuningLabel(midi, preferFlats)
    );

    const notes: TabNote[] = [];
    const chords: TabChord[] = [];
    const seenChordKey = new Set<string>();
    const capo = staff.capo || 0;

    let noteCounter = 0;

    for (const part of track.staves) {
      for (let barIdx = 0; barIdx < part.bars.length; barIdx++) {
        const bar = part.bars[barIdx];
        const measure = measures[barIdx];
        if (!measure) continue;

        for (const voice of bar.voices) {
          if (voice.isEmpty) continue;

          for (const beat of voice.beats) {
            const beatStart = beat.absolutePlaybackStart / TICKS_PER_BEAT;
            const beatDuration = Math.max(
              0.0625,
              beat.playbackDuration / TICKS_PER_BEAT
            );

            if (beat.chord?.name) {
              const key = `${beatStart.toFixed(3)}:${beat.chord.name}`;
              if (!seenChordKey.has(key)) {
                seenChordKey.add(key);
                chords.push({ beat: beatStart, name: beat.chord.name });
              }
            }

            if (beat.isRest || beat.notes.length === 0) continue;

            const brushed = beat.brushType && beat.notes.length > 1
              ? beat.notes.filter(n => !n.isTieDestination).sort((a, b) =>
                  beat.brushType % 2 ? b.string - a.string : a.string - b.string)
              : [];
            for (const n of beat.notes) {
              // alphaTab strings are 1-based from lowest string (1) to highest string (numStrings)
              const stringIndex = Math.max(
                0,
                Math.min(numStrings - 1, numStrings - (Number.isFinite(n.string) ? n.string : 1))
              );
              const openMidi = rawTuning[stringIndex] ?? 40;
              const fret = Math.max(0, n.fret || 0);
              const midi = n.realValue > 0 ? n.realValue : openMidi + capo + fret;

              let legato: LegatoType | undefined;
              let legatoFromBeat: number | undefined;
              if (n.hammerPullOrigin) {
                legato =
                  n.fret >= n.hammerPullOrigin.fret ? "hammer" : "pull";
                legatoFromBeat =
                  n.hammerPullOrigin.beat.absolutePlaybackStart / TICKS_PER_BEAT;
              }

              const { hasBend, bendType, bendPoints, tiedDurationBeats } =
                extractNoteBendAndTie(n, beatDuration);

              notes.push({
                id: `t${track.index}-n${noteCounter++}`,
                measureIndex: barIdx,
                startBeat: beatStart,
                durationBeats: beatDuration,
                tiedDurationBeats,
                stringIndex,
                stringKey: n.isStringed ? `${part.index}:${n.string}` : null,
                fret,
                midi,
                isDead: Boolean(n.isDead),
                isGhost: Boolean(n.isGhost),
                isHarmonic: n.harmonicType !== 0,
                isPalmMuted: Boolean(n.isPalmMute),
                isTiedContinuation: Boolean(n.isTieDestination),
                legato,
                legatoFromBeat,
                slideOut: mapSlideOut(n.slideOutType),
                hasBend,
                bendType,
                bendPoints,
                hasVibrato: n.vibrato !== 0 || beat.vibrato !== 0,
                slideSemitones: n.slideTarget ? n.slideTarget.realValue - midi : undefined,
                staccato: n.isStaccato,
                letRing: n.isLetRing,
                brushDelayBeats: brushed.length > 1
                  ? beat.brushDuration / TICKS_PER_BEAT * Math.max(0, brushed.indexOf(n)) / (brushed.length - 1)
                  : undefined,
                velocity: velocityFromDynamic(n.dynamics),
              });
            }
          }
        }
      }
    }

    notes.sort(
      (a, b) => a.startBeat - b.startBeat || a.stringIndex - b.stringIndex
    );
    chords.sort((a, b) => a.beat - b.beat);

    tracks.push({
      index: track.index,
      name: track.name?.trim() || `Track ${track.index + 1}`,
      isPercussion,
      program: track.playbackInfo.program,
      hasStrings: Boolean(staff.stringTuning?.tunings.length),
      tuningMidi: rawTuning,
      tuningNames,
      capo,
      notes,
      chords,
    });
  }

  return {
    title: score.title?.trim() || (fileName ? fileName.replace(/\.[^/.]+$/, "") : "Untitled"),
    artist: score.artist?.trim() || "Unknown Artist",
    album: score.album?.trim() || undefined,
    sourceFormat: detectFormat(fileName),
    fileName,
    initialBpm,
    totalBeats,
    measures,
    tracks,
  };
}

export async function parseTabBytes(
  bytes: Uint8Array,
  fileName?: string
): Promise<TabSong> {
  const ext = fileName?.split(".").pop()?.toLowerCase() ?? "";

  // If it's clearly a plain ASCII tab (.txt / .tab), try ASCII parser first (unless it's AlphaTex)
  if (ext === "txt" || ext === "tab") {
    const text = new TextDecoder("utf-8").decode(bytes);
    try {
      return parseAsciiTab(text, fileName);
    } catch {
      // Fall through to alphaTab (might be AlphaTex)
    }
  }

  try {
    const alphaTab = await loadAlphaTab();
    const settings = new alphaTab.Settings();
    const score = alphaTab.importer.ScoreLoader.loadScoreFromBytes(
      bytes,
      settings
    );
    return normalizeAlphaTabScore(score, fileName);
  } catch (err) {
    // Fallback: try ASCII tab parser in case someone dropped an extensionless text tab
    try {
      const text = new TextDecoder("utf-8").decode(bytes);
      return parseAsciiTab(text, fileName);
    } catch {
      const message =
        err instanceof Error ? err.message : "Unsupported tab file format.";
      throw new Error(`Unable to parse "${fileName || "file"}": ${message}`);
    }
  }
}

export async function parseTabFile(file: File): Promise<TabSong> {
  const buffer = await file.arrayBuffer();
  return parseTabBytes(new Uint8Array(buffer), file.name);
}

/**
 * Returns the index of the best default guitar (non-percussion) track.
 */
export function pickDefaultTrackIndex(song: TabSong): number {
  const guitar = song.tracks.findIndex(t => isGuitar(instrumentFor(t)) && t.notes.length > 0);
  if (guitar !== -1) return guitar;

  const sixString = song.tracks.findIndex(
    (t) => !t.isPercussion && t.tuningMidi.length === 6 && t.notes.length > 0
  );
  if (sixString !== -1) return sixString;

  const anyPitched = song.tracks.findIndex(
    (t) => !t.isPercussion && t.notes.length > 0
  );
  if (anyPitched !== -1) return anyPitched;

  return 0;
}
