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

interface OnsetColumn {
  beat: number;
  halfWidth: number;
  rightExtra: number;
  hasLegatoIn: boolean;
}

interface MeasureSegmentSpec {
  startBeat: number;
  endBeat: number;
  minWidth: number;
  idealWidth: number;
}

interface MeasureMetric {
  measure: TabMeasure;
  leftPad: number;
  segments: MeasureSegmentSpec[];
  minWidth: number;
  idealWidth: number;
  packWidth: number;
}

const ONSET_EPSILON = 1e-4;
const SINGLE_DIGIT_HALF_W = 9.5;
const TWO_DIGIT_HALF_W = 11.5;
const NOTE_GAP_PX = 5;
const LEGATO_MIN_GAP_PX = 7;
const BEND_EXTRA_PX = 20;
const BEND_RELEASE_EXTRA_PX = 28;
const SLIDE_EXTRA_PX = 9;
const MIN_FONT_SCALE = 0.62;

/**
 * Computes the comfortable musical width for a rhythmic interval (in beats)
 * using a sublinear engraving curve so longer durations still read as wider
 * than short subdivisions without wasting space.
 */
function musicalDurationWidth(durationBeats: number): number {
  const dt = Math.max(0.03125, durationBeats);
  return 12 + 46 * Math.pow(dt, 0.58);
}

function buildMeasureMetric(
  measure: TabMeasure,
  measureNotes: TabNote[]
): MeasureMetric {
  const mStart = measure.startBeat;
  const mEnd = measure.startBeat + measure.durationBeats;

  // Group simultaneous notes (chords) into onset columns
  const columns: OnsetColumn[] = [];
  for (let i = 0; i < measureNotes.length; i++) {
    const n = measureNotes[i];
    const beat = Math.max(mStart, Math.min(mEnd - ONSET_EPSILON, n.startBeat));
    const isTwoDigit = !n.isDead && n.fret >= 10;
    const halfWidth = isTwoDigit ? TWO_DIGIT_HALF_W : SINGLE_DIGIT_HALF_W;
    let rightExtra = 0;
    if (n.hasBend && !n.isDead) {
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
    const hasLegatoIn = Boolean(n.legato);

    const last = columns[columns.length - 1];
    if (last && Math.abs(beat - last.beat) <= ONSET_EPSILON) {
      last.halfWidth = Math.max(last.halfWidth, halfWidth);
      last.rightExtra = Math.max(last.rightExtra, rightExtra);
      last.hasLegatoIn = last.hasLegatoIn || hasLegatoIn;
    } else {
      columns.push({
        beat,
        halfWidth,
        rightExtra,
        hasLegatoIn,
      });
    }
  }

  // Empty (rest) measure
  if (columns.length === 0) {
    const minWidth = 76;
    const idealWidth = Math.max(96, 36 * measure.durationBeats);
    return {
      measure,
      leftPad: 0,
      segments: [
        {
          startBeat: mStart,
          endBeat: mEnd,
          minWidth,
          idealWidth,
        },
      ],
      minWidth,
      idealWidth,
      packWidth: minWidth + 0.35 * (idealWidth - minWidth),
    };
  }

  const firstCol = columns[0];
  const hasLeadingRest = firstCol.beat - mStart > ONSET_EPSILON;
  const leftPad = hasLeadingRest ? 12 : firstCol.halfWidth + 7;

  const segments: MeasureSegmentSpec[] = [];

  if (hasLeadingRest) {
    const dt = firstCol.beat - mStart;
    const minW = Math.max(18, firstCol.halfWidth + 8);
    const idealW = Math.max(minW, musicalDurationWidth(dt));
    segments.push({
      startBeat: mStart,
      endBeat: firstCol.beat,
      minWidth: minW,
      idealWidth: idealW,
    });
  }

  for (let i = 0; i < columns.length - 1; i++) {
    const colL = columns[i];
    const colR = columns[i + 1];
    const dt = Math.max(ONSET_EPSILON, colR.beat - colL.beat);
    const gap = colR.hasLegatoIn ? LEGATO_MIN_GAP_PX : NOTE_GAP_PX;
    const minW = colL.halfWidth + colL.rightExtra + colR.halfWidth + gap;
    const idealW = Math.max(minW, musicalDurationWidth(dt));
    segments.push({
      startBeat: colL.beat,
      endBeat: colR.beat,
      minWidth: minW,
      idealWidth: idealW,
    });
  }

  const lastCol = columns[columns.length - 1];
  const trailingDt = Math.max(ONSET_EPSILON, mEnd - lastCol.beat);
  const trailingMinW = lastCol.halfWidth + lastCol.rightExtra + 11;
  const trailingIdealW = Math.max(
    trailingMinW,
    musicalDurationWidth(trailingDt)
  );
  segments.push({
    startBeat: lastCol.beat,
    endBeat: mEnd,
    minWidth: trailingMinW,
    idealWidth: trailingIdealW,
  });

  let segMinSum = 0;
  let segIdealSum = 0;
  for (let i = 0; i < segments.length; i++) {
    segMinSum += segments[i].minWidth;
    segIdealSum += segments[i].idealWidth;
  }

  const minWidth = leftPad + segMinSum;
  const idealWidth = leftPad + segIdealSum;
  // Blend min and ideal for row-packing decisions so dense bars wrap
  // before feeling cramped, while normal bars still pack up to maxMeasuresPerRow.
  const packWidth = minWidth + 0.35 * (idealWidth - minWidth);

  return {
    measure,
    leftPad,
    segments,
    minWidth,
    idealWidth,
    packWidth,
  };
}

function finalizeMeasureLayout(
  metric: MeasureMetric,
  xStart: number,
  allocWidth: number,
  fontScale: number
): MeasureLayout {
  const scaledLeftPad = metric.leftPad * fontScale;
  const availSegW = Math.max(1, allocWidth - scaledLeftPad);
  const segs = metric.segments;

  let minSum = 0;
  for (let i = 0; i < segs.length; i++) {
    minSum += segs[i].minWidth;
  }

  const anchors: MeasureAnchor[] = [];
  let cursorX = xStart + scaledLeftPad;
  anchors.push({ beat: segs[0].startBeat, x: cursorX });

  if (availSegW >= minSum) {
    const extra = availSegW - minSum;
    let totalFlex = 0;
    const flexes = new Array<number>(segs.length);
    for (let i = 0; i < segs.length; i++) {
      const f =
        Math.max(4, segs[i].idealWidth - segs[i].minWidth) +
        0.15 * segs[i].idealWidth;
      flexes[i] = f;
      totalFlex += f;
    }

    for (let i = 0; i < segs.length; i++) {
      const segW =
        segs[i].minWidth +
        (totalFlex > 0 ? extra * (flexes[i] / totalFlex) : 0);
      cursorX += segW;
      anchors.push({ beat: segs[i].endBeat, x: cursorX });
    }
  } else {
    const ratio = minSum > 0 ? availSegW / minSum : 1;
    for (let i = 0; i < segs.length; i++) {
      cursorX += segs[i].minWidth * ratio;
      anchors.push({ beat: segs[i].endBeat, x: cursorX });
    }
  }

  // Pin final anchor cleanly to xStart + allocWidth to avoid floating-point drift
  const xEnd = xStart + allocWidth;
  anchors[anchors.length - 1].x = xEnd;

  return {
    measure: metric.measure,
    xStart,
    xEnd,
    width: allocWidth,
    anchors,
    fontScale,
  };
}

/**
 * Computes elastic, non-overlapping row & measure layouts for a track.
 * Dense measures automatically get more horizontal width (and fewer measures
 * per row when needed) so fret numbers and hammer-on/pull-off sequences never
 * overlap, while each measure provides a piecewise-linear beat <-> X mapping
 * so the playhead smoothly speeds up / slows down in exact sync with audio.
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

  // Greedily pack measures into rows without exceeding laneWidth
  const grouped: MeasureMetric[][] = [];
  let current: MeasureMetric[] = [];
  let currentPackSum = 0;
  let currentMinSum = 0;

  for (let i = 0; i < metrics.length; i++) {
    const m = metrics[i];
    if (current.length === 0) {
      current.push(m);
      currentPackSum = m.packWidth;
      currentMinSum = m.minWidth;
      continue;
    }

    const wouldExceedCount = current.length >= maxPerRow;
    const wouldExceedMin = currentMinSum + m.minWidth > safeLaneWidth;
    const wouldExceedPack = currentPackSum + m.packWidth > safeLaneWidth;

    if (wouldExceedCount || wouldExceedMin || wouldExceedPack) {
      grouped.push(current);
      current = [m];
      currentPackSum = m.packWidth;
      currentMinSum = m.minWidth;
    } else {
      current.push(m);
      currentPackSum += m.packWidth;
      currentMinSum += m.minWidth;
    }
  }
  if (current.length > 0) {
    grouped.push(current);
  }

  // Justify each row and build MeasureLayouts
  const rows: SheetRowLayout[] = [];
  for (let rIdx = 0; rIdx < grouped.length; rIdx++) {
    const rowMetrics = grouped[rIdx];
    const isLastRow = rIdx === grouped.length - 1;

    let minSum = 0;
    let idealSum = 0;
    for (let i = 0; i < rowMetrics.length; i++) {
      minSum += rowMetrics[i].minWidth;
      idealSum += rowMetrics[i].idealWidth;
    }

    // Avoid awkwardly stretching a sparse final row across the entire width
    let targetRowWidth = safeLaneWidth;
    if (isLastRow && rowMetrics.length < maxPerRow && idealSum < safeLaneWidth) {
      const proportionalFloor = safeLaneWidth * (rowMetrics.length / maxPerRow);
      targetRowWidth = Math.min(
        safeLaneWidth,
        Math.max(idealSum, proportionalFloor)
      );
    }

    const measures: MeasureLayout[] = [];
    let cursorX = laneLeft;

    if (targetRowWidth >= minSum) {
      const extra = targetRowWidth - minSum;
      let totalFlex = 0;
      const flexes = new Array<number>(rowMetrics.length);
      for (let i = 0; i < rowMetrics.length; i++) {
        const f =
          Math.max(12, rowMetrics[i].idealWidth - rowMetrics[i].minWidth) +
          0.2 * rowMetrics[i].idealWidth;
        flexes[i] = f;
        totalFlex += f;
      }

      for (let i = 0; i < rowMetrics.length; i++) {
        const allocW =
          rowMetrics[i].minWidth +
          (totalFlex > 0 ? extra * (flexes[i] / totalFlex) : 0);
        const ml = finalizeMeasureLayout(rowMetrics[i], cursorX, allocW, 1.0);
        measures.push(ml);
        cursorX = ml.xEnd;
      }
    } else {
      // Single ultra-dense measure on a narrow screen: gracefully scale font
      const scale = Math.max(MIN_FONT_SCALE, targetRowWidth / minSum);
      const ratio = targetRowWidth / minSum;
      for (let i = 0; i < rowMetrics.length; i++) {
        const allocW = rowMetrics[i].minWidth * ratio;
        const ml = finalizeMeasureLayout(rowMetrics[i], cursorX, allocW, scale);
        measures.push(ml);
        cursorX = ml.xEnd;
      }
    }

    const firstM = measures[0].measure;
    const lastM = measures[measures.length - 1].measure;

    rows.push({
      rowIndex: rIdx,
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
