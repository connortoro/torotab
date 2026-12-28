import { TabMeasure, TabNote, TabSong, TabTrack } from "./types";

export interface MeasureAnchor {
  beat: number;
  x: number;
}

export interface MeasureLayout {
  measure: TabMeasure;
  xStart: number;
  xEnd: number;
  width: number;
  anchors: MeasureAnchor[];
  /** 1.0 normally; < 1.0 only if a single ultra-dense measure exceeds laneWidth */
  fontScale: number;
}

export interface SheetRowLayout {
  rowIndex: number;
  measures: MeasureLayout[];
  startBeat: number;
  endBeat: number;
  endX: number;
}

interface ColumnNote {
  stringIndex: number;
  halfWidth: number;
  rightExtra: number;
  hasBend: boolean;
  hasLegatoIn: boolean;
}

interface OnsetColumn {
  beat: number;
  notes: ColumnNote[];
}

interface MeasureMetric {
  measure: TabMeasure;
  duration: number;
  minPxPerBeat: number;
}

const ONSET_EPSILON = 1e-4;
const SINGLE_DIGIT_HALF_W = 9.5;
const TWO_DIGIT_HALF_W = 11.5;
const NOTE_GAP_PX = 4;
const LEGATO_MIN_GAP_PX = 6.5;
const CROSS_STRING_MIN_PX = 6;
const BEND_EXTRA_PX = 20;
const BEND_RELEASE_EXTRA_PX = 28;
const SLIDE_EXTRA_PX = 9;
// Reserve the same downbeat inset even for rests and single-digit frets.
const BAR_INSET = TWO_DIGIT_HALF_W + 7;
const PREFERRED_PX_PER_BEAT = 84;
const MIN_FONT_SCALE = 0.62;

function buildMeasureMetric(
  measure: TabMeasure,
  measureNotes: TabNote[]
): MeasureMetric {
  const mStart = measure.startBeat;
  const duration = Math.max(ONSET_EPSILON, measure.durationBeats);
  const mEnd = mStart + duration;

  // Group simultaneous notes (chords) into onset columns
  const columns: OnsetColumn[] = [];
  for (let i = 0; i < measureNotes.length; i++) {
    const n = measureNotes[i];
    if (n.isTiedContinuation && !n.hasBend && !n.slideOut) continue;
    const beat = Math.max(mStart, Math.min(mEnd - ONSET_EPSILON, n.startBeat));
    const isTwoDigit = !n.isDead && n.fret >= 10;
    const halfWidth = isTwoDigit ? TWO_DIGIT_HALF_W : SINGLE_DIGIT_HALF_W;
    const hasBend = Boolean(n.hasBend && !n.isDead);
    let rightExtra = 0;
    if (hasBend) {
      const needsReleaseRoom =
        n.bendType === "bendRelease" || n.bendType === "prebendRelease";
      rightExtra = Math.max(
        rightExtra,
        needsReleaseRoom ? BEND_RELEASE_EXTRA_PX : BEND_EXTRA_PX
      );
    }
    if (n.slideOut && !n.isDead) {
      rightExtra = Math.max(rightExtra, SLIDE_EXTRA_PX);
    }

    const colNote: ColumnNote = {
      stringIndex: n.stringIndex,
      halfWidth,
      rightExtra,
      hasBend,
      hasLegatoIn: Boolean(n.legato),
    };

    const last = columns[columns.length - 1];
    if (last && Math.abs(beat - last.beat) <= ONSET_EPSILON) {
      last.notes.push(colNote);
    } else {
      columns.push({
        beat,
        notes: [colNote],
      });
    }
  }

  // Determine the constant px/beat needed so every note and articulation
  // clears its neighbors without distorting musical time within the bar.
  // Keep short pickups and rests wide enough for the measure label.
  let requiredPxPerBeat = (96 - BAR_INSET) / duration;
  const requireSpan = (dtBeats: number, minPx: number) => {
    if (dtBeats > ONSET_EPSILON && minPx > 0) {
      const needed = minPx / dtBeats;
      if (needed > requiredPxPerBeat) {
        requiredPxPerBeat = needed;
      }
    }
  };

  // Consecutive onsets on different strings only need a slight diagonal
  // stagger so rolled chords stay tight and immediately readable as a strum.
  for (let i = 0; i < columns.length - 1; i++) {
    requireSpan(columns[i + 1].beat - columns[i].beat, CROSS_STRING_MIN_PX);
  }

  // Enforce full horizontal clearance between consecutive hits on the same
  // string (even across interleaved cross-string notes) and above bends.
  const lastOnString = new Map<
    number,
    { beat: number; halfWidth: number; rightExtra: number; hasBend: boolean }
  >();

  for (let i = 0; i < columns.length; i++) {
    const col = columns[i];

    for (let j = 0; j < col.notes.length; j++) {
      const note = col.notes[j];

      const prevSame = lastOnString.get(note.stringIndex);
      if (prevSame && col.beat - prevSame.beat > ONSET_EPSILON) {
        const gap = note.hasLegatoIn ? LEGATO_MIN_GAP_PX : NOTE_GAP_PX;
        requireSpan(
          col.beat - prevSame.beat,
          prevSame.halfWidth + prevSame.rightExtra + note.halfWidth + gap
        );
      }

      // A bend arrow rises into the string directly above it
      const prevBelow = lastOnString.get(note.stringIndex + 1);
      if (
        prevBelow &&
        prevBelow.hasBend &&
        col.beat - prevBelow.beat > ONSET_EPSILON
      ) {
        requireSpan(
          col.beat - prevBelow.beat,
          prevBelow.halfWidth +
            prevBelow.rightExtra +
            note.halfWidth +
            NOTE_GAP_PX
        );
      }
    }

    for (let j = 0; j < col.notes.length; j++) {
      const note = col.notes[j];
      const existing = lastOnString.get(note.stringIndex);
      if (existing && Math.abs(existing.beat - col.beat) <= ONSET_EPSILON) {
        existing.halfWidth = Math.max(existing.halfWidth, note.halfWidth);
        existing.rightExtra = Math.max(existing.rightExtra, note.rightExtra);
        existing.hasBend = existing.hasBend || note.hasBend;
      } else {
        lastOnString.set(note.stringIndex, {
          beat: col.beat,
          halfWidth: note.halfWidth,
          rightExtra: note.rightExtra,
          hasBend: note.hasBend,
        });
      }
    }
  }

  // Keep every trailing note and bend/slide clear of the closing barline
  for (const prev of lastOnString.values()) {
    requireSpan(mEnd - prev.beat, prev.halfWidth + prev.rightExtra + 9);
  }

  return {
    measure,
    duration,
    minPxPerBeat: requiredPxPerBeat,
  };
}

function finalizeMeasureLayout(
  metric: MeasureMetric,
  xStart: number,
  allocWidth: number,
  fontScale: number
): MeasureLayout {
  const m = metric.measure;
  const xEnd = xStart + allocWidth;
  const scaledLeftPad = BAR_INSET * fontScale;
  const contentStart = Math.min(xEnd, xStart + scaledLeftPad);

  return {
    measure: m,
    xStart,
    xEnd,
    width: allocWidth,
    anchors: [
      { beat: m.startBeat, x: contentStart },
      { beat: m.startBeat + m.durationBeats, x: xEnd },
    ],
    fontScale,
  };
}

/** Index attacks once, carrying their sustain lines across row breaks. */
export function sheetNotesByRow(rows: SheetRowLayout[], notes: TabNote[]): TabNote[][] {
  const result: TabNote[][] = rows.map(() => []);
  let row = 0;
  for (const note of notes) {
    if (note.isTiedContinuation && !note.hasBend && !note.slideOut) continue;
    while (row < rows.length && note.startBeat >= rows[row].endBeat - ONSET_EPSILON) row++;
    if (row === rows.length) break;
    result[row].push(note);
    if (note.tiedDurationBeats) {
      const end = note.startBeat + note.tiedDurationBeats;
      for (let i = row + 1; i < rows.length && rows[i].startBeat < end - ONSET_EPSILON; i++) {
        result[i].push(note);
      }
    }
  }
  return result;
}

/**
 * Computes time-proportional, non-overlapping row & measure layouts for a track.
 * Each row shares one beat scale. If a fast passage needs more space,
 * wrap the row before it can compress the surrounding bars.
 */
export function buildSheetLayout(
  song: TabSong,
  track: TabTrack,
  laneLeft: number,
  laneWidth: number,
  maxMeasuresPerRow: number
): SheetRowLayout[] {
  const maxPerRow = Math.max(1, maxMeasuresPerRow);
  const safeLaneWidth = Math.max(200, laneWidth);

  // Bucket track notes by measureIndex
  const notesByMeasure: TabNote[][] = Array.from(
    { length: song.measures.length },
    () => []
  );
  for (let i = 0; i < track.notes.length; i++) {
    const n = track.notes[i];
    if (n.measureIndex >= 0 && n.measureIndex < notesByMeasure.length) {
      notesByMeasure[n.measureIndex].push(n);
    }
  }

  const metrics: MeasureMetric[] = song.measures.map((m, idx) =>
    buildMeasureMetric(m, notesByMeasure[idx])
  );

  const rows: SheetRowLayout[] = [];
  let previousPxPerBeat: number | undefined;
  let start = 0;
  while (start < metrics.length) {
    let end = start;
    let beats = 0;
    let minPxPerBeat = 0;
    while (end < metrics.length && end - start < maxPerRow) {
      const next = metrics[end];
      const nextMin = Math.max(minPxPerBeat, next.minPxPerBeat);
      const nextBeats = beats + next.duration;
      const needed =
        (end - start + 1) * BAR_INSET +
        nextBeats * Math.max(PREFERRED_PX_PER_BEAT, nextMin);
      if (end > start && needed > safeLaneWidth) break;
      beats = nextBeats;
      minPxPerBeat = nextMin;
      end++;
    }

    const count = end - start;
    const insets = count * BAR_INSET;
    // Only shrink glyphs for a single bar that cannot fit at full size.
    const fontScale = Math.max(
      MIN_FONT_SCALE,
      Math.min(1, safeLaneWidth / (insets + beats * minPxPerBeat))
    );
    let pxPerBeat = (safeLaneWidth - insets * fontScale) / beats;
    if (end === metrics.length && count < maxPerRow) {
      // Keep a partial last line on the preceding grid when space allows.
      const reference = previousPxPerBeat ??
        ((safeLaneWidth / maxPerRow - BAR_INSET) * count) / beats;
      pxPerBeat = Math.min(
        pxPerBeat,
        Math.max(reference, PREFERRED_PX_PER_BEAT, minPxPerBeat)
      );
    }
    previousPxPerBeat = pxPerBeat;

    const measures: MeasureLayout[] = [];
    let cursorX = laneLeft;
    for (let i = start; i < end; i++) {
      const metric = metrics[i];
      const width = BAR_INSET * fontScale + metric.duration * pxPerBeat;
      const ml = finalizeMeasureLayout(metric, cursorX, width, fontScale);
      measures.push(ml);
      cursorX = ml.xEnd;
    }
    start = end;

    const firstM = measures[0].measure;
    const lastM = measures[measures.length - 1].measure;

    rows.push({
      rowIndex: rows.length,
      measures,
      startBeat: firstM.startBeat,
      endBeat: lastM.startBeat + lastM.durationBeats,
      endX: cursorX,
    });
  }

  return rows;
}

/**
 * Maps a musical beat within a row to its exact horizontal X coordinate
 * via piecewise-linear interpolation between onset anchors.
 */
export function rowBeatToX(row: SheetRowLayout, beat: number): number {
  const measures = row.measures;
  if (measures.length === 0) return 0;

  if (beat <= row.startBeat) {
    return measures[0].anchors[0].x;
  }
  if (beat >= row.endBeat) {
    return row.endX;
  }

  // Find measure containing beat
  let ml = measures[measures.length - 1];
  for (let i = 0; i < measures.length; i++) {
    const m = measures[i].measure;
    if (beat < m.startBeat + m.durationBeats - 1e-7) {
      ml = measures[i];
      break;
    }
  }

  const anchors = ml.anchors;
  if (beat <= anchors[0].beat) return anchors[0].x;
  const lastIdx = anchors.length - 1;
  if (beat >= anchors[lastIdx].beat) return anchors[lastIdx].x;

  // Binary search segment [lo, lo + 1]
  let lo = 0;
  let hi = lastIdx - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (anchors[mid].beat <= beat) lo = mid;
    else hi = mid - 1;
  }

  const a0 = anchors[lo];
  const a1 = anchors[lo + 1];
  const span = a1.beat - a0.beat;
  const t = span > 1e-9 ? (beat - a0.beat) / span : 0;
  return a0.x + t * (a1.x - a0.x);
}

/**
 * Inverse of rowBeatToX: maps a horizontal X coordinate in a row back to
 * the exact musical beat for click/drag seeking.
 */
export function rowXToBeat(row: SheetRowLayout, x: number): number {
  const measures = row.measures;
  if (measures.length === 0) return row.startBeat;

  if (x <= measures[0].anchors[0].x) {
    return row.startBeat;
  }
  if (x >= row.endX) {
    return row.endBeat;
  }

  // Find measure containing x
  let ml = measures[measures.length - 1];
  for (let i = 0; i < measures.length; i++) {
    if (x <= measures[i].xEnd) {
      ml = measures[i];
      break;
    }
  }

  const anchors = ml.anchors;
  if (x <= anchors[0].x) return anchors[0].beat;
  const lastIdx = anchors.length - 1;
  if (x >= anchors[lastIdx].x) return anchors[lastIdx].beat;

  // Binary search segment [lo, lo + 1]
  let lo = 0;
  let hi = lastIdx - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (anchors[mid].x <= x) lo = mid;
    else hi = mid - 1;
  }

  const a0 = anchors[lo];
  const a1 = anchors[lo + 1];
  const span = a1.x - a0.x;
  const t = span > 1e-9 ? (x - a0.x) / span : 0;
  return a0.beat + t * (a1.beat - a0.beat);
}

/**
 * Finds the MeasureLayout fontScale for a given measureIndex inside a row.
 */
export function getMeasureFontScale(
  row: SheetRowLayout,
  measureIndex: number
): number {
  for (let i = 0; i < row.measures.length; i++) {
    if (row.measures[i].measure.index === measureIndex) {
      return row.measures[i].fontScale;
    }
  }
  return 1.0;
}
