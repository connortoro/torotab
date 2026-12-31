export const THEME_ORDER = ["nord", "nord-light", "folio", "blood"] as const;
export type ThemeId = (typeof THEME_ORDER)[number];

export function isScrollTheme(id: ThemeId) {
  return id === "folio" || id === "blood";
}

// Canvas doesn't inherit font faces from the DOM.
export const FRET_FONT = '"Atkinson Hyperlegible", Arial, sans-serif';

// Explicitly request the digits before the first animation frame. Otherwise
// fonts.ready can resolve before canvas text has triggered the download.
export async function loadCanvasFonts() {
  try {
    await document.fonts.load(`700 15px ${FRET_FONT}`, "0123456789");
  } catch {
    // The fallback face is still usable if the font file fails to load.
  }
  await document.fonts.ready;
}

export interface TabTheme {
  id: ThemeId;
  label: string;
  description: string;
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
    accent2: string;
    accent2Hi: string;
    alert: string;
    glow1: string;
    glow2: string;
  };
  canvas: {
    bg: string;
    rowBg: string;
    rowActiveBg: string;
    activeMeasureBg: string;
    playheadWake: string;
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
    sectionBg: string;
    sectionBorder: string;
    restText: string;
    tuningText: string;
    tuningActiveText: string;
    tuningAccidental: string;
    accent: string;
    accentGlow: string;
    accent2: string;
    accent2Glow: string;
    hold: string;
    holdGlow: string;
    sustainIdle: string;
    sustainUpcoming: string;
    sustainPast: string;
    chordBar: string;
    chordText: string;
    chordActiveBar: string;
    chordActiveText: string;
    chordPastText: string;
    chordPastBar: string;
    noteUpcoming: string;
    notePast: string;
    noteRinging: string;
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
  // Nord — Arctic polar night with frost aqua & aurora sage
  nord: {
    id: "nord",
    label: "Nord",
    description: "Polar night · Frost & sage",
    css: {
      ink0: "#12161e",
      ink1: "#191f2a",
      ink2: "#222938",
      line: "#2b3446",
      line2: "#3d4961",
      fg0: "#eceff4",
      fg1: "#d8dee9",
      fg2: "#98a4b8",
      fg3: "#5c687e",
      accent: "#88c0d0",
      accentHi: "#a3d3e0",
      accent2: "#a3be8c",
      accent2Hi: "#bad1a6",
      alert: "#bf616a",
      glow1: "rgba(136, 192, 208, 0.038)",
      glow2: "rgba(163, 190, 140, 0.022)",
    },
    canvas: {
      bg: "#12161e",
      rowBg: "#161c26",
      rowActiveBg: "#1b2230",
      activeMeasureBg: "rgba(136, 192, 208, 0.025)",
      playheadWake: "rgba(136, 192, 208, 0.065)",
      gutterBg: "#181f2b",
      gutterActiveBg: "#1f2736",
      rowBorder: "#242c3c",
      rowActiveBorder: "#3a4963",
      gutterBorder: "#293345",
      stringLine: "#2b3547",
      stringLineActive: "#39465e",
      barline: "#415069",
      beatTick: "#4e5e7a",
      barNum: "#7e8ba3",
      sectionText: "#c5d4e8",
      sectionBg: "rgba(136, 192, 208, 0.10)",
      sectionBorder: "rgba(136, 192, 208, 0.22)",
      restText: "#5b677d",
      tuningText: "#8f9bb0",
      tuningActiveText: "#eceff4",
      tuningAccidental: "#6f7c94",
      accent: "#88c0d0",
      accentGlow: "rgba(136, 192, 208, 0.40)",
      accent2: "#a3be8c",
      accent2Glow: "rgba(163, 190, 140, 0.36)",
      hold: "#a3be8c",
      holdGlow: "rgba(163, 190, 140, 0.36)",
      sustainIdle: "rgba(152, 164, 184, 0.24)",
      sustainUpcoming: "rgba(163, 190, 140, 0.45)",
      sustainPast: "rgba(92, 104, 126, 0.28)",
      chordBar: "rgba(152, 164, 184, 0.38)",
      chordText: "#b8c3d4",
      chordActiveBar: "#88c0d0",
      chordActiveText: "#eceff4",
      chordPastText: "#626e84",
      chordPastBar: "rgba(98, 110, 132, 0.30)",
      noteUpcoming: "#eceff4",
      notePast: "#68748a",
      noteRinging: "#bad1a6",
      slurUpcoming: "#7b89a1",
      slurPast: "#4a5569",
      neckBg: "#181e29",
      neckBoardBg: "#1e2533",
      fretWire: "#354054",
      nutWire: "#bcc5d4",
      neckString: "#586680",
      inlay: "rgba(236, 239, 244, 0.14)",
      rulerBg: "#1b212d",
      rulerText: "#94a0b5",
      previewRing: "rgba(236, 239, 244, 0.38)",
      previewText: "rgba(236, 239, 244, 0.72)",
    },
  },

  "nord-light": {
    id: "nord-light",
    label: "Nord Light",
    description: "Snow storm · Fjord & pine",
    css: {
      ink0: "#eceff4",
      ink1: "#fafbfd",
      ink2: "#e1e8f0",
      line: "#ccd5e2",
      line2: "#a5b4c8",
      fg0: "#242e40",
      fg1: "#354359",
      fg2: "#52637b",
      fg3: "#63738a",
      accent: "#21647b",
      accentHi: "#144c63",
      accent2: "#42653b",
      accent2Hi: "#2d4d28",
      alert: "#a33849",
      glow1: "#88c0d02b",
      glow2: "#a3be8c1a",
    },
    canvas: {
      bg: "#eceff4",
      rowBg: "#f9fbfe",
      rowActiveBg: "#edf6fa",
      activeMeasureBg: "#21647b0a",
      playheadWake: "#21647b1a",
      gutterBg: "#e6ebf3",
      gutterActiveBg: "#d4e7ef",
      rowBorder: "#d2dce8",
      rowActiveBorder: "#88adbf",
      gutterBorder: "#becdde",
      stringLine: "#c5d0df",
      stringLineActive: "#acc2d2",
      barline: "#8c9eb6",
      beatTick: "#98a9bf",
      barNum: "#576980",
      sectionText: "#20536b",
      sectionBg: "#21647b10",
      sectionBorder: "#21647b44",
      restText: "#697b92",
      tuningText: "#475a73",
      tuningActiveText: "#242e40",
      tuningAccidental: "#576980",
      accent: "#21647b",
      accentGlow: "#21647b38",
      accent2: "#42653b",
      accent2Glow: "#42653b35",
      hold: "#42653b",
      holdGlow: "#42653b35",
      sustainIdle: "#52637b44",
      sustainUpcoming: "#42653b88",
      sustainPast: "#63738a38",
      chordBar: "#52637b66",
      chordText: "#354359",
      chordActiveBar: "#21647b",
      chordActiveText: "#144c63",
      chordPastText: "#6b7d94",
      chordPastBar: "#63738a55",
      noteUpcoming: "#242e40",
      notePast: "#687b93",
      noteRinging: "#2d4d28",
      slurUpcoming: "#52637b",
      slurPast: "#91a1b7",
      neckBg: "#d8e0ec",
      neckBoardBg: "#e5ebf3",
      fretWire: "#9aabc0",
      nutWire: "#354359",
      neckString: "#71839b",
      inlay: "#35435940",
      rulerBg: "#f9fbfe",
      rulerText: "#475a73",
      previewRing: "#35435988",
      previewText: "#354359",
    },
  },

  folio: {
    id: "folio",
    label: "Scroll",
    description: "Vellum · Crimson & lapis",
    css: {
      ink0: "#e8d6b0",
      ink1: "#f3e6c8",
      ink2: "#e1cda4",
      line: "#b89b69",
      line2: "#896736",
      fg0: "#271c17",
      fg1: "#4a3929",
      fg2: "#705940",
      fg3: "#82694c",
      accent: "#94201c",
      accentHi: "#721410",
      accent2: "#234775",
      accent2Hi: "#17345c",
      alert: "#97252a",
      glow1: "#fff8dd99",
      glow2: "#b9834022",
    },
    canvas: {
      bg: "#e8d6b0",
      rowBg: "#f2e4c4",
      rowActiveBg: "#faedcd",
      activeMeasureBg: "#94201c0c",
      playheadWake: "#94201c21",
      gutterBg: "#e6d1a6",
      gutterActiveBg: "#ebd4a0",
      rowBorder: "#bfa16d",
      rowActiveBorder: "#a57b3e",
      gutterBorder: "#ae864b",
      stringLine: "#bba57c",
      stringLineActive: "#aa8b61",
      barline: "#876840",
      beatTick: "#b59b77",
      barNum: "#795e3e",
      sectionText: "#84201b",
      sectionBg: "#94201c10",
      sectionBorder: "#94201c55",
      restText: "#806c50",
      tuningText: "#695237",
      tuningActiveText: "#35291d",
      tuningAccidental: "#8a704d",
      accent: "#94201c",
      accentGlow: "#94201c32",
      accent2: "#234775",
      accent2Glow: "#23477540",
      hold: "#234775",
      holdGlow: "#23477540",
      sustainIdle: "#70594044",
      sustainUpcoming: "#23477588",
      sustainPast: "#70594038",
      chordBar: "#795e3e66",
      chordText: "#624428",
      chordActiveBar: "#94201c",
      chordActiveText: "#752917",
      chordPastText: "#877256",
      chordPastBar: "#87725666",
      noteUpcoming: "#291f17",
      notePast: "#7c6346",
      noteRinging: "#193762",
      slurUpcoming: "#876342",
      slurPast: "#ac916c",
      neckBg: "#d9bc85",
      neckBoardBg: "#e5cb98",
      fretWire: "#ac8654",
      nutWire: "#59442c",
      neckString: "#98754c",
      inlay: "#7c4a2870",
      rulerBg: "#f3e6c8",
      rulerText: "#65492d",
      previewRing: "#684329aa",
      previewText: "#54371c",
    },
  },

  blood: {
    id: "blood",
    label: "Blood",
    description: "Dark scroll · Scarlet & bone",
    css: {
      ink0: "#090809",
      ink1: "#171214",
      ink2: "#29191c",
      line: "#49272c",
      line2: "#814047",
      fg0: "#f5ede3",
      fg1: "#dfd1c8",
      fg2: "#c0a9a5",
      fg3: "#a48b89",
      accent: "#ff4052",
      accentHi: "#ff7580",
      accent2: "#edc69c",
      accent2Hi: "#ffe5c5",
      alert: "#ff6978",
      glow1: "#90001845",
      glow2: "#62000b20",
    },
    canvas: {
      bg: "#090809",
      rowBg: "#1c181b",
      rowActiveBg: "#30191e",
      activeMeasureBg: "#ff12331a",
      playheadWake: "#ff143544",
      gutterBg: "#450a13",
      gutterActiveBg: "#92021c",
      rowBorder: "#643139",
      rowActiveBorder: "#d52a40",
      gutterBorder: "#75383e",
      stringLine: "#644c44",
      stringLineActive: "#935853",
      barline: "#8b545a",
      beatTick: "#b27b66",
      barNum: "#c59d9b",
      sectionText: "#ff99a2",
      sectionBg: "#de002426",
      sectionBorder: "#ed334c77",
      restText: "#ac8e8e",
      tuningText: "#dfc3bc",
      tuningActiveText: "#fff1df",
      tuningAccidental: "#bd9093",
      accent: "#ff4052",
      accentGlow: "#ff00295c",
      accent2: "#edc69c",
      accent2Glow: "#edc69c55",
      hold: "#edc69c",
      holdGlow: "#edc69c55",
      sustainIdle: "#b9989944",
      sustainUpcoming: "#edc69c88",
      sustainPast: "#9c737844",
      chordBar: "#cea4a677",
      chordText: "#efc8bf",
      chordActiveBar: "#ff4052",
      chordActiveText: "#ff9da5",
      chordPastText: "#a78989",
      chordPastBar: "#a7898955",
      noteUpcoming: "#fff4e6",
      notePast: "#b99892",
      noteRinging: "#ffe1b7",
      slurUpcoming: "#db9d97",
      slurPast: "#825b60",
      neckBg: "#110c0e",
      neckBoardBg: "#271619",
      fretWire: "#694147",
      nutWire: "#dcc3b6",
      neckString: "#997c78",
      inlay: "#eb334aa8",
      rulerBg: "#1d1013",
      rulerText: "#dabeaf",
      previewRing: "#ffbdc488",
      previewText: "#ffc4be",
    },
  },
};

export function themeVariables(theme: TabTheme) {
  return {
    "--color-ink-0": theme.css.ink0,
    "--color-ink-1": theme.css.ink1,
    "--color-ink-2": theme.css.ink2,
    "--color-line": theme.css.line,
    "--color-line-2": theme.css.line2,
    "--color-fg-0": theme.css.fg0,
    "--color-fg-1": theme.css.fg1,
    "--color-fg-2": theme.css.fg2,
    "--color-fg-3": theme.css.fg3,
    "--color-amber": theme.css.accent,
    "--color-amber-hi": theme.css.accentHi,
    "--color-accent-2": theme.css.accent2,
    "--color-accent-2-hi": theme.css.accent2Hi,
    "--color-alert": theme.css.alert,
    "--theme-glow-1": theme.css.glow1,
    "--theme-glow-2": theme.css.glow2,
  };
}

export function applyThemeCssVars(theme: TabTheme) {
  const root = document.documentElement;
  root.dataset.theme = theme.id;
  for (const [property, value] of Object.entries(themeVariables(theme))) {
    root.style.setProperty(property, value);
  }
}
