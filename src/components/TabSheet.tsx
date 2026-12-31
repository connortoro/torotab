"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { TabPlaybackEngine } from "@/lib/audio/playbackEngine";
import {
  SheetRowLayout,
  buildSheetLayout,
  sheetNotesByRow,
  getMeasureFontScale,
  rowBeatToX,
  rowXToBeat,
} from "@/lib/tab/layout";
import { BendType, TabChord, TabNote, TabSong, TabTrack } from "@/lib/tab/types";
import { FRET_FONT, isScrollTheme, loadCanvasFonts, TabTheme, ThemeId } from "@/lib/theme";
import {
  drawSpindle,
  drawScrollShadow,
  makeVellum,
  shadeScroll,
  traceScroll,
  SCROLL_BLEED,
  SCROLL_MARGIN,
  SCROLL_GAP,
} from "./scrollEnds";
import {
  BLOOD_GAP,
  BLOOD_MARGIN,
  drawBar,
  drawGarnet,
  drawIronwork,
  hideTransform,
  makeHide,
  traceHideBounds,
} from "./bloodScroll";

interface TabSheetProps {
  song: TabSong;
  track: TabTrack;
  engine: TabPlaybackEngine;
  isPlaying: boolean;
  measuresPerRow: number;
  theme: TabTheme;
  onSeek: (beat: number) => void;
  onSeekPreview?: (beat: number) => void;
}

const GUTTER_WIDTH = 64;
const RIGHT_PADDING = 18;
const ROW_HEIGHT = 204;
const ROW_GAP = 16;
const TOP_CANVAS_PAD = 12;
const BOTTOM_CANVAS_PAD = 24;

const ROW_HEADER_HEIGHT = 40;
const ROW_BOTTOM_PAD = 24;
const MAX_CACHED_ROWS = 32;

interface RowChordEntry {
  chord: TabChord;
  nextBeat: number;
}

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

function drawArrowhead(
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

function drawChordRoll(
  ctx: CanvasRenderingContext2D,
  x: number,
  fromY: number,
  toY: number,
  scale: number,
  ink: string,
  paper: string | CanvasPattern
) {
  // Draw in playing order. On a tab staff a bass-first roll points up.
  ctx.save();
  ctx.translate(x, fromY);
  ctx.scale(scale, Math.sign(toY - fromY) * scale);
  const length = Math.abs(toY - fromY) / scale;
  const waves = Math.max(2, Math.round((length - 4) / 5));
  const step = (length - 4) / waves;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  for (let i = 0; i < waves; i++) {
    const y = i * step;
    const dx = i % 2 ? -2.7 : 2.7;
    ctx.bezierCurveTo(dx, y + step / 3, dx, y + step * 2 / 3, 0, y + step);
  }
  ctx.lineCap = "round";
  ctx.strokeStyle = paper;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = ink;
  drawArrowhead(ctx, 0, length, "down");
  ctx.restore();
}

function drawBendNotation(
  ctx: CanvasRenderingContext2D,
  note: TabNote,
  nx: number,
  ny: number,
  pillW: number,
  rowY: number,
  rowBg: string | CanvasPattern,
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
    drawArrowhead(ctx, tipX, tipY, "up");
    labelX = tipX;
  } else if (bendType === "bendRelease") {
    const peakX = startX + 9.5 * scale;
    const endX = peakX + 10 * scale;

    ctx.beginPath();
    ctx.moveTo(startX, ny + 1);
    ctx.quadraticCurveTo(peakX, ny + 1, peakX, tipY + 3.5);
    ctx.stroke();
    drawArrowhead(ctx, peakX, tipY, "up");

    ctx.beginPath();
    ctx.moveTo(peakX + 2, tipY + 2.5);
    ctx.quadraticCurveTo(endX, tipY + 2.5, endX, ny - 2.5);
    ctx.stroke();
    drawArrowhead(ctx, endX, ny + 1, "down");

    labelX = peakX + 2;
  } else if (bendType === "prebend") {
    const x = startX + 5.5 * scale;
    ctx.beginPath();
    ctx.moveTo(x, ny + 1);
    ctx.lineTo(x, tipY + 3.5);
    ctx.stroke();
    drawArrowhead(ctx, x, tipY, "up");
    labelX = x;
  } else if (bendType === "prebendRelease") {
    const x = startX + 5 * scale;
    const endX = x + 10.5 * scale;

    ctx.beginPath();
    ctx.moveTo(x, ny + 1);
    ctx.lineTo(x, tipY + 3.5);
    ctx.stroke();
    drawArrowhead(ctx, x, tipY, "up");

    ctx.beginPath();
    ctx.moveTo(x + 2, tipY + 2.5);
    ctx.quadraticCurveTo(endX, tipY + 2.5, endX, ny - 2.5);
    ctx.stroke();
    drawArrowhead(ctx, endX, ny + 1, "down");

    labelX = x + 2;
  } else if (bendType === "release") {
    const endX = startX + 10 * scale;
    ctx.beginPath();
    ctx.moveTo(startX, tipY + 3);
    ctx.quadraticCurveTo(endX, tipY + 3, endX, ny - 2.5);
    ctx.stroke();
    drawArrowhead(ctx, endX, ny + 1, "down");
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

interface DrawRowParams {
  ctx: CanvasRenderingContext2D;
  row: SheetRowLayout;
  rowNotes: TabNote[];
  rowChords: RowChordEntry[];
  rowY: number;
  width: number;
  laneLeft: number;
  laneRight: number;
  numStrings: number;
  tuningNames: string[];
  measureHasNotes: Set<number>;
  themeId: ThemeId;
  vellum: ReturnType<typeof makeVellum>;
  spindle: HTMLImageElement | null;
  c: TabTheme["canvas"];
  monoFont: string;
  sansFont: string;
  isActiveRow: boolean;
  isPastRow: boolean;
  playheadBeat: number;
}

function drawRow(p: DrawRowParams) {
  const {
    ctx,
    row,
    rowNotes,
    rowChords,
    rowY,
    width,
    laneLeft,
    laneRight,
    numStrings,
    tuningNames,
    measureHasNotes,
    themeId,
    c,
    monoFont,
    sansFont,
    isActiveRow,
    isPastRow,
    playheadBeat,
  } = p;

  const scrollStyle = isScrollTheme(themeId);
  const blood = themeId === "blood";
  const noteRadius = scrollStyle ? 12 : 3;

  const bleed = scrollStyle ? SCROLL_BLEED : 0;
  const paperTop = rowY - bleed;
  const paperHeight = ROW_HEIGHT + 2 * bleed;
  const traceRow = () => {
    if (blood) traceHideBounds(ctx, rowY, width, ROW_HEIGHT);
    else if (scrollStyle) traceScroll(ctx, rowY, width, ROW_HEIGHT);
    else drawRoundedRect(ctx, 0.5, rowY + 0.5, width - 1, ROW_HEIGHT - 1, 10);
  };
  ctx.save();
  if (themeId === "folio") {
    drawScrollShadow(ctx, rowY, width, ROW_HEIGHT);
    drawSpindle(ctx, p.spindle, rowY, width, ROW_HEIGHT, "left");
  }
  traceRow();
  const grain = p.vellum?.pattern;
  if (grain && p.vellum) {
    // The grain follows the row when switching between live and cached drawing.
    grain.setTransform(blood
      ? hideTransform(rowY, row.rowIndex, width, p.vellum.scale)
      : new DOMMatrix().translate(0, rowY - row.rowIndex * (ROW_HEIGHT + SCROLL_GAP)).scale(p.vellum.scale)
    );
  }
  const paper = grain ?? (isActiveRow ? c.rowActiveBg : c.rowBg);
  ctx.fillStyle = paper;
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
        if (blood) {
          const wash = ctx.createLinearGradient(0, rowY, 0, rowY + ROW_HEIGHT);
          wash.addColorStop(0, "transparent");
          wash.addColorStop(.25, c.activeMeasureBg);
          wash.addColorStop(.75, c.activeMeasureBg);
          wash.addColorStop(1, "transparent");
          ctx.fillStyle = wash;
        } else {
          ctx.fillStyle = c.activeMeasureBg;
        }
        ctx.fillRect(ml.xStart, paperTop, ml.xEnd - ml.xStart, paperHeight);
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
  const tuningX = blood ? (laneLeft + BLOOD_MARGIN) / 2 : laneLeft / 2 + (scrollStyle ? 9 : 0);
  if (blood) {
    drawBar(ctx, laneLeft - .5, rowY + 5, stringBottom + 13);
  } else {
    ctx.fillStyle = isActiveRow ? c.gutterActiveBg : c.gutterBg;
    if (grain) ctx.globalAlpha = 0.24;
    ctx.fillRect(0, paperTop, GUTTER_WIDTH, paperHeight);
    if (grain) ctx.globalAlpha = 1;

    if (scrollStyle) shadeScroll(ctx, rowY, width, ROW_HEIGHT);

    if (isActiveRow) {
      ctx.fillStyle = c.accent;
      if (scrollStyle) {
        // A short ribbon marks the current staff.
        ctx.beginPath();
        ctx.moveTo(tuningX - 19, paperTop);
        ctx.lineTo(tuningX + 19, paperTop);
        ctx.lineTo(tuningX + 19, rowY + 31);
        ctx.lineTo(tuningX, rowY + 27);
        ctx.lineTo(tuningX - 19, rowY + 31);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(0, rowY, 3, ROW_HEIGHT);
      }
    }

    ctx.strokeStyle = c.gutterBorder;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(GUTTER_WIDTH - 0.5, paperTop);
    ctx.lineTo(GUTTER_WIDTH - 0.5, paperTop + paperHeight);
    ctx.stroke();
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (blood) {
    drawGarnet(ctx, tuningX, rowY + 17, isActiveRow ? 11 : 7, isActiveRow ? 16 : 11);
  } else {
    ctx.font = scrollStyle ? '700 16px Almendra, serif' : `600 11px ${monoFont}`;
    ctx.fillStyle = !isActiveRow ? c.barNum : scrollStyle ? c.rowActiveBg : c.accent;
    ctx.fillText(scrollStyle ? "Tab." : "TAB", tuningX, rowY + 18);
  }

  const tuningFont = blood ? "700 15px Almendra, serif" : `500 13px ${sansFont}`;
  const tuningTextColor = isActiveRow ? c.tuningActiveText : c.tuningText;
  for (let s = 0; s < numStrings; s++) {
    const sy = stringTop + s * stringSpacing;
    const rawLabel = tuningNames[s] ?? "E";
    const baseNote = rawLabel[0];
    const accidental = rawLabel.slice(1);

    if (accidental) {
      ctx.font = tuningFont;
      ctx.fillStyle = tuningTextColor;
      ctx.fillText(baseNote, tuningX - 4, sy + 0.5);
      ctx.font = `500 10px ${sansFont}`;
      ctx.fillStyle = c.tuningAccidental;
      ctx.fillText(accidental, tuningX + 5, sy + 1);
    } else {
      ctx.font = tuningFont;
      ctx.fillStyle = tuningTextColor;
      ctx.fillText(baseNote, tuningX, sy + 0.5);
    }
  }

  // 2. String Lines (single batched path!)
  ctx.strokeStyle = isActiveRow ? c.stringLineActive : c.stringLine;
  ctx.lineWidth = 1;
  const rowEndX = row.endX;
  ctx.beginPath();
  for (let s = 0; s < numStrings; s++) {
    const sy = Math.round(stringTop + s * stringSpacing) + 0.5;
    ctx.moveTo(laneLeft, sy);
    ctx.lineTo(rowEndX, sy);
  }
  if (blood) {
    // A fine dark edge makes each line look incised into the hide.
    ctx.save();
    ctx.strokeStyle = "#000000aa";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }
  ctx.stroke();

  // 3. Measure Barlines, Bar Numbers, Beat Ticks, Sections, REST
  if (blood) {
    for (const ml of row.measures) {
      drawBar(ctx, Math.round(ml.xEnd) + .5, rowY + 5, stringBottom + 13);
    }
  } else {
    // Batch barlines into one path
    ctx.strokeStyle = c.barline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let mIdx = 0; mIdx < row.measures.length; mIdx++) {
      const ml = row.measures[mIdx];
      const bx = Math.round(ml.xStart) + 0.5;
      if (!scrollStyle || mIdx > 0) {
        ctx.moveTo(bx, rowY + 12);
        ctx.lineTo(bx, stringBottom + 6);
      }
      if (mIdx === row.measures.length - 1) {
        const endBx = Math.round(ml.xEnd) + 0.5;
        ctx.moveTo(endBx, rowY + 12);
        ctx.lineTo(endBx, stringBottom + 6);
      }
    }
    ctx.stroke();
  }

  // Batch beat ticks into one path
  ctx.strokeStyle = c.beatTick;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let mIdx = 0; mIdx < row.measures.length; mIdx++) {
    const m = row.measures[mIdx].measure;
    const beatsInMeasure = Math.max(1, Math.round(m.durationBeats));
    for (let b = 1; b < beatsInMeasure; b++) {
      const tx = Math.round(beatToX(m.startBeat + b)) + 0.5;
      ctx.moveTo(tx, rowY + 23);
      ctx.lineTo(tx, rowY + 29);
    }
  }
  ctx.stroke();

  for (let mIdx = 0; mIdx < row.measures.length; mIdx++) {
    const ml = row.measures[mIdx];
    const m = ml.measure;
    const mx = ml.xStart;
    const mEndX = ml.xEnd;

    const isCurrentMeasure =
      isActiveRow &&
      playheadBeat >= m.startBeat - 0.001 &&
      playheadBeat < m.startBeat + m.durationBeats;

    ctx.font = blood ? "700 14px Almendra, serif" : `${isCurrentMeasure ? "600" : "500"} 10px ${monoFont}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isCurrentMeasure ? c.accent : c.barNum;
    ctx.fillText(String(m.number), mx + 7, rowY + 14);

    if (m.section) {
      const secLabel = m.section.toUpperCase();
      const secX = blood ? mx + 15 + ctx.measureText(String(m.number)).width : mx + 28;
      ctx.font = blood ? "700 12px Almendra, serif" : `600 9.5px ${sansFont}`;
      const secW = ctx.measureText(secLabel).width + 10;
      const secY = rowY + 7;
      drawRoundedRect(ctx, secX, secY, secW, 14, blood ? 0 : 4);
      ctx.fillStyle = c.sectionBg;
      ctx.fill();
      ctx.strokeStyle = c.sectionBorder;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = c.sectionText;
      ctx.fillText(secLabel, secX + 5, rowY + 14.5);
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

  // 4. Chord labels (pre-indexed for this row!)
  for (let i = 0; i < rowChords.length; i++) {
    const { chord: ch, nextBeat: nextChordBeat } = rowChords[i];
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

    ctx.font = blood ? "700 14px Almendra, serif" : `${isActiveChord ? "600" : "500"} 11.5px ${sansFont}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isActiveChord
      ? c.chordActiveText
      : isPastChord
        ? c.chordPastText
        : c.chordText;
    ctx.fillText(ch.name, cx + 5, rowY + 24);
  }

  const playheadX = isActiveRow ? beatToX(playheadBeat) : -1;

  // 5. Pass A: Sustain bars, legato slurs, slides
  for (let i = 0; i < rowNotes.length; i++) {
    const n = rowNotes[i];
    const nx = beatToX(n.startBeat);
    const ny = stringTop + n.stringIndex * stringSpacing;
    const carried = n.startBeat < row.startBeat - 0.0001;
    const duration = n.tiedDurationBeats ?? n.durationBeats;
    const clippedEndBeat = Math.min(row.endBeat, n.startBeat + duration);
    const endX = beatToX(clippedEndBeat);

    const isRinging =
      isActiveRow &&
      playheadBeat >= n.startBeat - 0.02 &&
      playheadBeat <= n.startBeat + duration;
    const isPast =
      isPastRow || (isActiveRow && playheadBeat > n.startBeat + duration);

    const fontScale = getMeasureFontScale(row, n.measureIndex);
    const noteHalfW = (!n.isDead && n.fret >= 10 ? 11.5 : 9.5) * fontScale;

    const tailStart = carried ? nx : nx + noteHalfW + 1;
    if (!n.isTiedContinuation && !n.isDead && duration >= 0.35 && endX - tailStart > 7) {
      const tailEnd = Math.max(tailStart + 3, endX - 6);

      if (isRinging) {
        const splitX = Math.max(tailStart, Math.min(tailEnd, playheadX));
        if (splitX > tailStart) {
          // Fast layered halo instead of expensive Gaussian shadowBlur
          ctx.fillStyle = c.accent2Glow;
          ctx.fillRect(tailStart, ny - 3, splitX - tailStart, 6);
          ctx.fillStyle = c.accent2;
          ctx.fillRect(tailStart, ny - 1.5, splitX - tailStart, 3);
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

    if (carried) continue;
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

        const slurColor = isRinging
          ? c.accent
          : isPast
            ? c.slurPast
            : c.slurUpcoming;

        ctx.strokeStyle = slurColor;
        ctx.lineWidth = 1.1;

        ctx.beginPath();
        ctx.moveTo(fromX + endInset, ny - 8);
        ctx.quadraticCurveTo(
          fromX + span * 0.25,
          arcY - 5,
          midX - labelGap,
          arcY - 3
        );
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
        ctx.fillStyle = slurColor;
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

  // Draw once per roll, above sustain tails and below the playhead.
  for (const measure of row.measures) {
    for (const roll of measure.rolls) {
      const elapsed = playheadBeat - roll.beat;
      const past = isPastRow || (isActiveRow && elapsed > 0.5);
      const ink = past ? c.slurPast : isActiveRow && elapsed >= -0.03 ? c.accent : c.accent2;
      drawChordRoll(
        ctx,
        beatToX(roll.beat) - roll.offset * measure.fontScale,
        stringTop + roll.fromString * stringSpacing,
        stringTop + roll.toString * stringSpacing,
        measure.fontScale,
        ink,
        paper
      );
    }
  }

  // 6. Playhead & Soft Trailing Wake on Active Row
  if (isActiveRow && playheadX >= laneLeft - 1 && playheadX <= laneRight + 2) {
    // Keep the needle below section and chord labels.
    const needleTop = blood ? rowY + ROW_HEADER_HEIGHT - 8 : rowY;
    const wakeWidth = scrollStyle ? 14 : 54;
    const wakeLeft = Math.max(laneLeft, playheadX - wakeWidth);
    if (playheadX > wakeLeft) {
      const wakeGrad = ctx.createLinearGradient(wakeLeft, 0, playheadX, 0);
      wakeGrad.addColorStop(0, "rgba(0, 0, 0, 0)");
      wakeGrad.addColorStop(1, c.playheadWake);
      ctx.fillStyle = wakeGrad;
      ctx.fillRect(wakeLeft, needleTop, playheadX - wakeLeft, rowY + ROW_HEIGHT - needleTop);
    }

    // Crisp layered glow (no expensive shadowBlur)
    ctx.fillStyle = c.accentGlow;
    ctx.fillRect(playheadX - 3, needleTop + 4, 6, rowY + ROW_HEIGHT - needleTop - 8);

    ctx.fillStyle = c.accent;
    if (blood) {
      ctx.beginPath();
      ctx.moveTo(playheadX - 1.5, needleTop);
      ctx.lineTo(playheadX + 1.5, needleTop);
      ctx.lineTo(playheadX, rowY + ROW_HEIGHT);
      ctx.fill();
      drawGarnet(ctx, playheadX, rowY - 3, 9, 13);
    } else {
      ctx.fillRect(playheadX - 1, rowY + 4, 2, ROW_HEIGHT - 8);
      ctx.beginPath();
      const markerTop = rowY + (scrollStyle ? 4 : 1);
      ctx.moveTo(playheadX - 5, markerTop);
      ctx.lineTo(playheadX + 5, markerTop);
      ctx.lineTo(playheadX, markerTop + 6.5);
      ctx.closePath();
      ctx.fill();
    }
  }

  // 7. Pass B: Fret Numbers & Active Attack Pills
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (let i = 0; i < rowNotes.length; i++) {
    const n = rowNotes[i];
    if (n.startBeat < row.startBeat - 0.0001) continue;
    const duration = n.tiedDurationBeats ?? n.durationBeats;
    const nx = beatToX(n.startBeat);
    const ny = stringTop + n.stringIndex * stringSpacing;

    const attackWindow = Math.min(Math.max(n.durationBeats * 0.6, 0.16), 0.34);
    const isHit =
      !n.isTiedContinuation &&
      isActiveRow &&
      playheadBeat >= n.startBeat - 0.03 &&
      playheadBeat <= n.startBeat + attackWindow;
    const isRinging =
      isActiveRow &&
      playheadBeat >= n.startBeat - 0.02 &&
      playheadBeat <= n.startBeat + duration;
    const isPast =
      isPastRow || (isActiveRow && playheadBeat > n.startBeat + duration);

    const fontScale = getMeasureFontScale(row, n.measureIndex);
    const fontSize = Math.round(15 * fontScale * 2) / 2;
    const label = n.isDead ? "×" : String(n.fret);
    const isTwoDigit = label.length >= 2;
    const pillW = (isTwoDigit ? 23 : 19) * fontScale;
    const pillH = Math.max(15, 21 * fontScale);

    ctx.font = `700 ${fontSize}px ${FRET_FONT}`;
    if (blood && isHit) {
      drawGarnet(ctx, nx, ny, pillW, pillH + 3);
      ctx.fillStyle = c.noteUpcoming;
      ctx.fillText(label, nx, ny + .5);
    } else if (isHit) {
      // Soft outer halo without Gaussian shadowBlur
      ctx.fillStyle = c.accentGlow;
      drawRoundedRect(
        ctx,
        nx - pillW / 2 - 2.5,
        ny - pillH / 2 - 2.5,
        pillW + 5,
        pillH + 5,
        noteRadius + 2
      );
      ctx.fill();

      ctx.fillStyle = c.accent;
      drawRoundedRect(
        ctx,
        nx - pillW / 2,
        ny - pillH / 2,
        pillW,
        pillH,
        noteRadius
      );
      ctx.fill();

      ctx.fillStyle = c.bg;
      ctx.fillText(label, nx, ny + 0.5);
    } else if (!n.isTiedContinuation) {
      ctx.fillStyle = paper;
      ctx.fillRect(nx - pillW / 2 + 1, ny - 8, pillW - 2, 16);

      if (isRinging) {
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
        paper,
        fontScale,
        bendColor,
        sansFont
      );
    }
  }

  // End row clip and stroke the paper edge
  ctx.restore();
  if (blood) {
    drawIronwork(ctx, p.spindle, rowY, width, ROW_HEIGHT);
    return;
  }
  traceRow();
  ctx.strokeStyle = isActiveRow ? c.rowActiveBorder : c.rowBorder;
  ctx.lineWidth = 1;
  ctx.stroke();
  if (scrollStyle) drawSpindle(ctx, p.spindle, rowY, width, ROW_HEIGHT, "right");
}

/**
 * Window-scrolled virtualized stacked tab sheet with offscreen static row caching
 * and demand-driven rendering (0% CPU when paused, 120fps when playing/scrolling).
 */
export const TabSheet: React.FC<TabSheetProps> = React.memo(function TabSheet({
  song,
  track,
  engine,
  isPlaying,
  measuresPerRow,
  theme,
  onSeek,
  onSeekPreview,
}) {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const isDraggingRef = useRef(false);
  const didDragMoveRef = useRef(false);
  const lastDragBeatRef = useRef(0);
  const lastFollowedRowRef = useRef(-1);
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;

  const [canvasDims, setCanvasDims] = useState({ width: 1000, height: 700 });

  const blood = theme.id === "blood";
  const laneLeft = blood ? 70 : GUTTER_WIDTH;
  const scrollStyle = isScrollTheme(theme.id);
  const rightPadding = blood ? BLOOD_MARGIN : scrollStyle ? SCROLL_MARGIN : RIGHT_PADDING;
  const rowGap = blood ? BLOOD_GAP : scrollStyle ? SCROLL_GAP : ROW_GAP;
  const stride = ROW_HEIGHT + rowGap;
  const topPad = scrollStyle ? SCROLL_BLEED + 3 : TOP_CANVAS_PAD;
  const laneRight = Math.max(laneLeft + 200, canvasDims.width - rightPadding);
  const laneWidth = laneRight - laneLeft;

  const rows: SheetRowLayout[] = useMemo(
    () => buildSheetLayout(song, track, laneLeft, laneWidth, measuresPerRow),
    [song, track, laneLeft, laneWidth, measuresPerRow]
  );

  // Pre-index notes and chords per row in a single O(N) pass
  const { notesByRow, chordsByRow } = useMemo(() => {
    const nRows = sheetNotesByRow(rows, track.notes);
    const cRows: RowChordEntry[][] = Array.from({ length: rows.length }, () => []);

    if (rows.length > 0) {
      let rIdx = 0;
      const chords = track.chords;
      for (let i = 0; i < chords.length; i++) {
        const ch = chords[i];
        while (rIdx < rows.length - 1 && ch.beat >= rows[rIdx].endBeat - 0.01) {
          rIdx++;
        }
        if (ch.beat >= rows[rIdx].startBeat - 0.01 && ch.beat < rows[rIdx].endBeat - 0.01) {
          cRows[rIdx].push({
            chord: ch,
            nextBeat: i + 1 < chords.length ? chords[i + 1].beat : Infinity,
          });
        }
      }
    }

    return { notesByRow: nRows, chordsByRow: cRows };
  }, [rows, track.notes, track.chords]);

  const totalContentHeight =
    topPad +
    Math.max(1, rows.length) * stride -
    rowGap +
    (scrollStyle ? SCROLL_BLEED + 3 : BOTTOM_CANVAS_PAD);

  const measureHasNotes = useMemo(() => {
    const set = new Set<number>();
    for (let i = 0; i < track.notes.length; i++) {
      set.add(track.notes[i].measureIndex);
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
    window.addEventListener("resize", update, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [totalContentHeight]);

  // Keep backing canvas allocation strictly tied to dimension changes (never reallocate on play/pause!)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.floor(canvasDims.width * dpr);
    const targetH = Math.floor(canvasDims.height * dpr);
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;
  }, [canvasDims]);

  const scheduleRenderRef = useRef<() => void>(() => {});

  // Trigger loop wake-up when isPlaying toggles without recreating canvas or caches
  useEffect(() => {
    if (!isPlaying) lastFollowedRowRef.current = -1;
    scheduleRenderRef.current();
  }, [isPlaying]);

  useEffect(() => {
    let rafId = 0;
    let disposed = false;
    const canvas = canvasRef.current;
    const outerEl = outerRef.current;
    if (!canvas || !outerEl) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const c = theme.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const numStrings = Math.max(4, track.tuningMidi.length);
    let vellum: ReturnType<typeof makeVellum> = null;
    let spindle: HTMLImageElement | null = null;
    let activeVellum: ReturnType<typeof makeVellum> = null;
    const bleed = scrollStyle ? SCROLL_BLEED : 0;
    const bitmapHeight = ROW_HEIGHT + 2 * bleed;
    const rowCache = new Map<string, HTMLCanvasElement>();

    const style = getComputedStyle(document.documentElement);
    const monoFont =
      style.getPropertyValue("--font-mono").trim() ||
      "ui-monospace, SFMono-Regular, Menlo, monospace";
    const sansFont =
      style.getPropertyValue("--font-sans").trim() ||
      "ui-sans-serif, system-ui, sans-serif";

    let lastRenderedBeat = -1;
    let lastRenderedScroll = -1;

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

    const getStaticRowBitmap = (rIdx: number, isPastRow: boolean): HTMLCanvasElement => {
      const key = `${rIdx}:${isPastRow ? 1 : 0}`;
      const hit = rowCache.get(key);
      if (hit) {
        rowCache.delete(key);
        rowCache.set(key, hit);
        return hit;
      }

      const off = document.createElement("canvas");
      off.width = Math.max(1, Math.floor(canvasDims.width * dpr));
      off.height = Math.max(1, Math.floor(bitmapHeight * dpr));
      const octx = off.getContext("2d");
      if (octx) {
        octx.scale(dpr, dpr);
        drawRow({
          ctx: octx,
          row: rows[rIdx],
          rowNotes: notesByRow[rIdx] ?? [],
          rowChords: chordsByRow[rIdx] ?? [],
          rowY: bleed,
          width: canvasDims.width,
          laneLeft,
          laneRight,
          numStrings,
          tuningNames: track.tuningNames,
          measureHasNotes,
          themeId: theme.id,
          vellum,
          spindle,
          c,
          monoFont,
          sansFont,
          isActiveRow: false,
          isPastRow,
          playheadBeat: isPastRow ? rows[rIdx].endBeat + 1 : -1,
        });
      }

      rowCache.set(key, off);
      if (rowCache.size > MAX_CACHED_ROWS) {
        const oldest = rowCache.keys().next().value;
        if (oldest !== undefined) rowCache.delete(oldest);
      }
      return off;
    };

    const renderFrame = (force = false) => {
      rafId = 0;
      if (disposed) return;

      const playing = isPlayingRef.current || engine.getIsPlaying();
      const playheadBeat = engine.getCurrentBeat();
      const outerRect = outerEl.getBoundingClientRect();
      const maxScroll = Math.max(0, totalContentHeight - canvasDims.height);
      const scrollOffset = Math.max(0, Math.min(maxScroll, -outerRect.top));

      // Skip identical frames when nothing moved
      if (
        !force &&
        Math.abs(playheadBeat - lastRenderedBeat) < 1e-5 &&
        Math.abs(scrollOffset - lastRenderedScroll) < 0.25
      ) {
        if (playing) {
          rafId = requestAnimationFrame(() => renderFrame(false));
        }
        return;
      }

      lastRenderedBeat = playheadBeat;
      lastRenderedScroll = scrollOffset;

      const activeRowIdx = findRowForBeat(playheadBeat);

      // Smoothly auto-scroll window when playing moves to a new row
      if (!playing) lastFollowedRowRef.current = -1;
      if (playing && activeRowIdx !== lastFollowedRowRef.current) {
        lastFollowedRowRef.current = activeRowIdx;
        const rowTopPage =
          window.scrollY + outerRect.top + topPad + activeRowIdx * stride;
        const rowBottomPage = rowTopPage + ROW_HEIGHT;
        const panel = outerEl.closest(".flex-col")?.querySelector("[data-performance]");
        const panelHeight = panel?.getBoundingClientRect().height ?? 0;
        const inset = panelHeight ? panelHeight + 12 : 32;
        const safeTop = window.scrollY + inset;
        const safeBottom = window.scrollY + window.innerHeight - 116;

        // Keep both handles visible when there is space. On short screens
        // the notation gets priority over the projecting ends.
        const spare = Math.max(0, safeBottom - safeTop - ROW_HEIGHT);
        const clearance = Math.min(bleed, spare / 2);
        if (rowTopPage - clearance < safeTop || rowBottomPage + clearance > safeBottom) {
          const padding = Math.min(40, spare - clearance);
          window.scrollTo({
            top: Math.max(0, rowTopPage - inset - padding),
            behavior: "smooth",
          });
        }
      }

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, canvasDims.width, canvasDims.height);

      const firstVisible = Math.max(
        0,
        Math.floor((scrollOffset - topPad - bleed) / stride)
      );
      const lastVisible = Math.min(
        rows.length - 1,
        Math.ceil((scrollOffset + canvasDims.height - topPad) / stride)
      );

      for (let rIdx = firstVisible; rIdx <= lastVisible; rIdx++) {
        const rowY = topPad + rIdx * stride - scrollOffset;
        const isActiveRow = rIdx === activeRowIdx;
        const isPastRow = rIdx < activeRowIdx;

        if (!isActiveRow) {
          const bmp = getStaticRowBitmap(rIdx, isPastRow);
          ctx.drawImage(bmp, 0, rowY - bleed, canvasDims.width, bitmapHeight);
        } else {
          drawRow({
            ctx,
            row: rows[rIdx],
            rowNotes: notesByRow[rIdx] ?? [],
            rowChords: chordsByRow[rIdx] ?? [],
            rowY,
            width: canvasDims.width,
            laneLeft,
            laneRight,
            numStrings,
            tuningNames: track.tuningNames,
            measureHasNotes,
            themeId: theme.id,
            vellum: activeVellum,
            spindle,
            c,
            monoFont,
            sansFont,
            isActiveRow: true,
            isPastRow: false,
            playheadBeat,
          });
        }
      }

      ctx.restore();

      if (playing) {
        rafId = requestAnimationFrame(() => renderFrame(false));
      }
    };

    const scheduleRender = (force = false) => {
      if (disposed) return;
      if (force) lastRenderedBeat = -1;
      if (rafId === 0) {
        rafId = requestAnimationFrame(() => renderFrame(force));
      }
    };

    scheduleRenderRef.current = () => scheduleRender(false);

    const onScroll = () => scheduleRender(false);
    const unsub = engine.subscribe(() => scheduleRender(false));
    window.addEventListener("scroll", onScroll, { passive: true });

    if (scrollStyle) {
      const roll = new Image();
      roll.onload = () => {
        if (disposed) return;
        spindle = roll;
        rowCache.clear();
        scheduleRender(true);
      };
      roll.src = blood ? "/themes/blood-spindle.webp" : "/themes/scroll-spindle.webp";
      const image = new Image();
      image.onload = () => {
        if (disposed) return;
        if (blood) {
          vellum = makeHide(ctx, image, canvasDims.width, ROW_HEIGHT, dpr, false);
          activeVellum = makeHide(ctx, image, canvasDims.width, ROW_HEIGHT, dpr, true);
        } else {
          vellum = makeVellum(ctx, image, c.rowBg);
          activeVellum = makeVellum(ctx, image, c.rowActiveBg);
        }
        rowCache.clear();
        scheduleRender(true);
      };
      image.src = blood ? "/themes/blood-hide.webp" : "/themes/vellum.webp";
    }

    scheduleRender(true);
    // Rebuild cached bitmaps after the browser swaps in local web fonts,
    // even if the transport is paused and the viewport hasn't moved.
    loadCanvasFonts().then(() => {
      rowCache.clear();
      scheduleRender(true);
    });

    return () => {
      disposed = true;
      scheduleRenderRef.current = () => {};
      if (rafId !== 0) cancelAnimationFrame(rafId);
      unsub();
      window.removeEventListener("scroll", onScroll);
      rowCache.clear();
    };
  }, [
    song,
    track,
    engine,
    rows,
    notesByRow,
    chordsByRow,
    laneLeft,
    laneRight,
    canvasDims,
    totalContentHeight,
    topPad,
    stride,
    blood,
    scrollStyle,
    theme,
    measureHasNotes,
  ]);

  const pointerToBeat = (clientX: number, clientY: number): number | null => {
    const outerEl = outerRef.current;
    if (!outerEl || rows.length === 0) return null;

    const outerRect = outerEl.getBoundingClientRect();
    const localX = clientX - outerRect.left;
    const worldY = clientY - outerRect.top;
    if (localX < laneLeft) return null;

    // Split the space between staves so a lifted edge selects its own row.
    const rawRowIdx = Math.floor((worldY - topPad + (scrollStyle ? rowGap / 2 : 0)) / stride);
    const rowIdx = Math.max(0, Math.min(rows.length - 1, rawRowIdx));
    const row = rows[rowIdx];

    const beat = rowXToBeat(row, localX);
    return Math.max(row.startBeat, Math.min(row.endBeat, beat));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const beat = pointerToBeat(e.clientX, e.clientY);
    if (beat === null) return;
    isDraggingRef.current = true;
    didDragMoveRef.current = false;
    lastDragBeatRef.current = beat;
    e.currentTarget.setPointerCapture(e.pointerId);
    onSeek(beat);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current) return;
    const beat = pointerToBeat(e.clientX, e.clientY);
    if (beat !== null) {
      didDragMoveRef.current = true;
      lastDragBeatRef.current = beat;
      if (onSeekPreview) onSeekPreview(beat);
      else onSeek(beat);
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
    if (didDragMoveRef.current) {
      didDragMoveRef.current = false;
      onSeek(lastDragBeatRef.current);
    }
  };

  return (
    <div
      ref={outerRef}
      className="tab-sheet relative w-full select-none"
      style={{ height: totalContentHeight, contain: "layout style" }}
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="sticky top-0 left-0 block w-full cursor-pointer touch-pan-y"
        style={{ height: canvasDims.height }}
      />
    </div>
  );
});
