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
    label: "Folio",
    description: "Linen paper · Engraved ink",
    css: {
      ink0: "#efe4cb",
      ink1: "#faf1db",
      ink2: "#e9dabc",
      line: "#cbb691",
      line2: "#ab936c",
      fg0: "#32261c",
      fg1: "#4a3929",
      fg2: "#705940",
      fg3: "#82694c",
      accent: "#9c3724",
      accentHi: "#802515",
      accent2: "#366453",
      accent2Hi: "#234c40",
      alert: "#97252a",
      glow1: "#fff8dd99",
      glow2: "#b9834022",
    },
    canvas: {
      bg: "#efe4cb",
      rowBg: "#f8efd9",
      rowActiveBg: "#fff6df",
      activeMeasureBg: "#9c37240c",
      playheadWake: "#9c372421",
      gutterBg: "#f0e4c8",
      gutterActiveBg: "#f5e6c7",
      rowBorder: "#c5af86",
      rowActiveBorder: "#9e7248",
      gutterBorder: "#b79a6c",
      stringLine: "#bfae8f",
      stringLineActive: "#ae9573",
      barline: "#947955",
      beatTick: "#b59b77",
      barNum: "#795e3e",
      sectionText: "#853522",
      sectionBg: "#9c372410",
      sectionBorder: "#9c372455",
      restText: "#806c50",
      tuningText: "#695237",
      tuningActiveText: "#35291d",
      tuningAccidental: "#8a704d",
      accent: "#9c3724",
      accentGlow: "#9c372432",
      accent2: "#366453",
      accent2Glow: "#36645340",
      hold: "#366453",
      holdGlow: "#36645340",
      sustainIdle: "#70594044",
      sustainUpcoming: "#36645388",
      sustainPast: "#70594038",
      chordBar: "#795e3e66",
      chordText: "#624428",
      chordActiveBar: "#9c3724",
      chordActiveText: "#752917",
      chordPastText: "#877256",
      chordPastBar: "#87725666",
      noteUpcoming: "#291f17",
      notePast: "#7c6346",
      noteRinging: "#245644",
      slurUpcoming: "#876342",
      slurPast: "#ac916c",
      neckBg: "#e4cfa7",
      neckBoardBg: "#ead4ac",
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
    description: "Digital grid · Lime & cyan",
    css: {
      ink0: "#070b0c",
      ink1: "#101719",
      ink2: "#192526",
      line: "#283c3e",
      line2: "#41595a",
      fg0: "#f0fbf7",
      fg1: "#c3d5d2",
      fg2: "#91aaa8",
      fg3: "#779390",
      accent: "#c1ff51",
      accentHi: "#dcff90",
      accent2: "#45eadc",
      accent2Hi: "#91fff3",
      alert: "#ff715e",
      glow1: "#c1ff510a",
      glow2: "#45eadc0c",
    },
    canvas: {
      bg: "#070b0c",
      rowBg: "#0c1214",
      rowActiveBg: "#101a1c",
      activeMeasureBg: "#c1ff5109",
      playheadWake: "#c1ff5122",
      gutterBg: "#10191b",
      gutterActiveBg: "#192624",
      rowBorder: "#29393d",
      rowActiveBorder: "#729943",
      gutterBorder: "#34494b",
      stringLine: "#2c4044",
      stringLineActive: "#3d5758",
      barline: "#486466",
      beatTick: "#527275",
      barNum: "#82a19f",
      sectionText: "#45eadc",
      sectionBg: "#45eadc13",
      sectionBorder: "#45eadc59",
      restText: "#748d8b",
      tuningText: "#86a19e",
      tuningActiveText: "#c1ff51",
      tuningAccidental: "#799894",
      accent: "#c1ff51",
      accentGlow: "#c1ff5155",
      accent2: "#45eadc",
      accent2Glow: "#45eadc55",
      hold: "#45eadc",
      holdGlow: "#45eadc55",
      sustainIdle: "#91aaa844",
      sustainUpcoming: "#45eadc88",
      sustainPast: "#77939044",
      chordBar: "#91aaa877",
      chordText: "#b0ccc9",
      chordActiveBar: "#c1ff51",
      chordActiveText: "#dcff90",
      chordPastText: "#789390",
      chordPastBar: "#77939055",
      noteUpcoming: "#f2fffa",
      notePast: "#779390",
      noteRinging: "#91fff3",
      slurUpcoming: "#8cb1ad",
      slurPast: "#4c6869",
      neckBg: "#0a1012",
      neckBoardBg: "#0f191b",
      fretWire: "#314847",
      nutWire: "#e2f9eb",
      neckString: "#527371",
      inlay: "#45eadc55",
      rulerBg: "#10191b",
      rulerText: "#91aaa8",
      previewRing: "#45eadc99",
      previewText: "#b0e5df",
    },
  },

  dusk: {
    id: "dusk",
    label: "Dusk",
    description: "Alpine glow · Peach & lilac",
    css: {
      ink0: "#191735",
      ink1: "#292549",
      ink2: "#3d365e",
      line: "#4a426c",
      line2: "#675e89",
      fg0: "#fff6fb",
      fg1: "#e7dbf8",
      fg2: "#bfb1d6",
      fg3: "#a194bf",
      accent: "#ffb68f",
      accentHi: "#ffd1ac",
      accent2: "#bdb0ff",
      accent2Hi: "#dbd1ff",
      alert: "#ff889a",
      glow1: "#ff987644",
      glow2: "#a890ff33",
    },
    canvas: {
      bg: "#191735",
      rowBg: "#272342",
      rowActiveBg: "#322a50",
      activeMeasureBg: "#ffb68f0c",
      playheadWake: "#ffaa8528",
      gutterBg: "#30294e",
      gutterActiveBg: "#40355f",
      rowBorder: "#4b4168",
      rowActiveBorder: "#97768a",
      gutterBorder: "#4f446d",
      stringLine: "#4a4067",
      stringLineActive: "#64547e",
      barline: "#796591",
      beatTick: "#8c78a3",
      barNum: "#bfaad3",
      sectionText: "#ffdbbe",
      sectionBg: "#ffb68f22",
      sectionBorder: "#ffb68f55",
      restText: "#a391bf",
      tuningText: "#c2b0dc",
      tuningActiveText: "#fff1fa",
      tuningAccidental: "#a194bf",
      accent: "#ffb68f",
      accentGlow: "#ffb68f55",
      accent2: "#bdb0ff",
      accent2Glow: "#bdb0ff66",
      hold: "#bdb0ff",
      holdGlow: "#bdb0ff66",
      sustainIdle: "#bfb1d644",
      sustainUpcoming: "#bdb0ff88",
      sustainPast: "#a194bf44",
      chordBar: "#bfb1d677",
      chordText: "#e7dbf8",
      chordActiveBar: "#ffb68f",
      chordActiveText: "#ffd1ac",
      chordPastText: "#a194bf",
      chordPastBar: "#a194bf55",
      noteUpcoming: "#fff8ff",
      notePast: "#a99abe",
      noteRinging: "#dbd1ff",
      slurUpcoming: "#b9a2d6",
      slurPast: "#74648c",
      neckBg: "#241e40",
      neckBoardBg: "#342b50",
      fretWire: "#584773",
      nutWire: "#fbc8b6",
      neckString: "#87749a",
      inlay: "#ffc8b959",
      rulerBg: "#31294d",
      rulerText: "#ccbbea",
      previewRing: "#ffd1ac99",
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
