export type ThemeId = "leaf" | "indigo" | "coral" | "amber";

export interface TabTheme {
  id: ThemeId;
  label: string;
  swatch: string;
  css: {
    ink0: string;
    ink1: string;
    ink2: string;
    line: string;
    line2: string;
    fg0: string;
    fg1: string;
    fg2: string;
    fg3: string;
    accent: string;
    accentHi: string;
    alert: string;
  };
  canvas: {
    bg: string;
    rowBg: string;
    rowActiveBg: string;
    gutterBg: string;
    gutterActiveBg: string;
    rowBorder: string;
    rowActiveBorder: string;
    gutterBorder: string;
    stringLine: string;
    stringLineActive: string;
    barline: string;
    beatTick: string;
    barNum: string;
    sectionText: string;
    restText: string;
    tuningText: string;
    tuningActiveText: string;
    tuningAccidental: string;
    accent: string;
    accentGlow: string;
    hold: string;
    holdGlow: string;
    sustainUpcoming: string;
    sustainPast: string;
    chordText: string;
    chordPastText: string;
    chordPastBar: string;
    noteUpcoming: string;
    notePast: string;
    noteRinging: string;
    noteTied: string;
    slurUpcoming: string;
    slurPast: string;
    neckBg: string;
    neckBoardBg: string;
    fretWire: string;
    nutWire: string;
    neckString: string;
    inlay: string;
    rulerBg: string;
    rulerText: string;
    previewRing: string;
    previewText: string;
  };
}

export const THEMES: Record<ThemeId, TabTheme> = {
  leaf: {
    id: "leaf",
    label: "Leaf",
    swatch: "#3fb950",
    css: {
      ink0: "#0a0a0a",
      ink1: "#111111",
      ink2: "#1a1a1a",
      line: "#262626",
      line2: "#3a3a3a",
      fg0: "#fafafa",
      fg1: "#d4d4d4",
      fg2: "#a3a3a3",
      fg3: "#5c5c5c",
      accent: "#3fb950",
      accentHi: "#56d364",
      alert: "#f85149",
    },
    canvas: {
      bg: "#0a0a0a",
      rowBg: "#0d0d0d",
      rowActiveBg: "#101410",
      gutterBg: "#0f0f0f",
      gutterActiveBg: "#121712",
      rowBorder: "#1f1f1f",
      rowActiveBorder: "#2e2e2e",
      gutterBorder: "#232323",
      stringLine: "#262626",
      stringLineActive: "#333333",
      barline: "#3d3d3d",
      beatTick: "#4a4a4a",
      barNum: "#8f8f8f",
      sectionText: "#c2c2c2",
      restText: "#5e5e5e",
      tuningText: "#a3a3a3",
      tuningActiveText: "#fafafa",
      tuningAccidental: "#7a7a7a",
      accent: "#3fb950",
      accentGlow: "rgba(63, 185, 80, 0.40)",
      hold: "#58a6ff",
      holdGlow: "rgba(88, 166, 255, 0.35)",
      sustainUpcoming: "#2ea043",
      sustainPast: "#333333",
      chordText: "#56d364",
      chordPastText: "#7a7a7a",
      chordPastBar: "#1f4d29",
      noteUpcoming: "#fafafa",
      notePast: "#707070",
      noteRinging: "#56d364",
      noteTied: "#555555",
      slurUpcoming: "#b3b3b3",
      slurPast: "#4d4d4d",
      neckBg: "#111111",
      neckBoardBg: "#161616",
      fretWire: "#2e2e2e",
      nutWire: "#8a8a8a",
      neckString: "#4a4a4a",
      inlay: "rgba(255, 255, 255, 0.10)",
      rulerBg: "#141414",
      rulerText: "#9a9a9a",
      previewRing: "rgba(250, 250, 250, 0.40)",
      previewText: "rgba(250, 250, 250, 0.70)",
    },
  },
  indigo: {
    id: "indigo",
    label: "Indigo",
    swatch: "#8b8dff",
    css: {
      ink0: "#0c0d10",
      ink1: "#13141a",
      ink2: "#1b1d24",
      line: "#262832",
      line2: "#383b48",
      fg0: "#f5f6fa",
      fg1: "#cfd2dc",
      fg2: "#9ea2b3",
      fg3: "#585c6b",
      accent: "#8b8dff",
      accentHi: "#a5a7ff",
      alert: "#ff6b7a",
    },
    canvas: {
      bg: "#0c0d10",
      rowBg: "#0f1014",
      rowActiveBg: "#12131c",
      gutterBg: "#111217",
      gutterActiveBg: "#15161f",
      rowBorder: "#1e2029",
      rowActiveBorder: "#2d3040",
      gutterBorder: "#22242e",
      stringLine: "#252833",
      stringLineActive: "#323646",
      barline: "#3b3f50",
      beatTick: "#474c5e",
      barNum: "#8b90a3",
      sectionText: "#c0c4d2",
      restText: "#5a5f70",
      tuningText: "#a2a7b8",
      tuningActiveText: "#f5f6fa",
      tuningAccidental: "#767b8e",
      accent: "#8b8dff",
      accentGlow: "rgba(139, 141, 255, 0.42)",
      hold: "#f0b64a",
      holdGlow: "rgba(240, 182, 74, 0.35)",
      sustainUpcoming: "#6e71e8",
      sustainPast: "#343848",
      chordText: "#b4b6ff",
      chordPastText: "#767b8e",
      chordPastBar: "#33357a",
      noteUpcoming: "#f5f6fa",
      notePast: "#6c7184",
      noteRinging: "#a5a7ff",
      noteTied: "#4f5466",
      slurUpcoming: "#aeb2c2",
      slurPast: "#4a4f60",
      neckBg: "#13141a",
      neckBoardBg: "#181a21",
      fretWire: "#2c2f3b",
      nutWire: "#8b90a3",
      neckString: "#474c5e",
      inlay: "rgba(200, 205, 255, 0.10)",
      rulerBg: "#16171e",
      rulerText: "#9ea2b3",
      previewRing: "rgba(245, 246, 250, 0.40)",
      previewText: "rgba(245, 246, 250, 0.70)",
    },
  },
  coral: {
    id: "coral",
    label: "Coral",
    swatch: "#ff6a55",
    css: {
      ink0: "#0c0a09",
      ink1: "#141211",
      ink2: "#1c1917",
      line: "#292524",
      line2: "#3d3836",
      fg0: "#fafaf9",
      fg1: "#d6d3d1",
      fg2: "#a8a29e",
      fg3: "#57534e",
      accent: "#ff6a55",
      accentHi: "#ff8775",
      alert: "#ff4d4f",
    },
    canvas: {
      bg: "#0c0a09",
      rowBg: "#0f0d0c",
      rowActiveBg: "#15100e",
      gutterBg: "#12100f",
      gutterActiveBg: "#181210",
      rowBorder: "#221f1d",
      rowActiveBorder: "#332e2b",
      gutterBorder: "#262220",
      stringLine: "#292524",
      stringLineActive: "#36312e",
      barline: "#403a37",
      beatTick: "#4d4643",
      barNum: "#928b86",
      sectionText: "#c9c4c0",
      restText: "#5f5955",
      tuningText: "#aaa39e",
      tuningActiveText: "#fafaf9",
      tuningAccidental: "#7d7672",
      accent: "#ff6a55",
      accentGlow: "rgba(255, 106, 85, 0.42)",
      hold: "#5ec8f0",
      holdGlow: "rgba(94, 200, 240, 0.35)",
      sustainUpcoming: "#e0563f",
      sustainPast: "#36312e",
      chordText: "#ff9d8c",
      chordPastText: "#7d7672",
      chordPastBar: "#6b2a20",
      noteUpcoming: "#fafaf9",
      notePast: "#736c68",
      noteRinging: "#ff8775",
      noteTied: "#57514d",
      slurUpcoming: "#b5afab",
      slurPast: "#4f4946",
      neckBg: "#141211",
      neckBoardBg: "#1a1716",
      fretWire: "#2f2a28",
      nutWire: "#928b86",
      neckString: "#4d4643",
      inlay: "rgba(255, 240, 230, 0.10)",
      rulerBg: "#171413",
      rulerText: "#a8a29e",
      previewRing: "rgba(250, 250, 249, 0.40)",
      previewText: "rgba(250, 250, 249, 0.70)",
    },
  },
  amber: {
    id: "amber",
    label: "Amber",
    swatch: "#f0b450",
    css: {
      ink0: "#0b0f14",
      ink1: "#10151b",
      ink2: "#171d25",
      line: "#222b36",
      line2: "#334050",
      fg0: "#eef2f6",
      fg1: "#c8d1db",
      fg2: "#98a4b2",
      fg3: "#536070",
      accent: "#f0b450",
      accentHi: "#f6c66e",
      alert: "#ef6b62",
    },
    canvas: {
      bg: "#0b0f14",
      rowBg: "#0e1318",
      rowActiveBg: "#12171d",
      gutterBg: "#10151b",
      gutterActiveBg: "#151a20",
      rowBorder: "#1c242e",
      rowActiveBorder: "#2b3644",
      gutterBorder: "#212a35",
      stringLine: "#232d38",
      stringLineActive: "#2f3b48",
      barline: "#3a4756",
      beatTick: "#45525f",
      barNum: "#8794a3",
      sectionText: "#b9c4d0",
      restText: "#55616e",
      tuningText: "#9eaab8",
      tuningActiveText: "#eef2f6",
      tuningAccidental: "#75828f",
      accent: "#f0b450",
      accentGlow: "rgba(240, 180, 80, 0.42)",
      hold: "#6fc2a6",
      holdGlow: "rgba(111, 194, 166, 0.35)",
      sustainUpcoming: "#c9963f",
      sustainPast: "#36414d",
      chordText: "#f6d08a",
      chordPastText: "#8a8170",
      chordPastBar: "#6e5730",
      noteUpcoming: "#eef2f6",
      notePast: "#6d7a88",
      noteRinging: "#f6c66e",
      noteTied: "#4e5a67",
      slurUpcoming: "#a7b3c0",
      slurPast: "#4c5864",
      neckBg: "#10151b",
      neckBoardBg: "#151b22",
      fretWire: "#2a3542",
      nutWire: "#8794a3",
      neckString: "#45525f",
      inlay: "rgba(160, 175, 195, 0.12)",
      rulerBg: "#131920",
      rulerText: "#98a4b2",
      previewRing: "rgba(220, 228, 236, 0.42)",
      previewText: "rgba(220, 228, 236, 0.70)",
    },
  },
};

export const THEME_ORDER: ThemeId[] = ["leaf", "indigo", "coral", "amber"];

export function applyThemeCssVars(theme: TabTheme) {
  const root = document.documentElement.style;
  root.setProperty("--color-ink-0", theme.css.ink0);
  root.setProperty("--color-ink-1", theme.css.ink1);
  root.setProperty("--color-ink-2", theme.css.ink2);
  root.setProperty("--color-line", theme.css.line);
  root.setProperty("--color-line-2", theme.css.line2);
  root.setProperty("--color-fg-0", theme.css.fg0);
  root.setProperty("--color-fg-1", theme.css.fg1);
  root.setProperty("--color-fg-2", theme.css.fg2);
  root.setProperty("--color-fg-3", theme.css.fg3);
  root.setProperty("--color-amber", theme.css.accent);
  root.setProperty("--color-amber-hi", theme.css.accentHi);
  root.setProperty("--color-alert", theme.css.alert);
}
