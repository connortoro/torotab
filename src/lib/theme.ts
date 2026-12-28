export const THEME_ORDER = ["nord", "folio", "pulse", "dusk"] as const;
export type ThemeId = (typeof THEME_ORDER)[number];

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

  pulse: {
    id: "pulse",
    label: "Pulse",
    description: "Sampler · Amber display",
    css: {
      ink0: "#151514",
      ink1: "#242422",
      ink2: "#353533",
      line: "#444440",
      line2: "#62615b",
      fg0: "#f5f2e9",
      fg1: "#dedcd4",
      fg2: "#b9b7af",
      fg3: "#97958c",
      accent: "#ff713c",
      accentHi: "#ff9462",
      accent2: "#ffc963",
      accent2Hi: "#ffe1a2",
      alert: "#ff826c",
      glow1: "#00000000",
      glow2: "#00000000",
    },
    canvas: {
      bg: "#151514",
      rowBg: "#20201f",
      rowActiveBg: "#292926",
      activeMeasureBg: "#ff763509",
      playheadWake: "#ff621621",
      gutterBg: "#282825",
      gutterActiveBg: "#35342e",
      rowBorder: "#41413e",
      rowActiveBorder: "#a4603f",
      gutterBorder: "#4d4c47",
      stringLine: "#41413e",
      stringLineActive: "#55544d",
      barline: "#65635a",
      beatTick: "#77756c",
      barNum: "#b3afa1",
      sectionText: "#ffc963",
      sectionBg: "#ffc96313",
      sectionBorder: "#ffc96359",
      restText: "#98968a",
      tuningText: "#b4b1a8",
      tuningActiveText: "#ff8851",
      tuningAccidental: "#a19f97",
      accent: "#ff713c",
      accentGlow: "#ff692e55",
      accent2: "#ffc963",
      accent2Glow: "#ffc96355",
      hold: "#ffc963",
      holdGlow: "#ffc96355",
      sustainIdle: "#b9b7af44",
      sustainUpcoming: "#ffc96388",
      sustainPast: "#97958c44",
      chordBar: "#b9b7af77",
      chordText: "#d3d0c6",
      chordActiveBar: "#ff713c",
      chordActiveText: "#ff9462",
      chordPastText: "#a5a398",
      chordPastBar: "#97958c55",
      noteUpcoming: "#faf8ef",
      notePast: "#97958c",
      noteRinging: "#ffe1a2",
      slurUpcoming: "#b6b3a8",
      slurPast: "#69675e",
      neckBg: "#1b1b1a",
      neckBoardBg: "#232321",
      fretWire: "#4a4943",
      nutWire: "#e2dfd4",
      neckString: "#747168",
      inlay: "#ffc96382",
      rulerBg: "#282825",
      rulerText: "#b9b7af",
      previewRing: "#ffc96399",
      previewText: "#ffe1a2",
    },
  },

  dusk: {
    id: "dusk",
    label: "Dusk",
    description: "Moonrise · Alpine lake",
    css: {
      ink0: "#080f24",
      ink1: "#111e3b",
      ink2: "#22325a",
      line: "#30446d",
      line2: "#435c88",
      fg0: "#fff9ee",
      fg1: "#dfe9ff",
      fg2: "#b1c5e9",
      fg3: "#92a6cc",
      accent: "#ffba89",
      accentHi: "#ffdfad",
      accent2: "#8cdcff",
      accent2Hi: "#c8f4ff",
      alert: "#ff9394",
      glow1: "#ff927744",
      glow2: "#487aff33",
    },
    canvas: {
      bg: "#080f24",
      rowBg: "#101d3a",
      rowActiveBg: "#17294e",
      activeMeasureBg: "#ffab7d0d",
      playheadWake: "#ff98632e",
      gutterBg: "#142443",
      gutterActiveBg: "#20365f",
      rowBorder: "#2c4065",
      rowActiveBorder: "#907285",
      gutterBorder: "#384d75",
      stringLine: "#32476d",
      stringLineActive: "#45608a",
      barline: "#5877a0",
      beatTick: "#6985af",
      barNum: "#abc5ea",
      sectionText: "#ffdbbe",
      sectionBg: "#ffb68f22",
      sectionBorder: "#ffb68f55",
      restText: "#96aacc",
      tuningText: "#b3c9ef",
      tuningActiveText: "#fff3db",
      tuningAccidental: "#93a9d2",
      accent: "#ffba89",
      accentGlow: "#ff9b6955",
      accent2: "#8cdcff",
      accent2Glow: "#8cdcff66",
      hold: "#8cdcff",
      holdGlow: "#8cdcff66",
      sustainIdle: "#b1c5e944",
      sustainUpcoming: "#8cdcff88",
      sustainPast: "#92a6cc44",
      chordBar: "#b1c5e977",
      chordText: "#dfe9ff",
      chordActiveBar: "#ffba89",
      chordActiveText: "#ffdfad",
      chordPastText: "#92a6cc",
      chordPastBar: "#92a6cc55",
      noteUpcoming: "#fff9f0",
      notePast: "#98aed4",
      noteRinging: "#c8f4ff",
      slurUpcoming: "#a0bfe3",
      slurPast: "#56719b",
      neckBg: "#0d1936",
      neckBoardBg: "#15274b",
      fretWire: "#364d78",
      nutWire: "#ffd3b0",
      neckString: "#6985aa",
      inlay: "#ffd39daa",
      rulerBg: "#122040",
      rulerText: "#b7ccef",
      previewRing: "#ffdfad99",
      previewText: "#ffecd9",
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
