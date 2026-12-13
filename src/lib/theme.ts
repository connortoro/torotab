export type ThemeId = "leaf" | "indigo" | "coral" | "amber";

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
    sustainUpcoming: string;
    sustainPast: string;
    chordBar: string;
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
    swatch: "#4cc372",
    swatch2: "#e0a458",
    css: {
      ink0: "#0c100e",
      ink1: "#131916",
      ink2: "#1b231f",
      line: "#26312b",
      line2: "#394840",
      fg0: "#f4f1ea",
      fg1: "#d5d1c8",
      fg2: "#9fa399",
      fg3: "#5c655e",
      accent: "#4cc372",
      accentHi: "#6bd88d",
      accent2: "#e0a458",
      accent2Hi: "#efc07e",
      alert: "#f2635c",
      glow1: "rgba(76, 195, 114, 0.08)",
      glow2: "rgba(224, 164, 88, 0.07)",
    },
    canvas: {
      bg: "#0c100e",
      rowBg: "#101512",
      rowActiveBg: "#141c17",
      gutterBg: "#121815",
      gutterActiveBg: "#17201a",
      rowBorder: "#202a24",
      rowActiveBorder: "#324238",
      gutterBorder: "#243029",
      stringLine: "#27332c",
      stringLineActive: "#36463d",
      barline: "#405147",
      beatTick: "#4d5e54",
      barNum: "#8d9991",
      sectionText: "#efc07e",
      sectionBg: "rgba(224, 164, 88, 0.12)",
      sectionBorder: "rgba(224, 164, 88, 0.28)",
      restText: "#5d6860",
      tuningText: "#9fa8a0",
      tuningActiveText: "#f4f1ea",
      tuningAccidental: "#7c877f",
      accent: "#4cc372",
      accentGlow: "rgba(76, 195, 114, 0.40)",
      accent2: "#e0a458",
      accent2Glow: "rgba(224, 164, 88, 0.36)",
      hold: "#e0a458",
      holdGlow: "rgba(224, 164, 88, 0.36)",
      sustainUpcoming: "rgba(224, 164, 88, 0.55)",
      sustainPast: "#323d36",
      chordBar: "#e0a458",
      chordText: "#efc07e",
      chordPastText: "#8a7e6b",
      chordPastBar: "#5a462a",
      noteUpcoming: "#f4f1ea",
      notePast: "#6e7871",
      noteRinging: "#efc07e",
      noteTied: "#525c55",
      slurUpcoming: "#d2a871",
      slurPast: "#4c544e",
      neckBg: "#121815",
      neckBoardBg: "#19201c",
      fretWire: "#334039",
      nutWire: "#b8afa0",
      neckString: "#58665e",
      inlay: "rgba(240, 224, 196, 0.14)",
      rulerBg: "#151c18",
      rulerText: "#949f97",
      previewRing: "rgba(244, 241, 234, 0.38)",
      previewText: "rgba(244, 241, 234, 0.72)",
    },
  },
  indigo: {
    id: "indigo",
    label: "Indigo",
    swatch: "#828bff",
    swatch2: "#e89468",
    css: {
      ink0: "#0d0f17",
      ink1: "#141723",
      ink2: "#1c2030",
      line: "#272c40",
      line2: "#3b425c",
      fg0: "#f3f4f8",
      fg1: "#cfd3e0",
      fg2: "#9aa0b8",
      fg3: "#5c627a",
      accent: "#828bff",
      accentHi: "#a3a9ff",
      accent2: "#e89468",
      accent2Hi: "#f5b08a",
      alert: "#ff6b7a",
      glow1: "rgba(130, 139, 255, 0.09)",
      glow2: "rgba(232, 148, 104, 0.07)",
    },
    canvas: {
      bg: "#0d0f17",
      rowBg: "#11141f",
      rowActiveBg: "#161a29",
      gutterBg: "#131622",
      gutterActiveBg: "#191d2e",
      rowBorder: "#202536",
      rowActiveBorder: "#343b57",
      gutterBorder: "#252a3d",
      stringLine: "#282e42",
      stringLineActive: "#38405c",
      barline: "#424a66",
      beatTick: "#505978",
      barNum: "#8d94ad",
      sectionText: "#f5b08a",
      sectionBg: "rgba(232, 148, 104, 0.13)",
      sectionBorder: "rgba(232, 148, 104, 0.28)",
      restText: "#5d647d",
      tuningText: "#a0a6bd",
      tuningActiveText: "#f3f4f8",
      tuningAccidental: "#787f99",
      accent: "#828bff",
      accentGlow: "rgba(130, 139, 255, 0.42)",
      accent2: "#e89468",
      accent2Glow: "rgba(232, 148, 104, 0.36)",
      hold: "#e89468",
      holdGlow: "rgba(232, 148, 104, 0.36)",
      sustainUpcoming: "rgba(232, 148, 104, 0.55)",
      sustainPast: "#343a50",
      chordBar: "#e89468",
      chordText: "#f5b08a",
      chordPastText: "#8c766c",
      chordPastBar: "#5e3d2d",
      noteUpcoming: "#f3f4f8",
      notePast: "#6e758c",
      noteRinging: "#f5b08a",
      noteTied: "#52586e",
      slurUpcoming: "#d89c7c",
      slurPast: "#4c5266",
      neckBg: "#131622",
      neckBoardBg: "#1a1e2e",
      fretWire: "#333a52",
      nutWire: "#b2b7cc",
      neckString: "#545d78",
      inlay: "rgba(220, 224, 255, 0.13)",
      rulerBg: "#161a28",
      rulerText: "#979db5",
      previewRing: "rgba(243, 244, 248, 0.38)",
      previewText: "rgba(243, 244, 248, 0.72)",
    },
  },
  coral: {
    id: "coral",
    label: "Coral",
    swatch: "#f26b54",
    swatch2: "#56b8a8",
    css: {
      ink0: "#110d0c",
      ink1: "#1a1412",
      ink2: "#241c19",
      line: "#332824",
      line2: "#4a3b35",
      fg0: "#faf6f0",
      fg1: "#dbd3cb",
      fg2: "#aca198",
      fg3: "#6b5f58",
      accent: "#f26b54",
      accentHi: "#ff8a75",
      accent2: "#56b8a8",
      accent2Hi: "#74cfc0",
      alert: "#ff4d4f",
      glow1: "rgba(242, 107, 84, 0.08)",
      glow2: "rgba(86, 184, 168, 0.07)",
    },
    canvas: {
      bg: "#110d0c",
      rowBg: "#15100f",
      rowActiveBg: "#1d1513",
      gutterBg: "#181210",
      gutterActiveBg: "#211816",
      rowBorder: "#29201d",
      rowActiveBorder: "#40312c",
      gutterBorder: "#2e2421",
      stringLine: "#312724",
      stringLineActive: "#423531",
      barline: "#4c3e39",
      beatTick: "#5c4b45",
      barNum: "#9c8f87",
      sectionText: "#74cfc0",
      sectionBg: "rgba(86, 184, 168, 0.12)",
      sectionBorder: "rgba(86, 184, 168, 0.28)",
      restText: "#6b5f59",
      tuningText: "#afa39b",
      tuningActiveText: "#faf6f0",
      tuningAccidental: "#877a72",
      accent: "#f26b54",
      accentGlow: "rgba(242, 107, 84, 0.42)",
      accent2: "#56b8a8",
      accent2Glow: "rgba(86, 184, 168, 0.36)",
      hold: "#56b8a8",
      holdGlow: "rgba(86, 184, 168, 0.36)",
      sustainUpcoming: "rgba(86, 184, 168, 0.55)",
      sustainPast: "#3d3330",
      chordBar: "#56b8a8",
      chordText: "#79d1c2",
      chordPastText: "#6c8782",
      chordPastBar: "#264f48",
      noteUpcoming: "#faf6f0",
      notePast: "#7a6f69",
      noteRinging: "#74cfc0",
      noteTied: "#5c524d",
      slurUpcoming: "#70b5aa",
      slurPast: "#544945",
      neckBg: "#181210",
      neckBoardBg: "#211917",
      fretWire: "#3b2f2b",
      nutWire: "#bfb3a8",
      neckString: "#63544e",
      inlay: "rgba(255, 240, 226, 0.14)",
      rulerBg: "#1b1513",
      rulerText: "#a89d95",
      previewRing: "rgba(250, 246, 240, 0.38)",
      previewText: "rgba(250, 246, 240, 0.72)",
    },
  },
  amber: {
    id: "amber",
    label: "Amber",
    swatch: "#ebb04b",
    swatch2: "#df7890",
    css: {
      ink0: "#0c1016",
      ink1: "#131922",
      ink2: "#1b2330",
      line: "#263140",
      line2: "#39485e",
      fg0: "#f1efe9",
      fg1: "#cdd3dc",
      fg2: "#98a3b3",
      fg3: "#596678",
      accent: "#ebb04b",
      accentHi: "#f7c76e",
      accent2: "#df7890",
      accent2Hi: "#ee96ab",
      alert: "#f06860",
      glow1: "rgba(235, 176, 75, 0.08)",
      glow2: "rgba(223, 120, 144, 0.07)",
    },
    canvas: {
      bg: "#0c1016",
      rowBg: "#10151d",
      rowActiveBg: "#151c26",
      gutterBg: "#121821",
      gutterActiveBg: "#18202b",
      rowBorder: "#1f2936",
      rowActiveBorder: "#314054",
      gutterBorder: "#243040",
      stringLine: "#263242",
      stringLineActive: "#35455a",
      barline: "#415268",
      beatTick: "#4e6078",
      barNum: "#8b98a8",
      sectionText: "#ee96ab",
      sectionBg: "rgba(223, 120, 144, 0.13)",
      sectionBorder: "rgba(223, 120, 144, 0.28)",
      restText: "#5a6778",
      tuningText: "#9eaab8",
      tuningActiveText: "#f1efe9",
      tuningAccidental: "#788596",
      accent: "#ebb04b",
      accentGlow: "rgba(235, 176, 75, 0.42)",
      accent2: "#df7890",
      accent2Glow: "rgba(223, 120, 144, 0.36)",
      hold: "#df7890",
      holdGlow: "rgba(223, 120, 144, 0.36)",
      sustainUpcoming: "rgba(223, 120, 144, 0.55)",
      sustainPast: "#35404f",
      chordBar: "#df7890",
      chordText: "#ee96ab",
      chordPastText: "#8a6d75",
      chordPastBar: "#5c2e3a",
      noteUpcoming: "#f1efe9",
      notePast: "#6e7b8c",
      noteRinging: "#ee96ab",
      noteTied: "#505d6e",
      slurUpcoming: "#cf889a",
      slurPast: "#4c5868",
      neckBg: "#121821",
      neckBoardBg: "#19202b",
      fretWire: "#303d4f",
      nutWire: "#b5bcc4",
      neckString: "#526175",
      inlay: "rgba(235, 224, 204, 0.14)",
      rulerBg: "#151c26",
      rulerText: "#96a2b2",
      previewRing: "rgba(241, 239, 233, 0.38)",
      previewText: "rgba(241, 239, 233, 0.72)",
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
  root.setProperty("--color-accent-2", theme.css.accent2);
  root.setProperty("--color-accent-2-hi", theme.css.accent2Hi);
  root.setProperty("--color-alert", theme.css.alert);
  root.setProperty("--theme-glow-1", theme.css.glow1);
  root.setProperty("--theme-glow-2", theme.css.glow2);
}
