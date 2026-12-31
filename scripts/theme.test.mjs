import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const load = createJiti(import.meta.url, {
  alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) },
});
const { THEMES, THEME_ORDER } = load("../src/lib/theme.ts");
const { loadSettings, SETTINGS_STORAGE_KEY } = load("../src/lib/storage/localPrefs.ts");

test("theme settings round-trip and retired palettes preserve other preferences", () => {
  let themeId;
  const localStorage = {
    getItem(key) {
      return key === SETTINGS_STORAGE_KEY
        ? JSON.stringify({ themeId, leftHanded: true, showFretboard: false })
        : null;
    },
  };
  globalThis.window = { localStorage };
  try {
    for (themeId of Object.keys(THEMES)) {
      assert.equal(loadSettings().themeId, themeId);
    }
    for (themeId of ["emerald", "terracotta", "rose", "violet", "volt", "pulse", "dusk", "constructor"]) {
      const settings = loadSettings();
      assert.equal(settings.themeId, "nord");
      assert.equal(settings.leftHanded, true);
      assert.equal(settings.showFretboard, false);
    }
  } finally {
    delete globalThis.window;
  }
});

test("the theme menu lists each palette separately", () => {
  assert.deepEqual(THEME_ORDER.map((id) => THEMES[id].label), [
    "Nord", "Nord Light", "Scroll", "Blood",
  ]);
});

function luminance(hex) {
  const [r, g, b] = hex.slice(1).match(/../g).map((channel) => {
    const v = parseInt(channel, 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

test("fret digits retain contrast across light and dark themes", () => {
  for (const id of Object.keys(THEMES)) {
    const c = THEMES[id].canvas;
    for (const [foreground, background] of [
      ["noteUpcoming", "rowBg"],
      ["noteUpcoming", "rowActiveBg"],
      ["noteRinging", "rowActiveBg"],
      ["bg", "accent"],
      ["bg", "hold"],
    ]) {
      const ratio = (luminance(c[foreground]) + 0.05) / (luminance(c[background]) + 0.05);
      assert.ok(Math.max(ratio, 1 / ratio) >= 4.5, `${id} ${foreground} on ${background}`);
    }
  }
});
