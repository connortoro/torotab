import { TabMeasure, TabNote, TabSong, TabTrack } from "./types";

export interface MeasureAnchor {
  beat: number;
  x: number;
}

export interface ChordRoll {
  beat: number;
  fromString: number;
  toString: number;
  /** Distance left of the onset, before applying the measure's font scale. */
  offset: number;
  source: "brush" | "written";
}

export interface MeasureLayout {
  rolls: ChordRoll[];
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
  note: TabNote;
  stringIndex: number;
  halfWidth: number;
  rightExtra: number;
  hasBend: boolean;
  hasLegatoIn: boolean;
}

interface OnsetColumn {
  beat: number;
  maxHalfWidth: number;
  notes: ColumnNote[];
}

interface ClearanceEdge {
  from: number;
  to: number;
  minPx: number;
}

interface MeasureMetric {
  rolls: ChordRoll[];
  inset: number;
  measure: TabMeasure;
  duration: number;
  columns: OnsetColumn[];
  hardEdges: ClearanceEdge[];
  hardContentW: number;
  hardMinPxPerBeat: number;
  comfortablePxPerBeat: number;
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
const COMFORT_COL_GAP_PX = 10;
const COMFORT_NOTE_GAP_PX = 9;
const COMFORT_LEGATO_GAP_PX = 11;
// Consecutive cross-string hits closer than this read as a rolled chord rather than separate columns.
const ROLL_DT_THRESHOLD = 0.18;
const LEADING_REST_MIN_PX = 4;
const BEAT_TICK_EPSILON_PX = 0.01;
const MIN_FONT_SCALE = 0.62;

function compareEdges(a: ClearanceEdge, b: ClearanceEdge): number {
  return a.from - b.from || a.to - b.to;
}

function solveMinSpan(
  nodeCount: number,
  edges: ClearanceEdge[],
  initialOffset: number
): number {
  const lo = new Array<number>(nodeCount).fill(initialOffset);
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    const next = lo[e.from] + e.minPx;
    if (next > lo[e.to]) lo[e.to] = next;
  }
  return lo[nodeCount - 1];
}

// Prefer the stroke encoded by Guitar Pro. Some arrangements spell out the
// sweep as individual short notes instead. Never change their playback times.
function findRolls(columns: OnsetColumn[]): ChordRoll[] {
  const rolls: ChordRoll[] = [];
  const single = (column: OnsetColumn) => {
    if (column.notes.length !== 1) return;
    const { note } = column.notes[0];
    if (note.isDead || note.isTiedContinuation || note.legato || note.slideOut || note.hasBend) return;
    return note;
  };

  for (let i = 0; i < columns.length; i++) {
    const col = columns[i];
    const offset = col.maxHalfWidth + 7.5;
    if (col.notes.length > 1) {
      const marked = col.notes.filter(({ note }) =>
        !note.isTiedContinuation && note.brushDelayBeats !== undefined
      ).sort((a, b) => a.note.brushDelayBeats! - b.note.brushDelayBeats!);
      if (marked.length < 2) continue;
      const first = marked[0], last = marked[marked.length - 1];
      if (first.stringIndex !== last.stringIndex && first.note.brushDelayBeats !== last.note.brushDelayBeats) {
        rolls.push({ beat: col.beat, fromString: first.stringIndex, toString: last.stringIndex, offset, source: "brush" });
      }
      continue;
    }

    // Require a continuous, one-way run across at least three strings,
    // resolving onto a longer note. Allow a skipped string after the bass.
    const first = single(col);
    if (!first || first.durationBeats >= ROLL_DT_THRESHOLD) continue;
    let last = first;
    let j = i;
    while (j + 1 < columns.length && last.durationBeats < ROLL_DT_THRESHOLD) {
      const next = single(columns[j + 1]);
      if (!next || next.startBeat - first.startBeat > 0.375 + ONSET_EPSILON ||
          Math.abs(next.startBeat - last.startBeat - last.durationBeats) > ONSET_EPSILON) break;
      const step = next.stringIndex - last.stringIndex;
      if (!step || Math.abs(step) > (j === i ? 2 : 1) ||
          step * (last.stringIndex - first.stringIndex) < 0) break;
      last = next;
      j++;
    }
    if (j - i >= 2 && last.durationBeats >= ROLL_DT_THRESHOLD) {
      rolls.push({ beat: col.beat, fromString: first.stringIndex, toString: last.stringIndex, offset, source: "written" });
      i = j;
    }
  }
  return rolls;
}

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
      note: n,
      stringIndex: n.stringIndex,
      halfWidth,
      rightExtra,
      hasBend,
      hasLegatoIn: Boolean(n.legato),
    };

    const last = columns[columns.length - 1];
    if (last && Math.abs(beat - last.beat) <= ONSET_EPSILON) {
      last.notes.push(colNote);
      if (halfWidth > last.maxHalfWidth) last.maxHalfWidth = halfWidth;
    } else {
      columns.push({
        beat,
        maxHalfWidth: halfWidth,
        notes: [colNote],
      });
    }
  }

  const rolls = findRolls(columns);
  const rollAt = new Map(rolls.map(roll => [roll.beat, roll]));
  const inset = BAR_INSET + (columns.length && rollAt.has(columns[0].beat) ? 9 : 0);

  // Build two clearance DAGs over nodes 0..k-1 (columns) and k (closing barline):
  // - hardEdges: exact non-overlapping minimums so notes, slides, and bends never collide
  // - comfortEdges: comfortable horizontal breathing room so busy 16th-note bars don't cramp
  const k = columns.length;
  const hardEdges: ClearanceEdge[] = [];
  const comfortEdges: ClearanceEdge[] = [];

  for (let i = 0; i < k - 1; i++) {
    const dt = columns[i + 1].beat - columns[i].beat;
    hardEdges.push({ from: i, to: i + 1, minPx: CROSS_STRING_MIN_PX });
    const comfortGap =
      dt >= ROLL_DT_THRESHOLD
        ? columns[i].maxHalfWidth +
          columns[i + 1].maxHalfWidth +
          COMFORT_COL_GAP_PX
        : CROSS_STRING_MIN_PX + 2;
    comfortEdges.push({ from: i, to: i + 1, minPx: comfortGap });
  }

  // Enforce full horizontal clearance between consecutive hits on the same
  // string (even across interleaved cross-string notes) and above bends.
  const lastOnString = new Map<
    number,
    {
      idx: number;
      beat: number;
      halfWidth: number;
      rightExtra: number;
      hasBend: boolean;
    }
  >();

  for (let i = 0; i < k; i++) {
    const col = columns[i];
    const roll = rollAt.get(col.beat);
    if (roll) {
      // The wave crosses even skipped strings. Keep earlier frets and
      // technique marks out of its path, including those on other strings.
      for (const prev of lastOnString.values()) {
        const minPx = prev.halfWidth + prev.rightExtra + roll.offset + 7;
        hardEdges.push({ from: prev.idx, to: i, minPx });
        comfortEdges.push({ from: prev.idx, to: i, minPx: minPx + 3 });
      }
    }

    for (let j = 0; j < col.notes.length; j++) {
      const note = col.notes[j];

      const prevSame = lastOnString.get(note.stringIndex);
      if (prevSame && col.beat - prevSame.beat > ONSET_EPSILON) {
        const base = prevSame.halfWidth + prevSame.rightExtra + note.halfWidth;
        hardEdges.push({
          from: prevSame.idx,
          to: i,
          minPx: base + (note.hasLegatoIn ? LEGATO_MIN_GAP_PX : NOTE_GAP_PX),
        });
        comfortEdges.push({
          from: prevSame.idx,
          to: i,
          minPx:
            base +
            (note.hasLegatoIn ? COMFORT_LEGATO_GAP_PX : COMFORT_NOTE_GAP_PX),
        });
      }

      // A bend arrow rises into the string directly above it
      const prevBelow = lastOnString.get(note.stringIndex + 1);
      if (
        prevBelow &&
        prevBelow.hasBend &&
        col.beat - prevBelow.beat > ONSET_EPSILON
      ) {
        const hardMin =
          prevBelow.halfWidth +
          prevBelow.rightExtra +
          note.halfWidth +
          NOTE_GAP_PX;
        hardEdges.push({ from: prevBelow.idx, to: i, minPx: hardMin });
        comfortEdges.push({ from: prevBelow.idx, to: i, minPx: hardMin + 5 });
      }
    }

    for (let j = 0; j < col.notes.length; j++) {
      const note = col.notes[j];
      const existing = lastOnString.get(note.stringIndex);
      if (existing && existing.idx === i) {
        existing.halfWidth = Math.max(existing.halfWidth, note.halfWidth);
        existing.rightExtra = Math.max(existing.rightExtra, note.rightExtra);
        existing.hasBend = existing.hasBend || note.hasBend;
      } else {
        lastOnString.set(note.stringIndex, {
          idx: i,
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
    hardEdges.push({
      from: prev.idx,
      to: k,
      minPx: prev.halfWidth + prev.rightExtra + 9,
    });
    comfortEdges.push({
      from: prev.idx,
      to: k,
      minPx: prev.halfWidth + prev.rightExtra + 13,
    });
  }

  hardEdges.sort(compareEdges);
  comfortEdges.sort(compareEdges);

  const hasLeadingRest = k > 0 && columns[0].beat - mStart > ONSET_EPSILON;
  const leadingPad = hasLeadingRest ? LEADING_REST_MIN_PX : 0;

  // Keep short pickups and rests wide enough for the measure label.
  const hardContentW = Math.max(
    96 - inset,
    k > 0 ? solveMinSpan(k + 1, hardEdges, leadingPad) : 0
  );
  const comfortContentW = Math.max(
    duration * PREFERRED_PX_PER_BEAT,
    k > 0 ? solveMinSpan(k + 1, comfortEdges, leadingPad) : 0
  );

  return {
    measure,
    rolls,
    inset,
    duration,
    columns,
    hardEdges,
    hardContentW,
    hardMinPxPerBeat: hardContentW / duration,
    comfortablePxPerBeat: comfortContentW / duration,
  };
}

function finalizeMeasureLayout(
  metric: MeasureMetric,
  xStart: number,
  allocWidth: number,
  fontScale: number
): MeasureLayout {
  const m = metric.measure;
  const mStart = m.startBeat;
  const duration = metric.duration;
  const mEnd = mStart + duration;
  const xEnd = xStart + allocWidth;
  const scaledLeftPad = metric.inset * fontScale;
  const contentStart = Math.min(xEnd, xStart + scaledLeftPad);
  const contentW = Math.max(0, xEnd - contentStart);

  const { columns, hardEdges } = metric;
  const k = columns.length;

  // Prefer strictly linear beat-to-X whenever all clearances already hold.
  if (k === 0 || contentW <= ONSET_EPSILON) {
    return {
      measure: m,
      rolls: metric.rolls,
      xStart,
      xEnd,
      width: allocWidth,
      anchors: [
        { beat: mStart, x: contentStart },
        { beat: mEnd, x: xEnd },
      ],
      fontScale,
    };
  }

  let linearOk = true;
  for (let i = 0; i < hardEdges.length; i++) {
    const e = hardEdges[i];
    const bFrom = columns[e.from].beat;
    const bTo = e.to === k ? mEnd : columns[e.to].beat;
    const linearDx = ((bTo - bFrom) / duration) * contentW;
    if (linearDx < e.minPx * fontScale - 1e-6) {
      linearOk = false;
      break;
    }
  }

  if (linearOk) {
    return {
      measure: m,
      rolls: metric.rolls,
      xStart,
      xEnd,
      width: allocWidth,
      anchors: [
        { beat: mStart, x: contentStart },
        { beat: mEnd, x: xEnd },
      ],
      fontScale,
    };
  }

  // Only locally nudge fast ornaments / tight articulations while keeping
  // unconstrained notes and unoccupied integer beat ticks on the linear grid.
  const nodes: { beat: number; colIdx: number }[] = [];
  const colNodeIdx = new Array<number>(k);
  const firstBeatTick = Math.floor(mStart) + 1;
  const lastBeatTick = Math.ceil(mEnd) - 1;
  let nextTick = firstBeatTick;

  for (let i = 0; i < k; i++) {
    const colBeat = columns[i].beat;
    while (nextTick <= lastBeatTick && nextTick < colBeat - ONSET_EPSILON) {
      if (nextTick > mStart + ONSET_EPSILON && nextTick < mEnd - ONSET_EPSILON) {
        nodes.push({ beat: nextTick, colIdx: -1 });
      }
      nextTick++;
    }
    if (nextTick <= lastBeatTick && Math.abs(nextTick - colBeat) <= ONSET_EPSILON) {
      nextTick++;
    }
    colNodeIdx[i] = nodes.length;
    nodes.push({ beat: colBeat, colIdx: i });
  }
  while (nextTick <= lastBeatTick) {
    if (nextTick > mStart + ONSET_EPSILON && nextTick < mEnd - ONSET_EPSILON) {
      nodes.push({ beat: nextTick, colIdx: -1 });
    }
    nextTick++;
  }

  const endNodeIdx = nodes.length;
  nodes.push({ beat: mEnd, colIdx: -1 });
  const nodeCount = nodes.length;

  const edges: ClearanceEdge[] = [];
  for (let i = 0; i < hardEdges.length; i++) {
    const e = hardEdges[i];
    edges.push({
      from: colNodeIdx[e.from],
      to: e.to === k ? endNodeIdx : colNodeIdx[e.to],
      minPx: e.minPx * fontScale,
    });
  }
  for (let i = 0; i < nodeCount - 1; i++) {
    edges.push({ from: i, to: i + 1, minPx: BEAT_TICK_EPSILON_PX });
  }
  edges.sort(compareEdges);

  const hasLeadingRest = nodes[0].beat - mStart > ONSET_EPSILON;
  let leadingPad = hasLeadingRest
    ? Math.min(LEADING_REST_MIN_PX * fontScale, contentW * 0.25)
    : 0;

  let lo = new Array<number>(nodeCount).fill(leadingPad);
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    const next = lo[e.from] + e.minPx;
    if (next > lo[e.to]) lo[e.to] = next;
  }

  // If a single bar hit MIN_FONT_SCALE on an ultra-narrow viewport, compress proportionally
  // so every anchor still stays strictly monotonic inside [contentStart, xEnd].
  if (lo[endNodeIdx] > contentW && lo[endNodeIdx] > ONSET_EPSILON) {
    const compress = contentW / lo[endNodeIdx];
    leadingPad *= compress;
    for (let i = 0; i < edges.length; i++) {
      edges[i].minPx *= compress;
    }
    lo = new Array<number>(nodeCount).fill(leadingPad);
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      const next = lo[e.from] + e.minPx;
      if (next > lo[e.to]) lo[e.to] = next;
    }
  }

  // Latest feasible positions (backward topological pass from contentW)
  const hi = new Array<number>(nodeCount).fill(contentW);
  for (let i = edges.length - 1; i >= 0; i--) {
    const e = edges[i];
    const prev = hi[e.to] - e.minPx;
    if (prev < hi[e.from]) hi[e.from] = prev;
  }

  // Forward projection from ideal linear targets, then clamp to hi[]
  const fwd = new Array<number>(nodeCount);
  for (let i = 0; i < nodeCount; i++) {
    const linearX = ((nodes[i].beat - mStart) / duration) * contentW;
    fwd[i] = Math.max(linearX, lo[i]);
  }
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    const next = fwd[e.from] + e.minPx;
    if (next > fwd[e.to]) fwd[e.to] = next;
  }

  const anchors: MeasureAnchor[] = [];
  if (hasLeadingRest) {
    anchors.push({ beat: mStart, x: contentStart });
  }
  for (let i = 0; i < nodeCount; i++) {
    const x =
      i === endNodeIdx ? xEnd : contentStart + Math.min(fwd[i], hi[i]);
    anchors.push({ beat: nodes[i].beat, x });
  }

  return {
    measure: m,
    rolls: metric.rolls,
    xStart,
    xEnd,
    width: allocWidth,
    anchors,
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
 * Uses a song-level comfortable beat scale so measure widths stay consistent across
 * rows, wrapping only when a section is genuinely denser, and locally nudging isolated
 * micro-ornaments instead of inflating an entire bar to full screen width.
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

  // Pick a song-wide comfortable beat scale (75th percentile) so ordinary density
  // ripples don't cause rows to bounce between 1, 2, 3, and 4 bars per row.
  const sortedComfortable = metrics
    .map((m) => m.comfortablePxPerBeat)
    .sort((a, b) => a - b);
  const songTargetPxPerBeat =
    sortedComfortable[
      Math.min(
        sortedComfortable.length - 1,
        Math.floor(sortedComfortable.length * 0.75)
      )
    ] ?? PREFERRED_PX_PER_BEAT;

  const rows: SheetRowLayout[] = [];
  let previousPxPerBeat: number | undefined;
  let start = 0;
  while (start < metrics.length) {
    let end = start;
    let beats = 0;
    let insets = 0;
    let rowHardMinPxPerBeat = 0;
    let rowComfortablePxPerBeat = 0;
    while (end < metrics.length && end - start < maxPerRow) {
      const next = metrics[end];
      const nextHard = Math.max(rowHardMinPxPerBeat, next.hardMinPxPerBeat);
      const nextComfortable = Math.max(
        rowComfortablePxPerBeat,
        next.comfortablePxPerBeat
      );
      const nextBeats = beats + next.duration;
      const targetPxPerBeat = Math.max(
        songTargetPxPerBeat,
        nextHard,
        nextComfortable * 0.92
      );
      const needed = insets + next.inset + nextBeats * targetPxPerBeat;
      if (end > start && needed > safeLaneWidth) break;
      beats = nextBeats;
      insets += next.inset;
      rowHardMinPxPerBeat = nextHard;
      rowComfortablePxPerBeat = nextComfortable;
      end++;
    }

    const count = end - start;
    // Only shrink glyphs for a single bar that cannot fit at full size.
    const fontScale = Math.max(
      MIN_FONT_SCALE,
      Math.min(1, safeLaneWidth / (insets + beats * rowHardMinPxPerBeat))
    );
    let pxPerBeat = (safeLaneWidth - insets * fontScale) / beats;
    if (end === metrics.length && count < maxPerRow) {
      // Keep a partial last line on the preceding grid when space allows.
      const reference =
        previousPxPerBeat ??
        (safeLaneWidth / maxPerRow * count - insets) / beats;
      pxPerBeat = Math.min(
        pxPerBeat,
        Math.max(reference, songTargetPxPerBeat, rowHardMinPxPerBeat)
      );
    }
    previousPxPerBeat = pxPerBeat;

    const measures: MeasureLayout[] = [];
    let cursorX = laneLeft;
    for (let i = start; i < end; i++) {
      const metric = metrics[i];
      const width = metric.inset * fontScale + metric.duration * pxPerBeat;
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
