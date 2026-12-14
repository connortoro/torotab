export type ThemeId =
  | "nord"
  | "emerald"
  | "terracotta"
  | "rose"
  | "violet"
  | "volt";

export interface TabTheme {
  id: ThemeId;
  label: string;
  swatch: string;
  swatch2: string;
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
  // Nord — Arctic polar night with frost aqua & aurora sage
  nord: {
    id: "nord",
    label: "Nord",
    swatch: "#88c0d0",
    swatch2: "#a3be8c",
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
      noteTied: "#525e73",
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

  // Emerald — Deep pine-slate studio with luminous emerald & glacier sky
  emerald: {
    id: "emerald",
    label: "Emerald",
    swatch: "#3ecf8e",
    swatch2: "#38bdf8",
    css: {
      ink0: "#0c1112",
      ink1: "#131a1c",
      ink2: "#1b2427",
      line: "#243034",
      line2: "#35464c",
      fg0: "#f1f5f4",
      fg1: "#cbd5d4",
      fg2: "#8a9999",
      fg3: "#516061",
      accent: "#3ecf8e",
      accentHi: "#63dfa7",
      accent2: "#38bdf8",
      accent2Hi: "#7dd3fc",
      alert: "#f87171",
      glow1: "rgba(62, 207, 142, 0.035)",
      glow2: "rgba(56, 189, 248, 0.022)",
    },
    canvas: {
      bg: "#0c1112",
      rowBg: "#101718",
      rowActiveBg: "#151f21",
      activeMeasureBg: "rgba(62, 207, 142, 0.024)",
      playheadWake: "rgba(62, 207, 142, 0.065)",
      gutterBg: "#121a1c",
      gutterActiveBg: "#182326",
      rowBorder: "#1e292c",
      rowActiveBorder: "#304447",
      gutterBorder: "#222e32",
      stringLine: "#243135",
      stringLineActive: "#324348",
      barline: "#3b4e54",
      beatTick: "#485d63",
      barNum: "#798a8b",
      sectionText: "#c2e0d4",
      sectionBg: "rgba(62, 207, 142, 0.10)",
      sectionBorder: "rgba(62, 207, 142, 0.22)",
      restText: "#516061",
      tuningText: "#89999a",
      tuningActiveText: "#f1f5f4",
      tuningAccidental: "#667576",
      accent: "#3ecf8e",
      accentGlow: "rgba(62, 207, 142, 0.42)",
      accent2: "#38bdf8",
      accent2Glow: "rgba(56, 189, 248, 0.36)",
      hold: "#38bdf8",
      holdGlow: "rgba(56, 189, 248, 0.36)",
      sustainIdle: "rgba(138, 153, 153, 0.24)",
      sustainUpcoming: "rgba(56, 189, 248, 0.46)",
      sustainPast: "rgba(81, 96, 97, 0.28)",
      chordBar: "rgba(138, 153, 153, 0.38)",
      chordText: "#b8c7c7",
      chordActiveBar: "#3ecf8e",
      chordActiveText: "#f1f5f4",
      chordPastText: "#5b6a6b",
      chordPastBar: "rgba(91, 106, 107, 0.30)",
      noteUpcoming: "#f1f5f4",
      notePast: "#627172",
      noteRinging: "#7dd3fc",
      noteTied: "#4b595a",
      slurUpcoming: "#728787",
      slurPast: "#445253",
      neckBg: "#121a1c",
      neckBoardBg: "#172023",
      fretWire: "#2d3b40",
      nutWire: "#adb8b8",
      neckString: "#4f6064",
      inlay: "rgba(232, 242, 240, 0.13)",
      rulerBg: "#141d1f",
      rulerText: "#839494",
      previewRing: "rgba(241, 245, 244, 0.36)",
      previewText: "rgba(241, 245, 244, 0.72)",
    },
  },

  // Anthropic / Editorial Studio — Warm charcoal with terracotta clay & studio sage
  terracotta: {
    id: "terracotta",
    label: "Terracotta",
    swatch: "#e07a5f",
    swatch2: "#81b29a",
    css: {
      ink0: "#12110f",
      ink1: "#1a1816",
      ink2: "#24211e",
      line: "#302c28",
      line2: "#45403a",
      fg0: "#f5f2ec",
      fg1: "#d6d0c6",
      fg2: "#9e978c",
      fg3: "#635e56",
      accent: "#e07a5f",
      accentHi: "#ed967e",
      accent2: "#81b29a",
      accent2Hi: "#9fcab5",
      alert: "#ef5350",
      glow1: "rgba(224, 122, 95, 0.035)",
      glow2: "rgba(129, 178, 154, 0.022)",
    },
    canvas: {
      bg: "#12110f",
      rowBg: "#171513",
      rowActiveBg: "#1e1c19",
      activeMeasureBg: "rgba(224, 122, 95, 0.024)",
      playheadWake: "rgba(224, 122, 95, 0.065)",
      gutterBg: "#191715",
      gutterActiveBg: "#221f1c",
      rowBorder: "#282521",
      rowActiveBorder: "#403a34",
      gutterBorder: "#2d2a25",
      stringLine: "#2f2c27",
      stringLineActive: "#413c36",
      barline: "#4a443d",
      beatTick: "#59524a",
      barNum: "#8f887e",
      sectionText: "#e6cfc5",
      sectionBg: "rgba(224, 122, 95, 0.10)",
      sectionBorder: "rgba(224, 122, 95, 0.22)",
      restText: "#635e56",
      tuningText: "#a19a8f",
      tuningActiveText: "#f5f2ec",
      tuningAccidental: "#7d776d",
      accent: "#e07a5f",
      accentGlow: "rgba(224, 122, 95, 0.42)",
      accent2: "#81b29a",
      accent2Glow: "rgba(129, 178, 154, 0.36)",
      hold: "#81b29a",
      holdGlow: "rgba(129, 178, 154, 0.36)",
      sustainIdle: "rgba(158, 151, 140, 0.24)",
      sustainUpcoming: "rgba(129, 178, 154, 0.48)",
      sustainPast: "rgba(99, 94, 86, 0.28)",
      chordBar: "rgba(158, 151, 140, 0.38)",
      chordText: "#c7c0b4",
      chordActiveBar: "#e07a5f",
      chordActiveText: "#f5f2ec",
      chordPastText: "#6b655d",
      chordPastBar: "rgba(107, 101, 93, 0.30)",
      noteUpcoming: "#f5f2ec",
      notePast: "#736d64",
      noteRinging: "#9fcab5",
      noteTied: "#57524b",
      slurUpcoming: "#878076",
      slurPast: "#4f4b45",
      neckBg: "#191715",
      neckBoardBg: "#201e1b",
      fretWire: "#38342e",
      nutWire: "#bfb7aa",
      neckString: "#615a52",
      inlay: "rgba(245, 238, 224, 0.14)",
      rulerBg: "#1c1a17",
      rulerText: "#9c958a",
      previewRing: "rgba(245, 242, 236, 0.38)",
      previewText: "rgba(245, 242, 236, 0.72)",
    },
  },

  // Rosé Pine — Velvety plum-obsidian with rosé blush & pine foam
  rose: {
    id: "rose",
    label: "Rosé Pine",
    swatch: "#ebbcba",
    swatch2: "#9ccfd8",
    css: {
      ink0: "#14121f",
      ink1: "#1c192b",
      ink2: "#252138",
      line: "#312c47",
      line2: "#464063",
      fg0: "#e0def4",
      fg1: "#c4c0dc",
      fg2: "#908caa",
      fg3: "#605c7a",
      accent: "#ebbcba",
      accentHi: "#f5d3d2",
      accent2: "#9ccfd8",
      accent2Hi: "#bae0e7",
      alert: "#eb6f92",
      glow1: "rgba(235, 188, 186, 0.035)",
      glow2: "rgba(156, 207, 216, 0.022)",
    },
    canvas: {
      bg: "#14121f",
      rowBg: "#181626",
      rowActiveBg: "#201d32",
      activeMeasureBg: "rgba(235, 188, 186, 0.024)",
      playheadWake: "rgba(235, 188, 186, 0.06)",
      gutterBg: "#1b1829",
      gutterActiveBg: "#242038",
      rowBorder: "#29253d",
      rowActiveBorder: "#403a5c",
      gutterBorder: "#2f2a45",
      stringLine: "#312c47",
      stringLineActive: "#423c5e",
      barline: "#4c466b",
      beatTick: "#5a537d",
      barNum: "#8985a3",
      sectionText: "#e6d2d5",
      sectionBg: "rgba(235, 188, 186, 0.10)",
      sectionBorder: "rgba(235, 188, 186, 0.22)",
      restText: "#605c7a",
      tuningText: "#9a96b5",
      tuningActiveText: "#e0def4",
      tuningAccidental: "#777391",
      accent: "#ebbcba",
      accentGlow: "rgba(235, 188, 186, 0.40)",
      accent2: "#9ccfd8",
      accent2Glow: "rgba(156, 207, 216, 0.36)",
      hold: "#9ccfd8",
      holdGlow: "rgba(156, 207, 216, 0.36)",
      sustainIdle: "rgba(144, 140, 170, 0.24)",
      sustainUpcoming: "rgba(156, 207, 216, 0.48)",
      sustainPast: "rgba(96, 92, 122, 0.28)",
      chordBar: "rgba(144, 140, 170, 0.38)",
      chordText: "#bdb9d6",
      chordActiveBar: "#ebbcba",
      chordActiveText: "#e0def4",
      chordPastText: "#696582",
      chordPastBar: "rgba(105, 101, 130, 0.30)",
      noteUpcoming: "#e0def4",
      notePast: "#6e6a87",
      noteRinging: "#bae0e7",
      noteTied: "#54506b",
      slurUpcoming: "#84809e",
      slurPast: "#4c4863",
      neckBg: "#1b1829",
      neckBoardBg: "#221f33",
      fretWire: "#393452",
      nutWire: "#bcb8d4",
      neckString: "#5c5778",
      inlay: "rgba(224, 222, 244, 0.14)",
      rulerBg: "#1e1b2e",
      rulerText: "#9490ad",
      previewRing: "rgba(224, 222, 244, 0.38)",
      previewText: "rgba(224, 222, 244, 0.72)",
    },
  },

  // Linear / Raycast — Midnight obsidian with electric periwinkle & luminous rose
  violet: {
    id: "violet",
    label: "Violet",
    swatch: "#818cf8",
    swatch2: "#f472b6",
    css: {
      ink0: "#0d0e16",
      ink1: "#141622",
      ink2: "#1d1f30",
      line: "#272a3e",
      line2: "#3a3f5c",
      fg0: "#f3f4f8",
      fg1: "#cfd3e2",
      fg2: "#9197b0",
      fg3: "#565c73",
      accent: "#818cf8",
      accentHi: "#a5b4fc",
      accent2: "#f472b6",
      accent2Hi: "#f9a8d4",
      alert: "#fb7185",
      glow1: "rgba(129, 140, 248, 0.038)",
      glow2: "rgba(244, 114, 182, 0.022)",
    },
    canvas: {
      bg: "#0d0e16",
      rowBg: "#11131e",
      rowActiveBg: "#171929",
      activeMeasureBg: "rgba(129, 140, 248, 0.026)",
      playheadWake: "rgba(129, 140, 248, 0.07)",
      gutterBg: "#131521",
      gutterActiveBg: "#1a1d2e",
      rowBorder: "#202336",
      rowActiveBorder: "#363b59",
      gutterBorder: "#25293d",
      stringLine: "#282c42",
      stringLineActive: "#393f5c",
      barline: "#424969",
      beatTick: "#50587d",
      barNum: "#848aa6",
      sectionText: "#cdd2f8",
      sectionBg: "rgba(129, 140, 248, 0.11)",
      sectionBorder: "rgba(129, 140, 248, 0.24)",
      restText: "#565c73",
      tuningText: "#979db5",
      tuningActiveText: "#f3f4f8",
      tuningAccidental: "#707791",
      accent: "#818cf8",
      accentGlow: "rgba(129, 140, 248, 0.44)",
      accent2: "#f472b6",
      accent2Glow: "rgba(244, 114, 182, 0.38)",
      hold: "#f472b6",
      holdGlow: "rgba(244, 114, 182, 0.38)",
      sustainIdle: "rgba(145, 151, 176, 0.24)",
      sustainUpcoming: "rgba(244, 114, 182, 0.48)",
      sustainPast: "rgba(86, 92, 115, 0.28)",
      chordBar: "rgba(145, 151, 176, 0.38)",
      chordText: "#bfc4d9",
      chordActiveBar: "#818cf8",
      chordActiveText: "#f3f4f8",
      chordPastText: "#636980",
      chordPastBar: "rgba(99, 105, 128, 0.30)",
      noteUpcoming: "#f3f4f8",
      notePast: "#696f87",
      noteRinging: "#f9a8d4",
      noteTied: "#4d5269",
      slurUpcoming: "#8187a3",
      slurPast: "#474c61",
      neckBg: "#131521",
      neckBoardBg: "#191c2b",
      fretWire: "#313650",
      nutWire: "#b2b7cc",
      neckString: "#525875",
      inlay: "rgba(224, 228, 255, 0.13)",
      rulerBg: "#161826",
      rulerText: "#8d93ad",
      previewRing: "rgba(243, 244, 248, 0.38)",
      previewText: "rgba(243, 244, 248, 0.72)",
    },
  },

  // Teenage Engineering / Nothing — Matte pitch-carbon with electric acid-lime & ice cyan
  volt: {
    id: "volt",
    label: "Volt",
    swatch: "#a3e635",
    swatch2: "#67e8f9",
    css: {
      ink0: "#0b0b0c",
      ink1: "#131315",
      ink2: "#1c1c1f",
      line: "#27272b",
      line2: "#3b3b42",
      fg0: "#fafafa",
      fg1: "#d4d4d8",
      fg2: "#91919a",
      fg3: "#57575e",
      accent: "#a3e635",
      accentHi: "#bef264",
      accent2: "#67e8f9",
      accent2Hi: "#a5f3fc",
      alert: "#ff5c5c",
      glow1: "rgba(163, 230, 53, 0.03)",
      glow2: "rgba(103, 232, 249, 0.02)",
    },
    canvas: {
      bg: "#0b0b0c",
      rowBg: "#101012",
      rowActiveBg: "#161619",
      activeMeasureBg: "rgba(163, 230, 53, 0.022)",
      playheadWake: "rgba(163, 230, 53, 0.06)",
      gutterBg: "#121214",
      gutterActiveBg: "#19191d",
      rowBorder: "#202024",
      rowActiveBorder: "#36363d",
      gutterBorder: "#25252a",
      stringLine: "#28282d",
      stringLineActive: "#3a3a42",
      barline: "#42424a",
      beatTick: "#52525b",
      barNum: "#85858e",
      sectionText: "#d9f5a6",
      sectionBg: "rgba(163, 230, 53, 0.09)",
      sectionBorder: "rgba(163, 230, 53, 0.22)",
      restText: "#57575e",
      tuningText: "#94949d",
      tuningActiveText: "#fafafa",
      tuningAccidental: "#707078",
      accent: "#a3e635",
      accentGlow: "rgba(163, 230, 53, 0.42)",
      accent2: "#67e8f9",
      accent2Glow: "rgba(103, 232, 249, 0.36)",
      hold: "#67e8f9",
      holdGlow: "rgba(103, 232, 249, 0.36)",
      sustainIdle: "rgba(145, 145, 154, 0.24)",
      sustainUpcoming: "rgba(103, 232, 249, 0.45)",
      sustainPast: "rgba(87, 87, 94, 0.28)",
      chordBar: "rgba(145, 145, 154, 0.38)",
      chordText: "#c4c4cc",
      chordActiveBar: "#a3e635",
      chordActiveText: "#fafafa",
      chordPastText: "#64646c",
      chordPastBar: "rgba(100, 100, 108, 0.30)",
      noteUpcoming: "#fafafa",
      notePast: "#696970",
      noteRinging: "#a5f3fc",
      noteTied: "#4d4d54",
      slurUpcoming: "#80808a",
      slurPast: "#47474e",
      neckBg: "#121214",
      neckBoardBg: "#18181b",
      fretWire: "#313138",
      nutWire: "#b8b8c0",
      neckString: "#54545c",
      inlay: "rgba(255, 255, 255, 0.13)",
      rulerBg: "#151518",
      rulerText: "#8a8a93",
      previewRing: "rgba(250, 250, 250, 0.38)",
      previewText: "rgba(250, 250, 250, 0.72)",
    },
  },
};

export const THEME_ORDER: ThemeId[] = [
  "nord",
  "emerald",
  "terracotta",
  "rose",
  "violet",
  "volt",
];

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
  root.setProperty("--color-accent-2", theme.css.accent2);
  root.setProperty("--color-accent-2-hi", theme.css.accent2Hi);
  root.setProperty("--color-alert", theme.css.alert);
  root.setProperty("--theme-glow-1", theme.css.glow1);
  root.setProperty("--theme-glow-2", theme.css.glow2);
}
