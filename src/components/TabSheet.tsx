"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { TabPlaybackEngine } from "@/lib/audio/playbackEngine";
import {
  SheetRowLayout,
  buildSheetLayout,
  getMeasureFontScale,
  rowBeatToX,
  rowXToBeat,
} from "@/lib/tab/layout";
import { BendType, TabNote, TabSong, TabTrack } from "@/lib/tab/types";
import { TabTheme } from "@/lib/theme";

interface TabSheetProps {
  song: TabSong;
  track: TabTrack;
  engine: TabPlaybackEngine;
  isPlaying: boolean;
  measuresPerRow: number;
  theme: TabTheme;
  onSeek: (beat: number) => void;
  onPlayheadUpdate?: (beat: number, measureIndex: number) => void;
}

const GUTTER_WIDTH = 64;
const RIGHT_PADDING = 28;
const ROW_HEIGHT = 204;
const ROW_GAP = 16;
const ROW_STRIDE = ROW_HEIGHT + ROW_GAP;
const TOP_CANVAS_PAD = 12;
const BOTTOM_CANVAS_PAD = 24;

const ROW_HEADER_HEIGHT = 40;
const ROW_BOTTOM_PAD = 24;

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function getBendPeakSemitones(note: TabNote): number {
  if (note.bendPoints && note.bendPoints.length > 0) {
    let peak = 0;
    for (let i = 0; i < note.bendPoints.length; i++) {
      if (note.bendPoints[i].semitones > peak) {
        peak = note.bendPoints[i].semitones;
      }
    }
    if (peak > 0.05) return peak;
  }
  return 2;
}

function formatBendAmount(semitones: number): string {
  const quarterSteps = Math.max(1, Math.round(semitones * 2));
  switch (quarterSteps) {
    case 1:
      return "¼";
    case 2:
      return "½";
    case 3:
      return "¾";
    case 4:
      return "full";
    case 5:
      return "1¼";
    case 6:
      return "1½";
    case 7:
      return "1¾";
    case 8:
      return "2";
    default: {
      const steps = quarterSteps / 4;
      return Number.isInteger(steps) ? String(steps) : steps.toFixed(1);
    }
  }
}

function resolveVisualBendType(note: TabNote): BendType {
  if (note.bendType) return note.bendType;
  const pts = note.bendPoints;
  if (pts && pts.length >= 2) {
    const first = pts[0].semitones;
    const last = pts[pts.length - 1].semitones;
    const peak = getBendPeakSemitones(note);
    if (first > 0.05) {
      return last < first - 0.05 ? "prebendRelease" : "prebend";
    }
    if (peak > 0.05 && last < peak - 0.05) {
      return "bendRelease";
    }
  }
  return "bend";
}

function drawBendArrowhead(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  direction: "up" | "down"
) {
  const halfW = 3.2;
  const len = 5;
  ctx.beginPath();
  if (direction === "up") {
    ctx.moveTo(x, y);
    ctx.lineTo(x - halfW, y + len);
    ctx.lineTo(x + halfW, y + len);
  } else {
    ctx.moveTo(x, y);
    ctx.lineTo(x - halfW, y - len);
    ctx.lineTo(x + halfW, y - len);
  }
  ctx.closePath();
  ctx.fill();
}

function drawBendNotation(
  ctx: CanvasRenderingContext2D,
  note: TabNote,
  nx: number,
  ny: number,
  pillW: number,
  rowY: number,
  rowBg: string,
  fontScale: number,
  color: string,
  sansFont: string
) {
  const bendType = resolveVisualBendType(note);
  if (bendType === "hold") return;

  const scale = Math.max(0.72, fontScale);
  const startX = nx + pillW / 2 + 1.5;
  const lift = Math.round(21 * scale);
  const tipY = Math.max(rowY + 20, ny - lift);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.4;
  ctx.lineCap = "round";

  let labelX = startX + 10 * scale;
  let showLabel = true;

  if (bendType === "bend" || bendType === "prebendBend") {
    const tipX = startX + 10.5 * scale;
    ctx.beginPath();
    ctx.moveTo(startX, ny + 1);
    ctx.quadraticCurveTo(tipX, ny + 1, tipX, tipY + 3.5);
    ctx.stroke();
    drawBendArrowhead(ctx, tipX, tipY, "up");
    labelX = tipX;
  } else if (bendType === "bendRelease") {
    const peakX = startX + 9.5 * scale;
    const endX = peakX + 10 * scale;

    // Upward bend curve
    ctx.beginPath();
    ctx.moveTo(startX, ny + 1);
    ctx.quadraticCurveTo(peakX, ny + 1, peakX, tipY + 3.5);
    ctx.stroke();
    drawBendArrowhead(ctx, peakX, tipY, "up");

    // Downward release curve
    ctx.beginPath();
    ctx.moveTo(peakX + 2, tipY + 2.5);
    ctx.quadraticCurveTo(endX, tipY + 2.5, endX, ny - 2.5);
    ctx.stroke();
    drawBendArrowhead(ctx, endX, ny + 1, "down");

    labelX = peakX + 2;
  } else if (bendType === "prebend") {
    const x = startX + 5.5 * scale;
    ctx.beginPath();
    ctx.moveTo(x, ny + 1);
    ctx.lineTo(x, tipY + 3.5);
    ctx.stroke();
    drawBendArrowhead(ctx, x, tipY, "up");
    labelX = x;
  } else if (bendType === "prebendRelease") {
    const x = startX + 5 * scale;
    const endX = x + 10.5 * scale;

    // Straight pre-bend up
    ctx.beginPath();
    ctx.moveTo(x, ny + 1);
    ctx.lineTo(x, tipY + 3.5);
    ctx.stroke();
    drawBendArrowhead(ctx, x, tipY, "up");

    // Curved release down
    ctx.beginPath();
    ctx.moveTo(x + 2, tipY + 2.5);
    ctx.quadraticCurveTo(endX, tipY + 2.5, endX, ny - 2.5);
    ctx.stroke();
    drawBendArrowhead(ctx, endX, ny + 1, "down");

    labelX = x + 2;
  } else if (bendType === "release") {
    const endX = startX + 10 * scale;
    ctx.beginPath();
    ctx.moveTo(startX, tipY + 3);
    ctx.quadraticCurveTo(endX, tipY + 3, endX, ny - 2.5);
    ctx.stroke();
    drawBendArrowhead(ctx, endX, ny + 1, "down");
    // Tied continuation release doesn't need to repeat the bend amount
    showLabel = !note.isTiedContinuation;
    labelX = startX + 2;
  }

  if (showLabel) {
    const amountLabel = formatBendAmount(getBendPeakSemitones(note));
    const labelFontSize = Math.round(10.5 * Math.max(0.85, scale) * 2) / 2;
    ctx.font = `700 ${labelFontSize}px ${sansFont}`;
    const textW = ctx.measureText(amountLabel).width;
    const boxW = textW + 6;
    const boxH = 12;

    const drawX = labelX;
    const drawY = Math.max(rowY + 11, tipY - 6.5);

    // Subtle row-background knockout so string lines behind the label never strike through it
    ctx.fillStyle = rowBg;
    drawRoundedRect(ctx, drawX - boxW / 2, drawY - boxH / 2, boxW, boxH, 3);
    ctx.fill();

    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(amountLabel, drawX, drawY + 0.5);
  }

  ctx.restore();
}

/**
 * Window-scrolled virtualized stacked tab sheet.
 * Renders only visible rows onto a sticky viewport-tall retina canvas so
 * the whole page (title + header) scrolls naturally while keeping 120fps.
 */
export const TabSheet: React.FC<TabSheetProps> = ({
  song,
  track,
  engine,
  isPlaying,
  measuresPerRow,
  theme,
  onSeek,
  onPlayheadUpdate,
}) => {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const isDraggingRef = useRef(false);
  const lastFollowedRowRef = useRef(-1);
  const lastUiReportRef = useRef(0);

  const [canvasDims, setCanvasDims] = useState({ width: 1000, height: 700 });

  const laneLeft = GUTTER_WIDTH;
  const laneRight = Math.max(laneLeft + 200, canvasDims.width - RIGHT_PADDING);
  const laneWidth = laneRight - laneLeft;

  const rows: SheetRowLayout[] = useMemo(
    () => buildSheetLayout(song, track, laneLeft, laneWidth, measuresPerRow),
    [song, track, laneLeft, laneWidth, measuresPerRow]
  );

  const totalContentHeight =
    TOP_CANVAS_PAD +
    Math.max(1, rows.length) * ROW_STRIDE -
    ROW_GAP +
    BOTTOM_CANVAS_PAD;

  const measureHasNotes = useMemo(() => {
    const set = new Set<number>();
    for (const n of track.notes) {
      set.add(n.measureIndex);
    }
    return set;
  }, [track.notes]);

  useEffect(() => {
    lastFollowedRowRef.current = -1;
  }, [song]);

  // Track container width & window viewport height
  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;

    const update = () => {
      const w = Math.floor(el.clientWidth);
      const h = Math.floor(Math.min(totalContentHeight, window.innerHeight));
      if (w > 0 && h > 0) {
        setCanvasDims((prev) =>
          prev.width === w && prev.height === h ? prev : { width: w, height: h }
        );
      }
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [totalContentHeight]);

  useEffect(() => {
    let rafId = 0;
    const canvas = canvasRef.current;
    const outerEl = outerRef.current;
    if (!canvas || !outerEl) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const c = theme.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(canvasDims.width * dpr);
    canvas.height = Math.floor(canvasDims.height * dpr);

    const numStrings = Math.max(4, track.tuningMidi.length);

    const monoFont =
      getComputedStyle(document.documentElement)
        .getPropertyValue("--font-mono")
        .trim() || "ui-monospace, SFMono-Regular, Menlo, monospace";
    const sansFont =
      getComputedStyle(document.documentElement)
        .getPropertyValue("--font-sans")
        .trim() || "ui-sans-serif, system-ui, sans-serif";

    const findRowForBeat = (beat: number): number => {
      let lo = 0;
      let hi = rows.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const r = rows[mid];
        if (beat < r.startBeat) hi = mid - 1;
        else if (beat >= r.endBeat && mid < rows.length - 1) lo = mid + 1;
        else return mid;
      }
      return Math.max(0, Math.min(rows.length - 1, lo));
    };

    const render = (now: number) => {
      const playheadBeat = engine.getCurrentBeat();
      const activeRowIdx = findRowForBeat(playheadBeat);

      if (onPlayheadUpdate && now - lastUiReportRef.current > 65) {
        lastUiReportRef.current = now;
        onPlayheadUpdate(playheadBeat, engine.getMeasureAtBeat(playheadBeat));
      }

      // Compute how far the outer container has scrolled past the sticky canvas
      const outerRect = outerEl.getBoundingClientRect();
      const canvasRect = canvas.getBoundingClientRect();
      const scrollOffset = canvasRect.top - outerRect.top;

      // Smoothly auto-scroll window when playing moves to a new row
      if (!isPlaying) lastFollowedRowRef.current = -1;
      if (isPlaying && activeRowIdx !== lastFollowedRowRef.current) {
        lastFollowedRowRef.current = activeRowIdx;
        const rowTopPage =
          window.scrollY + outerRect.top + TOP_CANVAS_PAD + activeRowIdx * ROW_STRIDE;
        const rowBottomPage = rowTopPage + ROW_HEIGHT;
        const panel = outerEl.closest(".flex-col")?.querySelector("[data-performance]");
        const panelHeight = panel?.getBoundingClientRect().height ?? 0;
        const inset = panelHeight ? panelHeight + 12 : 32;
        const safeTop = window.scrollY + inset;
        const safeBottom = window.scrollY + window.innerHeight - 116;

        if (rowTopPage < safeTop || rowBottomPage > safeBottom) {
          // Use less padding when the enlarged video leaves just one row visible.
          const padding = Math.max(0, Math.min(40, safeBottom - safeTop - ROW_HEIGHT));
          window.scrollTo({
            top: Math.max(0, rowTopPage - inset - padding),
            behavior: "smooth",
          });
        }
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      ctx.clearRect(0, 0, canvasDims.width, canvasDims.height);

      const firstVisible = Math.max(
        0,
        Math.floor((scrollOffset - TOP_CANVAS_PAD) / ROW_STRIDE)
      );
      const lastVisible = Math.min(
        rows.length - 1,
        Math.ceil((scrollOffset + canvasDims.height - TOP_CANVAS_PAD) / ROW_STRIDE)
      );

      const notes = track.notes;
      const chords = track.chords;

      for (let rIdx = firstVisible; rIdx <= lastVisible; rIdx++) {
        const row = rows[rIdx];
        const rowY = TOP_CANVAS_PAD + rIdx * ROW_STRIDE - scrollOffset;
        const isActiveRow = rIdx === activeRowIdx;
        const isPastRow = rIdx < activeRowIdx;

        const rowRadius = 10;

        // Clip row contents to rounded sheet card
        ctx.save();
        drawRoundedRect(ctx, 0.5, rowY + 0.5, canvasDims.width - 1, ROW_HEIGHT - 1, rowRadius);
        ctx.fillStyle = isActiveRow ? c.rowActiveBg : c.rowBg;
        ctx.fill();
        ctx.clip();

        // Subtle ambient wash behind the currently playing measure
        if (isActiveRow) {
          for (let mIdx = 0; mIdx < row.measures.length; mIdx++) {
            const ml = row.measures[mIdx];
            const m = ml.measure;
            if (
              playheadBeat >= m.startBeat - 0.001 &&
              playheadBeat < m.startBeat + m.durationBeats
            ) {
              ctx.fillStyle = c.activeMeasureBg;
              ctx.fillRect(ml.xStart, rowY, ml.xEnd - ml.xStart, ROW_HEIGHT);
              break;
            }
          }
        }

        const stringTop = rowY + ROW_HEADER_HEIGHT;
        const stringBottom = rowY + ROW_HEIGHT - ROW_BOTTOM_PAD;
        const stringSpacing =
          (stringBottom - stringTop) / Math.max(1, numStrings - 1);

        const beatToX = (b: number) => rowBeatToX(row, b);

        // 1. Left Tuning Gutter
        ctx.fillStyle = isActiveRow ? c.gutterActiveBg : c.gutterBg;
        ctx.fillRect(0, rowY, GUTTER_WIDTH, ROW_HEIGHT);

        // Active left edge accent bar (clipped cleanly to card radius)
        if (isActiveRow) {
          ctx.fillStyle = c.accent;
          ctx.fillRect(0, rowY, 3, ROW_HEIGHT);
        }

        ctx.strokeStyle = c.gutterBorder;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(GUTTER_WIDTH - 0.5, rowY);
        ctx.lineTo(GUTTER_WIDTH - 0.5, rowY + ROW_HEIGHT);
        ctx.stroke();

        ctx.font = `600 11px ${monoFont}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = isActiveRow ? c.accent : c.barNum;
        ctx.fillText("TAB", GUTTER_WIDTH / 2, rowY + 18);

        for (let s = 0; s < numStrings; s++) {
          const sy = stringTop + s * stringSpacing;
          const rawLabel = track.tuningNames[s] ?? "E";
          const baseNote = rawLabel[0];
          const accidental = rawLabel.slice(1);

          if (accidental) {
            ctx.font = `500 13px ${sansFont}`;
            ctx.fillStyle = isActiveRow ? c.tuningActiveText : c.tuningText;
            ctx.fillText(baseNote, GUTTER_WIDTH / 2 - 4, sy + 0.5);
            ctx.font = `500 10px ${sansFont}`;
            ctx.fillStyle = c.tuningAccidental;
            ctx.fillText(accidental, GUTTER_WIDTH / 2 + 5, sy + 1);
          } else {
            ctx.font = `500 13px ${sansFont}`;
            ctx.fillStyle = isActiveRow ? c.tuningActiveText : c.tuningText;
            ctx.fillText(baseNote, GUTTER_WIDTH / 2, sy + 0.5);
          }
        }

        // 2. String Lines
        ctx.strokeStyle = isActiveRow ? c.stringLineActive : c.stringLine;
        ctx.lineWidth = 1;
        const rowEndX = row.endX;
        for (let s = 0; s < numStrings; s++) {
          const sy = Math.round(stringTop + s * stringSpacing) + 0.5;
          ctx.beginPath();
          ctx.moveTo(laneLeft, sy);
          ctx.lineTo(rowEndX, sy);
          ctx.stroke();
        }

        // 3. Measure Barlines, Bar Numbers, Beat Ticks, Sections, REST
        for (let mIdx = 0; mIdx < row.measures.length; mIdx++) {
          const ml = row.measures[mIdx];
          const m = ml.measure;
          const mx = ml.xStart;
          const mEndX = ml.xEnd;

          ctx.strokeStyle = c.barline;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(Math.round(mx) + 0.5, rowY + 12);
          ctx.lineTo(Math.round(mx) + 0.5, stringBottom + 6);
          ctx.stroke();

          if (mIdx === row.measures.length - 1) {
            ctx.beginPath();
            ctx.moveTo(Math.round(mEndX) + 0.5, rowY + 12);
            ctx.lineTo(Math.round(mEndX) + 0.5, stringBottom + 6);
            ctx.stroke();
          }

          const isCurrentMeasure =
            isActiveRow &&
            playheadBeat >= m.startBeat - 0.001 &&
            playheadBeat < m.startBeat + m.durationBeats;

          ctx.font = `${isCurrentMeasure ? "600" : "500"} 10px ${monoFont}`;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillStyle = isCurrentMeasure ? c.accent : c.barNum;
          ctx.fillText(String(m.number), mx + 7, rowY + 14);

          if (m.section) {
            const secLabel = m.section.toUpperCase();
            ctx.font = `600 9.5px ${sansFont}`;
            const secW = ctx.measureText(secLabel).width + 10;
            const secX = mx + 28;
            const secY = rowY + 7;
            drawRoundedRect(ctx, secX, secY, secW, 14, 4);
            ctx.fillStyle = c.sectionBg;
            ctx.fill();
            ctx.strokeStyle = c.sectionBorder;
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.fillStyle = c.sectionText;
            ctx.fillText(secLabel, secX + 5, rowY + 14.5);
          }

          const beatsInMeasure = Math.max(1, Math.round(m.durationBeats));
          ctx.strokeStyle = c.beatTick;
          ctx.lineWidth = 1;
          for (let b = 1; b < beatsInMeasure; b++) {
            const tx = beatToX(m.startBeat + b);
            ctx.beginPath();
            ctx.moveTo(Math.round(tx) + 0.5, rowY + 23);
            ctx.lineTo(Math.round(tx) + 0.5, rowY + 29);
            ctx.stroke();
          }

          if (!measureHasNotes.has(m.index) && m.durationBeats >= 2) {
            const midX = (mx + mEndX) / 2;
            const midY = (stringTop + stringBottom) / 2;
            ctx.font = `500 10px ${monoFont}`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillStyle = c.restText;
            ctx.fillText("REST", midX, midY);
          }
        }

        // 4. Chord labels (calm by default; highlighted when currently sounding)
        for (let i = 0; i < chords.length; i++) {
          const ch = chords[i];
          if (ch.beat < row.startBeat - 0.01) continue;
          if (ch.beat >= row.endBeat - 0.01) break;

          const nextChordBeat =
            i + 1 < chords.length ? chords[i + 1].beat : Infinity;
          const isActiveChord =
            isActiveRow &&
            playheadBeat >= ch.beat - 0.01 &&
            playheadBeat < nextChordBeat - 0.01;
          const isPastChord =
            isPastRow || (isActiveRow && playheadBeat >= nextChordBeat - 0.01);

          const cx = Math.round(beatToX(ch.beat));
          ctx.fillStyle = isActiveChord
            ? c.chordActiveBar
            : isPastChord
              ? c.chordPastBar
              : c.chordBar;
          ctx.fillRect(cx - 1, rowY + 17, 2, 13);

          ctx.font = `${isActiveChord ? "600" : "500"} 11.5px ${sansFont}`;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillStyle = isActiveChord
            ? c.chordActiveText
            : isPastChord
              ? c.chordPastText
              : c.chordText;
          ctx.fillText(ch.name, cx + 5, rowY + 24);
        }

        // 5. Binary search notes inside row
        let lo = 0;
        let hi = notes.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (notes[mid].startBeat < row.startBeat - 0.001) lo = mid + 1;
          else hi = mid;
        }

        const rowNotes = [];
        for (let i = lo; i < notes.length; i++) {
          const n = notes[i];
          if (n.startBeat >= row.endBeat - 0.001) break;
          rowNotes.push(n);
        }

        const playheadX = isActiveRow ? beatToX(playheadBeat) : -1;

        // 6. Pass A: Sustain bars, legato slurs, slides
        for (let i = 0; i < rowNotes.length; i++) {
          const n = rowNotes[i];
          const nx = beatToX(n.startBeat);
          const ny = stringTop + n.stringIndex * stringSpacing;
          const clippedEndBeat = Math.min(row.endBeat, n.startBeat + n.durationBeats);
          const endX = beatToX(clippedEndBeat);

          const isRinging =
            playheadBeat >= n.startBeat - 0.02 &&
            playheadBeat <= n.startBeat + n.durationBeats;
          const isPast = playheadBeat > n.startBeat + n.durationBeats;

          const fontScale = getMeasureFontScale(row, n.measureIndex);
          const noteHalfW = ((!n.isDead && n.fret >= 10) ? 11.5 : 9.5) * fontScale;

          if (!n.isDead && n.durationBeats >= 0.35 && endX - nx > noteHalfW + 8) {
            const tailStart = nx + noteHalfW + 1;
            const tailEnd = Math.max(tailStart + 3, endX - 6);

            if (isRinging && isActiveRow) {
              const splitX = Math.max(tailStart, Math.min(tailEnd, playheadX));
              if (splitX > tailStart) {
                ctx.save();
                ctx.shadowColor = c.accent2Glow;
                ctx.shadowBlur = 5;
                ctx.fillStyle = c.accent2;
                ctx.fillRect(tailStart, ny - 1.5, splitX - tailStart, 3);
                ctx.restore();
              }
              if (tailEnd > splitX) {
                ctx.fillStyle = c.sustainUpcoming;
                ctx.fillRect(splitX, ny - 1.25, tailEnd - splitX, 2.5);
              }
              ctx.fillStyle =
                playheadX >= tailEnd - 2 ? c.accent2 : c.sustainUpcoming;
              ctx.fillRect(tailEnd, ny - 3.5, 1.5, 7);
            } else {
              ctx.fillStyle = isPast ? c.sustainPast : c.sustainIdle;
              ctx.fillRect(tailStart, ny - 1, tailEnd - tailStart, 2);
              ctx.fillRect(tailEnd, ny - 2.5, 1.5, 5);
            }
          }

          if (
            n.legato &&
            n.legatoFromBeat !== undefined &&
            n.legatoFromBeat >= row.startBeat - 0.01
          ) {
            const fromX = beatToX(n.legatoFromBeat);
            const span = nx - fromX;
            if (span > 12 && span < 360) {
              const midX = (fromX + nx) / 2;
              const arcY = ny - 10;
              const endInset = Math.min(6, span * 0.22);
              const labelGap = Math.min(5, span * 0.18);

              ctx.strokeStyle = isRinging
                ? c.accent
                : isPast
                  ? c.slurPast
                  : c.slurUpcoming;
              ctx.lineWidth = 1.1;

              ctx.beginPath();
              ctx.moveTo(fromX + endInset, ny - 8);
              ctx.quadraticCurveTo(
                fromX + span * 0.25,
                arcY - 5,
                midX - labelGap,
                arcY - 3
              );
              ctx.stroke();

              ctx.beginPath();
              ctx.moveTo(midX + labelGap, arcY - 3);
              ctx.quadraticCurveTo(
                fromX + span * 0.75,
                arcY - 5,
                nx - endInset,
                ny - 8
              );
              ctx.stroke();

              ctx.font = `600 9px ${monoFont}`;
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillStyle = isRinging
                ? c.accent
                : isPast
                  ? c.slurPast
                  : c.slurUpcoming;
              ctx.fillText(n.legato === "hammer" ? "h" : "p", midX, arcY - 3);
            }
          }

          if (n.slideOut && !n.isDead) {
            ctx.strokeStyle = isRinging
              ? c.accent
              : isPast
                ? c.slurPast
                : c.slurUpcoming;
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            if (n.slideOut === "up") {
              ctx.moveTo(nx + 10, ny + 3.5);
              ctx.lineTo(nx + 18, ny - 3.5);
            } else {
              ctx.moveTo(nx + 10, ny - 3.5);
              ctx.lineTo(nx + 18, ny + 3.5);
            }
            ctx.stroke();
          }
        }

        // 7. Playhead & Soft Trailing Wake on Active Row
        if (isActiveRow && playheadX >= laneLeft - 1 && playheadX <= laneRight + 2) {
          const wakeWidth = 54;
          const wakeLeft = Math.max(GUTTER_WIDTH, playheadX - wakeWidth);
          if (playheadX > wakeLeft) {
            const wakeGrad = ctx.createLinearGradient(wakeLeft, 0, playheadX, 0);
            wakeGrad.addColorStop(0, "rgba(0, 0, 0, 0)");
            wakeGrad.addColorStop(1, c.playheadWake);
            ctx.fillStyle = wakeGrad;
            ctx.fillRect(wakeLeft, rowY, playheadX - wakeLeft, ROW_HEIGHT);
          }

          ctx.save();
          ctx.shadowColor = c.accentGlow;
          ctx.shadowBlur = 9;
          ctx.strokeStyle = c.accent;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(playheadX, rowY + 4);
          ctx.lineTo(playheadX, rowY + ROW_HEIGHT - 4);
          ctx.stroke();

          ctx.fillStyle = c.accent;
          ctx.beginPath();
          ctx.moveTo(playheadX - 5, rowY + 1);
          ctx.lineTo(playheadX + 5, rowY + 1);
          ctx.lineTo(playheadX, rowY + 7.5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // 8. Pass B: Fret Numbers & Active Attack Pills
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        for (let i = 0; i < rowNotes.length; i++) {
          const n = rowNotes[i];
          const nx = beatToX(n.startBeat);
          const ny = stringTop + n.stringIndex * stringSpacing;

          const attackWindow = Math.min(Math.max(n.durationBeats * 0.6, 0.16), 0.34);
          const isHit =
            playheadBeat >= n.startBeat - 0.03 &&
            playheadBeat <= n.startBeat + attackWindow;
          const isRinging =
            playheadBeat >= n.startBeat - 0.02 &&
            playheadBeat <= n.startBeat + n.durationBeats;
          const isPast = playheadBeat > n.startBeat + n.durationBeats;

          const fontScale = getMeasureFontScale(row, n.measureIndex);
          const fontSize = Math.round(13 * fontScale * 2) / 2;
          const label = n.isDead ? "×" : String(n.fret);
          const isTwoDigit = label.length >= 2;
          const pillW = (isTwoDigit ? 23 : 19) * fontScale;
          const pillH = Math.max(15, 21 * fontScale);

          if (isHit && !n.isTiedContinuation) {
            ctx.save();
            ctx.shadowColor = c.accentGlow;
            ctx.shadowBlur = 9;
            ctx.fillStyle = c.accent;
            drawRoundedRect(
              ctx,
              nx - pillW / 2,
              ny - pillH / 2,
              pillW,
              pillH,
              3
            );
            ctx.fill();
            ctx.restore();

            ctx.font = `700 ${fontSize}px ${monoFont}`;
            ctx.fillStyle = c.bg;
            ctx.fillText(label, nx, ny + 0.5);
          } else {
            ctx.fillStyle = isActiveRow ? c.rowActiveBg : c.rowBg;
            ctx.fillRect(nx - pillW / 2 + 1, ny - 8, pillW - 2, 16);

            ctx.font = `${n.isDead ? "700" : "600"} ${fontSize}px ${monoFont}`;
            if (n.isTiedContinuation) {
              ctx.fillStyle = isRinging ? c.noteRinging : c.noteTied;
            } else if (isRinging) {
              ctx.fillStyle = c.noteRinging;
            } else if (isPast) {
              ctx.fillStyle = c.notePast;
            } else {
              ctx.fillStyle = c.noteUpcoming;
            }
            ctx.fillText(label, nx, ny + 0.5);
          }

          if (n.hasBend && !n.isDead) {
            const bendColor =
              isHit || isRinging
                ? c.accent
                : isPast
                  ? c.slurPast
                  : c.accent2;
            drawBendNotation(
              ctx,
              n,
              nx,
              ny,
              pillW,
              rowY,
              isActiveRow ? c.rowActiveBg : c.rowBg,
              fontScale,
              bendColor,
              sansFont
            );
          }
        }

        // End row clip and stroke outer rounded card border
        ctx.restore();
        drawRoundedRect(ctx, 0.5, rowY + 0.5, canvasDims.width - 1, ROW_HEIGHT - 1, rowRadius);
        ctx.strokeStyle = isActiveRow ? c.rowActiveBorder : c.rowBorder;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [
    song,
    track,
    engine,
    isPlaying,
    rows,
    laneLeft,
    laneRight,
    canvasDims,
    theme,
    onPlayheadUpdate,
    measureHasNotes,
  ]);

  const pointerToBeat = (clientX: number, clientY: number): number | null => {
    const outerEl = outerRef.current;
    if (!outerEl || rows.length === 0) return null;

    const outerRect = outerEl.getBoundingClientRect();
    const localX = clientX - outerRect.left;
    const worldY = clientY - outerRect.top;
    if (localX < GUTTER_WIDTH) return null;

    const rawRowIdx = Math.floor((worldY - TOP_CANVAS_PAD) / ROW_STRIDE);
    const rowIdx = Math.max(0, Math.min(rows.length - 1, rawRowIdx));
    const row = rows[rowIdx];

    const beat = rowXToBeat(row, localX);
    return Math.max(row.startBeat, Math.min(row.endBeat, beat));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const beat = pointerToBeat(e.clientX, e.clientY);
    if (beat === null) return;
    isDraggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    onSeek(beat);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current) return;
    const beat = pointerToBeat(e.clientX, e.clientY);
    if (beat !== null) {
      onSeek(beat);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  return (
    <div
      ref={outerRef}
      className="relative w-full select-none"
      style={{ height: totalContentHeight }}
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className="sticky top-0 left-0 block w-full cursor-pointer touch-pan-y"
        style={{ height: canvasDims.height }}
      />
    </div>
  );
};
