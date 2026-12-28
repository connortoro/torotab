"use client";

import React, { useEffect, useRef, useState } from "react";
import { FlipHorizontal2 } from "lucide-react";
import { TabPlaybackEngine } from "@/lib/audio/playbackEngine";
import { TabSong, TabTrack } from "@/lib/tab/types";
import { FRET_FONT, loadCanvasFonts, TabTheme } from "@/lib/theme";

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

// Shared cached woodgrain image across mounts
let sharedWoodImg: HTMLImageElement | null = null;
let sharedWoodReady = false;
const woodReadyCallbacks = new Set<() => void>();

function ensureWoodImage(onLoad: () => void) {
  if (sharedWoodReady && sharedWoodImg) {
    onLoad();
    return () => {};
  }
  woodReadyCallbacks.add(onLoad);
  if (!sharedWoodImg && typeof window !== "undefined") {
    const img = new Image();
    img.src = "/textures/fretboard-grain.png";
    img.onload = () => {
      sharedWoodImg = img;
      sharedWoodReady = true;
      for (const cb of woodReadyCallbacks) cb();
      woodReadyCallbacks.clear();
    };
    sharedWoodImg = img;
  }
  return () => {
    woodReadyCallbacks.delete(onLoad);
  };
}

interface BoardMarker {
  stringIndex: number;
  fret: number;
  state: "attack" | "hold" | "next";
  isDead: boolean;
  attackAge: number;
}

export const FretboardView: React.FC<FretboardViewProps> = React.memo(function FretboardView({
  song,
  track,
  engine,
  theme,
  leftHanded = false,
  onToggleLeftHanded,
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [woodLoaded, setWoodLoaded] = useState(sharedWoodReady);
  const [size, setSize] = useState({ width: 1000, height: 175 });

  useEffect(() => {
    return ensureWoodImage(() => setWoodLoaded(true));
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const w = Math.floor(el.clientWidth);
      const h = Math.floor(el.clientHeight);
      if (w > 0 && h > 0) {
        setSize((prev) =>
          prev.width === w && prev.height === h ? prev : { width: w, height: h }
        );
      }
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let rafId = 0;
    let disposed = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const c = theme.canvas;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.floor(size.width * dpr);
    const targetH = Math.floor(size.height * dpr);
    if (canvas.width !== targetW) canvas.width = targetW;
    if (canvas.height !== targetH) canvas.height = targetH;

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

    const style = getComputedStyle(document.documentElement);
    const monoFont =
      style.getPropertyValue("--font-mono").trim() ||
      "ui-monospace, SFMono-Regular, Menlo, monospace";
    const sansFont =
      style.getPropertyValue("--font-sans").trim() ||
      "ui-sans-serif, system-ui, sans-serif";

    // Pre-render the ENTIRE static fretboard (woodgrain soft-light + gradient + inlays + frets + strings + gutter + ruler) ONCE!
    const staticCanvas = document.createElement("canvas");
    staticCanvas.width = Math.max(1, targetW);
    staticCanvas.height = Math.max(1, targetH);
    const sctx = staticCanvas.getContext("2d");
    if (sctx) {
      sctx.scale(dpr, dpr);

      // 1. Background + woodgrain + vertical curvature
      sctx.fillStyle = c.neckBg;
      sctx.fillRect(0, 0, size.width, boardHeight);

      sctx.fillStyle = c.neckBoardBg;
      sctx.fillRect(boardLeft, 4, boardRight - boardLeft, boardHeight - 8);

      if ((theme.id === "nord" || theme.id === "folio") && sharedWoodReady && sharedWoodImg && sharedWoodImg.naturalWidth > 0) {
        const woodPattern = sctx.createPattern(sharedWoodImg, "repeat");
        if (woodPattern) {
          sctx.save();
          sctx.globalCompositeOperation = "soft-light";
          sctx.globalAlpha = theme.id === "folio" ? 0.48 : 0.15;
          sctx.fillStyle = woodPattern;
          sctx.fillRect(boardLeft, 4, boardRight - boardLeft, boardHeight - 8);
          sctx.restore();
        }
      }

      const boardGrad = sctx.createLinearGradient(0, 4, 0, boardHeight - 4);
      boardGrad.addColorStop(0, "rgba(0, 0, 0, 0.22)");
      boardGrad.addColorStop(0.22, "rgba(255, 255, 255, 0.025)");
      boardGrad.addColorStop(0.5, "rgba(255, 255, 255, 0.04)");
      boardGrad.addColorStop(0.78, "rgba(255, 255, 255, 0.015)");
      boardGrad.addColorStop(1, "rgba(0, 0, 0, 0.26)");
      sctx.fillStyle = boardGrad;
      sctx.fillRect(boardLeft, 4, boardRight - boardLeft, boardHeight - 8);

      // 2. Fret inlays
      const midY = (stringTop + stringBottom) / 2;
      sctx.fillStyle = c.inlay;
      const inlay = (x: number, y: number) => {
        if (theme.id === "pulse") {
          for (const dx of [-4, 0, 4]) sctx.fillRect(x + dx - 1, y - 2, 2, 4);
        } else if (theme.id === "folio" || theme.id === "dusk") {
          const waist = theme.id === "folio" ? 2.5 : 1.2;
          sctx.beginPath();
          sctx.moveTo(x, y - 7);
          sctx.quadraticCurveTo(x + waist, y - waist, x + 5, y);
          sctx.quadraticCurveTo(x + waist, y + waist, x, y + 7);
          sctx.quadraticCurveTo(x - waist, y + waist, x - 5, y);
          sctx.quadraticCurveTo(x - waist, y - waist, x, y - 7);
          sctx.fill();
        } else {
          sctx.beginPath();
          sctx.arc(x, y, 4, 0, Math.PI * 2);
          sctx.fill();
        }
      };
      for (let f = 1; f <= NUM_FRETS; f++) {
        const cx = getFretCenterX(f);
        if (SINGLE_INLAYS.has(f + track.capo)) {
          inlay(cx, midY);
        } else if (DOUBLE_INLAYS.has(f + track.capo)) {
          const offset = stringSpacing * 1.05;
          inlay(cx, midY - offset);
          inlay(cx, midY + offset);
        }
      }

      // 3. Fret wires + nut
      sctx.strokeStyle = c.fretWire;
      sctx.lineWidth = 1;
      sctx.beginPath();
      for (let f = 1; f <= NUM_FRETS; f++) {
        const fx = Math.round(fretXs[f]) + 0.5;
        sctx.moveTo(fx, 4);
        sctx.lineTo(fx, boardHeight - 4);
      }
      sctx.stroke();

      const nutLineX = Math.round(fretXs[0]) + 0.5;
      sctx.strokeStyle = c.nutWire;
      sctx.lineWidth = 3;
      sctx.beginPath();
      sctx.moveTo(nutLineX, 4);
      sctx.lineTo(nutLineX, boardHeight - 4);
      sctx.stroke();

      // 4. Strings
      for (let s = 0; s < numStrings; s++) {
        const sy = Math.round(stringTop + s * stringSpacing) + 0.5;
        const thickness = 0.85 + (s / Math.max(1, numStrings - 1)) * 1.1;
        sctx.strokeStyle = c.neckString;
        sctx.lineWidth = thickness;
        sctx.beginPath();
        sctx.moveTo(stringGutterEdge, sy);
        sctx.lineTo(bridgeX, sy);
        sctx.stroke();
      }

      if (track.capo > 0) {
        sctx.fillStyle = c.accent;
        sctx.fillRect(nutX - 3, 4, 6, boardHeight - 8);
      }

      // 5. Static gutter chrome & bottom ruler chrome
      sctx.fillStyle = c.gutterBg;
      sctx.fillRect(gutterLeft, 0, GUTTER_WIDTH, size.height);
      sctx.fillStyle = c.rulerBg;
      sctx.fillRect(0, boardHeight, size.width, FRET_BAR_HEIGHT);

      sctx.strokeStyle = c.gutterBorder;
      sctx.lineWidth = 1;
      sctx.beginPath();
      sctx.moveTo(gutterBorderX, 0);
      sctx.lineTo(gutterBorderX, size.height);
      sctx.moveTo(0, boardHeight + 0.5);
      sctx.lineTo(size.width, boardHeight + 0.5);
      sctx.moveTo(0, size.height - 0.5);
      sctx.lineTo(size.width, size.height - 0.5);
      sctx.stroke();
    }

    // When two-digit labels would touch, keep the numbers at the inlays.
    const compactRuler = theme.id !== "nord" &&
      Math.abs(getFretCenterX(NUM_FRETS) - getFretCenterX(NUM_FRETS - 1)) < 16;
    const activeByString = new Map<number, BoardMarker>();
    const activeFrets = new Set<number>();
    const nextNotes: BoardMarker[] = [];
    const rulerY = boardHeight + FRET_BAR_HEIGHT / 2 + 0.5;
    let lastRenderedBeat = -1;

    const renderFrame = (force = false) => {
      rafId = 0;
      if (disposed) return;

      const playing = engine.getIsPlaying();
      const playheadBeat = engine.getCurrentBeat();

      if (!force && Math.abs(playheadBeat - lastRenderedBeat) < 1e-5) {
        if (playing) rafId = requestAnimationFrame(() => renderFrame(false));
        return;
      }
      lastRenderedBeat = playheadBeat;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Blit entire static neck in ONE GPU copy!
      ctx.drawImage(staticCanvas, 0, 0, size.width, size.height);

      // Find active, holding, and upcoming notes
      const notes = track.notes;
      let lo = 0;
      let hi = notes.length;
      const searchStart = playheadBeat - 8;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (notes[mid].startBeat < searchStart) lo = mid + 1;
        else hi = mid;
      }

      activeByString.clear();
      activeFrets.clear();
      nextNotes.length = 0;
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
          if (!n.isDead) activeFrets.add(n.fret);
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

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      // Draw Next-note hollow preview circles
      for (let i = 0; i < nextNotes.length; i++) {
        const m = nextNotes[i];
        if (m.isDead) continue;
        const existing = activeByString.get(m.stringIndex);
        if (existing && existing.fret === m.fret) continue;

        const cx = getFretCenterX(m.fret);
        const cy = stringTop + m.stringIndex * stringSpacing;

        ctx.strokeStyle = c.previewRing;
        ctx.fillStyle = c.neckBoardBg;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.font = `700 11px ${FRET_FONT}`;
        ctx.fillStyle = c.previewText;
        ctx.fillText(String(m.fret), cx, cy + 0.5);
      }

      // Draw Active (Attack = Accent, Hold = Hold color) circles — crisp layered glow, no shadowBlur!
      for (const m of activeByString.values()) {
        const cx = getFretCenterX(m.fret);
        const cy = stringTop + m.stringIndex * stringSpacing;

        if (m.isDead) {
          ctx.font = `700 13px ${monoFont}`;
          ctx.fillStyle = c.accent;
          ctx.fillText("×", nutX - fretDir, cy);
          continue;
        }

        const isAttack = m.state === "attack";
        const fill = isAttack ? c.accent : c.hold;
        const glow = isAttack ? c.accentGlow : c.holdGlow;

        ctx.strokeStyle = glow;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(bridgeX, cy);
        ctx.stroke();

        if (isAttack) {
          const haloRadius = 10 + m.attackAge * 7;
          ctx.save();
          ctx.globalAlpha = (1 - m.attackAge) * 0.5;
          ctx.strokeStyle = c.accent;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(cx, cy, haloRadius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Fast concentric glow halo instead of expensive Gaussian shadowBlur
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, cy, isAttack ? 14.5 : 12.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(cx, cy, isAttack ? 10 : 9, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = `700 13px ${FRET_FONT}`;
        ctx.fillStyle = c.bg;
        ctx.fillText(String(m.fret), cx, cy + 0.5);
      }

      // Tuning gutter labels (highlight active strings)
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

      // Bottom fret-number ruler labels
      ctx.font = `500 11px ${monoFont}`;
      for (let f = 0; f <= NUM_FRETS; f++) {
        const cx = getFretCenterX(f);
        if (
          compactRuler && f > 0 &&
          (f === 1 || (!SINGLE_INLAYS.has(f + track.capo) && !DOUBLE_INLAYS.has(f + track.capo)))
        ) {
          ctx.fillStyle = activeFrets.has(f) ? c.accent : c.gutterBorder;
          ctx.fillRect(Math.round(cx), rulerY - 2, 1, 4);
          continue;
        }
        ctx.fillStyle = activeFrets.has(f) ? c.accent : c.rulerText;
        ctx.fillText(String(f), cx, rulerY);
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

    const unsub = engine.subscribe(() => scheduleRender(false));
    scheduleRender(true);
    loadCanvasFonts().then(() => scheduleRender(true));

    return () => {
      disposed = true;
      if (rafId !== 0) cancelAnimationFrame(rafId);
      unsub();
    };
  }, [song, track, engine, size, theme, leftHanded, woodLoaded]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full select-none overflow-hidden bg-ink-1"
      style={{ contain: "strict" }}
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
});
