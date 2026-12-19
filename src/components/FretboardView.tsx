"use client";

import React, { useEffect, useRef, useState } from "react";
import { FlipHorizontal2 } from "lucide-react";
import { TabPlaybackEngine } from "@/lib/audio/playbackEngine";
import { TabSong, TabTrack } from "@/lib/tab/types";
import { TabTheme } from "@/lib/theme";

interface FretboardViewProps {
  song: TabSong;
  track: TabTrack;
  engine: TabPlaybackEngine;
  theme: TabTheme;
  leftHanded?: boolean;
  onToggleLeftHanded?: () => void;
}

const GUTTER_WIDTH = 64;
const NUM_FRETS = 22;
const FRET_BAR_HEIGHT = 24;
const TOP_PADDING = 16;
const BOTTOM_PADDING = 14;

const SINGLE_INLAYS = new Set([3, 5, 7, 9, 15, 17, 19, 21]);
const DOUBLE_INLAYS = new Set([12]);

export const FretboardView: React.FC<FretboardViewProps> = ({
  song,
  track,
  engine,
  theme,
  leftHanded = false,
  onToggleLeftHanded,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const woodImgRef = useRef<HTMLImageElement | null>(null);
  const [size, setSize] = useState({ width: 1000, height: 175 });

  useEffect(() => {
    const img = new Image();
    img.src = "/textures/fretboard-grain.png";
    img.onload = () => {
      woodImgRef.current = img;
    };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({
          width: Math.floor(rect.width),
          height: Math.floor(rect.height),
        });
      }
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let rafId = 0;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const c = theme.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(size.width * dpr);
    canvas.height = Math.floor(size.height * dpr);

    const numStrings = Math.max(4, track.tuningMidi.length);
    const boardHeight = Math.max(80, size.height - FRET_BAR_HEIGHT);
    const stringTop = TOP_PADDING;
    const stringBottom = boardHeight - BOTTOM_PADDING;
    const stringSpacing =
      (stringBottom - stringTop) / Math.max(1, numStrings - 1);

    const gutterLeft = leftHanded ? size.width - GUTTER_WIDTH : 0;
    const gutterBorderX = leftHanded ? gutterLeft + 0.5 : GUTTER_WIDTH - 0.5;
    const gutterCenterX = gutterLeft + GUTTER_WIDTH / 2;
    const stringGutterEdge = leftHanded ? gutterLeft : GUTTER_WIDTH;

    const nutX = leftHanded
      ? size.width - GUTTER_WIDTH - 18
      : GUTTER_WIDTH + 18;
    const bridgeX = leftHanded ? 14 : size.width - 14;
    const boardLeft = Math.min(nutX, bridgeX);
    const boardRight = Math.max(nutX, bridgeX);
    const boardSpan = Math.max(200, boardRight - boardLeft);
    const fretDir = leftHanded ? -1 : 1;

    const fretXs: number[] = [nutX];
    let weightSum = 0;
    const weights: number[] = [];
    for (let f = 1; f <= NUM_FRETS; f++) {
      const w = Math.pow(0.972, f - 1);
      weights.push(w);
      weightSum += w;
    }
    let acc = nutX;
    for (let f = 0; f < NUM_FRETS; f++) {
      acc += fretDir * (weights[f] / weightSum) * boardSpan;
      fretXs.push(acc);
    }

    const getFretCenterX = (fret: number): number => {
      if (fret <= 0) return nutX - fretDir;
      const clamped = Math.min(NUM_FRETS, fret);
      return (fretXs[clamped - 1] + fretXs[clamped]) / 2;
    };

    const monoFont =
      getComputedStyle(document.documentElement)
        .getPropertyValue("--font-mono")
        .trim() || "ui-monospace, SFMono-Regular, Menlo, monospace";
    const sansFont =
      getComputedStyle(document.documentElement)
        .getPropertyValue("--font-sans")
        .trim() || "ui-sans-serif, system-ui, sans-serif";

    let woodPattern: CanvasPattern | null = null;

    const render = () => {
      const playheadBeat = engine.getCurrentBeat();

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Fretboard background + tactile woodgrain & subtle radiused edge shading
      ctx.fillStyle = c.neckBg;
      ctx.fillRect(0, 0, size.width, boardHeight);

      ctx.fillStyle = c.neckBoardBg;
      ctx.fillRect(boardLeft, 4, boardRight - boardLeft, boardHeight - 8);

      const woodImg = woodImgRef.current;
      if (!woodPattern && woodImg && woodImg.complete && woodImg.naturalWidth > 0) {
        woodPattern = ctx.createPattern(woodImg, "repeat");
      }
      if (woodPattern) {
        ctx.save();
        ctx.globalCompositeOperation = "soft-light";
        ctx.globalAlpha = 0.15;
        ctx.fillStyle = woodPattern;
        ctx.fillRect(boardLeft, 4, boardRight - boardLeft, boardHeight - 8);
        ctx.restore();
      }

      // Subtle vertical curvature sheen (darkened edges, gentle center lift)
      const boardGrad = ctx.createLinearGradient(0, 4, 0, boardHeight - 4);
      boardGrad.addColorStop(0, "rgba(0, 0, 0, 0.22)");
      boardGrad.addColorStop(0.22, "rgba(255, 255, 255, 0.025)");
      boardGrad.addColorStop(0.5, "rgba(255, 255, 255, 0.04)");
      boardGrad.addColorStop(0.78, "rgba(255, 255, 255, 0.015)");
      boardGrad.addColorStop(1, "rgba(0, 0, 0, 0.26)");
      ctx.fillStyle = boardGrad;
      ctx.fillRect(boardLeft, 4, boardRight - boardLeft, boardHeight - 8);

      // 2. Fret inlays
      const midY = (stringTop + stringBottom) / 2;
      ctx.fillStyle = c.inlay;
      for (let f = 1; f <= NUM_FRETS; f++) {
        const cx = getFretCenterX(f);
        if (SINGLE_INLAYS.has(f + track.capo)) {
          ctx.beginPath();
          ctx.arc(cx, midY, 4, 0, Math.PI * 2);
          ctx.fill();
        } else if (DOUBLE_INLAYS.has(f + track.capo)) {
          const offset = stringSpacing * 1.05;
          ctx.beginPath();
          ctx.arc(cx, midY - offset, 4, 0, Math.PI * 2);
          ctx.arc(cx, midY + offset, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3. Fret wires + nut
      for (let f = 0; f <= NUM_FRETS; f++) {
        const fx = Math.round(fretXs[f]) + 0.5;
        ctx.strokeStyle = f === 0 ? c.nutWire : c.fretWire;
        ctx.lineWidth = f === 0 ? 3 : 1;
        ctx.beginPath();
        ctx.moveTo(fx, 4);
        ctx.lineTo(fx, boardHeight - 4);
        ctx.stroke();
      }

      // 4. Strings
      for (let s = 0; s < numStrings; s++) {
        const sy = Math.round(stringTop + s * stringSpacing) + 0.5;
        const thickness = 0.85 + (s / Math.max(1, numStrings - 1)) * 1.1;
        ctx.strokeStyle = c.neckString;
        ctx.lineWidth = thickness;
        ctx.beginPath();
        ctx.moveTo(stringGutterEdge, sy);
        ctx.lineTo(bridgeX, sy);
        ctx.stroke();
      }

      // Fret zero is the capo. Inlays above use physical fret numbers.
      if (track.capo > 0) {
        ctx.fillStyle = c.accent;
        ctx.fillRect(nutX - 3, 4, 6, boardHeight - 8);
      }

      // 5. Find active, holding, and upcoming notes
      const notes = track.notes;
      let lo = 0;
      let hi = notes.length;
      const searchStart = playheadBeat - 8;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (notes[mid].startBeat < searchStart) lo = mid + 1;
        else hi = mid;
      }

      interface BoardMarker {
        stringIndex: number;
        fret: number;
        state: "attack" | "hold" | "next";
        isDead: boolean;
        attackAge: number;
      }

      const activeByString = new Map<number, BoardMarker>();
      const nextNotes: BoardMarker[] = [];
      let firstNextBeat: number | null = null;

      for (let i = lo; i < notes.length; i++) {
        const n = notes[i];
        if (n.startBeat > playheadBeat + 2.5) break;

        const isActive =
          playheadBeat >= n.startBeat - 0.025 &&
          playheadBeat <= n.startBeat + n.durationBeats;

        if (isActive) {
          const attackWindow = Math.min(Math.max(n.durationBeats * 0.45, 0.16), 0.34);
          const age = Math.max(0, playheadBeat - n.startBeat);
          const isAttack = !n.isTiedContinuation && age <= attackWindow;

          activeByString.set(n.stringIndex, {
            stringIndex: n.stringIndex,
            fret: n.fret,
            state: isAttack ? "attack" : "hold",
            isDead: n.isDead,
            attackAge: Math.min(1, age / Math.max(0.05, attackWindow)),
          });
        } else if (n.startBeat > playheadBeat + 0.025 && !n.isTiedContinuation) {
          if (firstNextBeat === null) {
            firstNextBeat = n.startBeat;
          }
          if (Math.abs(n.startBeat - firstNextBeat) < 0.06) {
            nextNotes.push({
              stringIndex: n.stringIndex,
              fret: n.fret,
              state: "next",
              isDead: n.isDead,
              attackAge: 0,
            });
          }
        }
      }

      // Draw Next-note hollow preview circles
      for (const m of nextNotes) {
        if (m.isDead) continue;
        const existing = activeByString.get(m.stringIndex);
        if (existing && existing.fret === m.fret) continue;

        const cx = getFretCenterX(m.fret);
        const cy = stringTop + m.stringIndex * stringSpacing;

        ctx.save();
        ctx.strokeStyle = c.previewRing;
        ctx.fillStyle = c.neckBoardBg;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.font = `600 10px ${monoFont}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = c.previewText;
        ctx.fillText(String(m.fret), cx, cy + 0.5);
        ctx.restore();
      }

      // Draw Active (Attack = Accent, Hold = Hold color) circles
      for (const m of activeByString.values()) {
        const cx = getFretCenterX(m.fret);
        const cy = stringTop + m.stringIndex * stringSpacing;

        if (m.isDead) {
          ctx.save();
          ctx.font = `700 13px ${monoFont}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = c.accent;
          ctx.fillText("×", nutX - fretDir, cy);
          ctx.restore();
          continue;
        }

        const isAttack = m.state === "attack";
        const fill = isAttack ? c.accent : c.hold;
        const glow = isAttack ? c.accentGlow : c.holdGlow;

        ctx.save();
        ctx.strokeStyle = isAttack ? c.accentGlow : c.holdGlow;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(bridgeX, cy);
        ctx.stroke();

        if (isAttack) {
          const haloRadius = 10 + m.attackAge * 7;
          ctx.globalAlpha = (1 - m.attackAge) * 0.5;
          ctx.strokeStyle = c.accent;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(cx, cy, haloRadius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        ctx.shadowColor = glow;
        ctx.shadowBlur = isAttack ? 12 : 7;
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(cx, cy, isAttack ? 10 : 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.font = `700 11px ${monoFont}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = c.bg;
        ctx.fillText(String(m.fret), cx, cy + 0.5);
      }

      // 6. Tuning gutter (left in right-handed mode, right in left-handed mode)
      ctx.fillStyle = c.gutterBg;
      ctx.fillRect(gutterLeft, 0, GUTTER_WIDTH, size.height);
      ctx.strokeStyle = c.gutterBorder;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(gutterBorderX, 0);
      ctx.lineTo(gutterBorderX, size.height);
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let s = 0; s < numStrings; s++) {
        const sy = stringTop + s * stringSpacing;
        const rawLabel = track.tuningNames[s] ?? "E";
        const baseNote = rawLabel[0];
        const accidental = rawLabel.slice(1);
        const isStringActive = activeByString.has(s);

        if (accidental) {
          ctx.font = `500 13px ${sansFont}`;
          ctx.fillStyle = isStringActive ? c.accent : c.tuningActiveText;
          ctx.fillText(baseNote, gutterCenterX - 4, sy + 0.5);
          ctx.font = `500 10px ${sansFont}`;
          ctx.fillStyle = isStringActive ? c.accent : c.tuningAccidental;
          ctx.fillText(accidental, gutterCenterX + 5, sy + 1);
        } else {
          ctx.font = `500 13px ${sansFont}`;
          ctx.fillStyle = isStringActive ? c.accent : c.tuningActiveText;
          ctx.fillText(baseNote, gutterCenterX, sy + 0.5);
        }
      }

      // 7. Bottom fret-number ruler strip
      ctx.fillStyle = c.rulerBg;
      ctx.fillRect(0, boardHeight, size.width, FRET_BAR_HEIGHT);

      ctx.strokeStyle = c.gutterBorder;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, boardHeight + 0.5);
      ctx.lineTo(size.width, boardHeight + 0.5);
      ctx.moveTo(0, size.height - 0.5);
      ctx.lineTo(size.width, size.height - 0.5);
      ctx.moveTo(gutterBorderX, boardHeight);
      ctx.lineTo(gutterBorderX, size.height);
      ctx.stroke();

      ctx.font = `500 11px ${monoFont}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const rulerY = boardHeight + FRET_BAR_HEIGHT / 2 + 0.5;

      const activeFrets = new Set<number>();
      for (const m of activeByString.values()) {
        if (!m.isDead) activeFrets.add(m.fret);
      }

      for (let f = 0; f <= NUM_FRETS; f++) {
        const cx = getFretCenterX(f);
        ctx.fillStyle = activeFrets.has(f) ? c.accent : c.rulerText;
        ctx.fillText(String(f), cx, rulerY);
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [song, track, engine, size, theme, leftHanded]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full select-none overflow-hidden bg-ink-1"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
      <div
        className={`pointer-events-none absolute top-2.5 hidden sm:flex items-center gap-3.5 rounded-md px-2.5 py-1 bg-ink-1/90 border border-line text-[11px] text-fg-2 ${
          leftHanded ? "left-3.5" : "right-3.5"
        }`}
      >
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: theme.canvas.accent }} />
          Attack
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: theme.canvas.hold }} />
          Hold
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full border border-fg-1/60" />
          Next
        </span>
      </div>
      {onToggleLeftHanded && (
        <button
          type="button"
          onClick={onToggleLeftHanded}
          aria-pressed={leftHanded}
          aria-label={
            leftHanded
              ? "Switch fretboard to right-handed"
              : "Flip fretboard for left-handed players"
          }
          title={
            leftHanded
              ? "Left-handed fretboard — click to flip to right-handed"
              : "Right-handed fretboard — click to flip for left-handed"
          }
          style={{ width: GUTTER_WIDTH, height: FRET_BAR_HEIGHT }}
          className={`absolute bottom-0 flex items-center justify-center gap-1 font-mono text-[10px] font-medium tracking-[0.04em] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-amber/70 ${
            leftHanded
              ? "right-0 text-amber hover:bg-amber/10"
              : "left-0 text-fg-2 hover:bg-fg-0/[0.06] hover:text-fg-0"
          }`}
        >
          <FlipHorizontal2 className="h-3 w-3 shrink-0" strokeWidth={2} />
          <span>{leftHanded ? "LH" : "RH"}</span>
        </button>
      )}
    </div>
  );
};
