// The spindle is a pre-rendered 26 x 240 projection. The paper winds
// behind the face at the low end and over it at the high end.
export const SCROLL_BLEED = 32;
export const SCROLL_GAP = 46;
export const SCROLL_MARGIN = 29;
const SPINDLE_WIDTH = 26;
const SPINDLE_HEIGHT = 240;
const LOW = 12;
const HIGH = -11;

// Bake the grain into the paper once, so erasing a staff line behind a
// fret or bend label reveals exactly the same paper as the surrounding row.
export function makeVellum(ctx: CanvasRenderingContext2D, image: HTMLImageElement, base: string) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = image.naturalWidth;
  const surface = tile.getContext("2d");
  if (!surface) return null;
  surface.fillStyle = base;
  surface.fillRect(0, 0, tile.width, tile.height);
  surface.globalAlpha = 0.86;
  surface.drawImage(image, 0, 0);
  return { pattern: ctx.createPattern(tile, "repeat"), scale: 880 / tile.width };
}

function foldReach(width: number) {
  return Math.min(136, width * 0.255);
}

export function traceScroll(ctx: CanvasRenderingContext2D, y: number, w: number, h: number) {
  // One long sweep between the two rolls. Keep the handles fixed while
  // letting the broad crest and hollow spread out on wider sheets.
  const reach = foldReach(w);
  const crest = reach * 0.82;
  const hollow = w - reach;
  const sweep = (hollow - crest) * 0.43;
  ctx.save();
  ctx.translate(0, y);
  ctx.beginPath();
  ctx.moveTo(2.5, 19);
  ctx.bezierCurveTo(2.5, 15, 6, 14.8, 13, 11);
  ctx.bezierCurveTo(20, 7.2, 24, 4, 34, 1);

  // Match the curvature of the long span at both horizontal tangents.
  // The vertical offsets scale with the square of the control-arm length.
  const upper = (crest - 34) * 0.46;
  const lower = (reach - 38) * 0.46;
  const lift = (upper / sweep) ** 2;
  const dip = (lower / sweep) ** 2;
  ctx.bezierCurveTo(44, -2, crest - upper, -6 + 10 * lift, crest, -6);
  ctx.bezierCurveTo(crest + sweep, -6, hollow - sweep, 4, hollow, 4);
  ctx.bezierCurveTo(hollow + lower, 4 - 10 * dip, w - 47, 3, w - 38, 1.5);
  ctx.bezierCurveTo(w - 29, 0, w - 25, -2, w - 22, -8);

  // The lower edge trails the upper edge slightly as the sheet unwinds.
  ctx.lineTo(w - 20, h - 16);
  ctx.bezierCurveTo(w - 25, h - 2, w - 30, h + 1, w - 42, h + 4);
  ctx.bezierCurveTo(w - 48, h + 5.5, w - crest + upper, h + 7 - 15 * lift, w - crest, h + 7);
  ctx.bezierCurveTo(w - crest - sweep, h + 7, reach + sweep, h - 8, reach, h - 8);
  ctx.bezierCurveTo(reach - lower, h - 8 + 15 * dip, 44, h - 6.75, 32, h - 3);
  ctx.bezierCurveTo(16, h + 2, 17, h + 9, 8, h + 9);
  ctx.bezierCurveTo(4.5, h + 9, 2.5, h + 7, 2.5, h + 4);
  ctx.closePath();
  ctx.restore();
}

export function drawSpindle(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement | null,
  y: number,
  w: number,
  h: number,
  side: "left" | "right",
) {
  if (!image) return;
  const left = side === "left";
  const x = left ? 0 : w - SPINDLE_WIDTH;
  const top = y + (h - SPINDLE_HEIGHT) / 2 + (left ? LOW : HIGH);
  ctx.drawImage(image, x, top, SPINDLE_WIDTH, SPINDLE_HEIGHT);
}

// A lifted sheet casts a wider shadow than the paper touching the table.
export function drawScrollShadow(ctx: CanvasRenderingContext2D, y: number, w: number, h: number) {
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  shadow.addColorStop(0, "#5a2c1177");
  shadow.addColorStop(0.45, "#653b182b");
  shadow.addColorStop(1, "#70411d00");
  const cast = (x: number, dy: number, rx: number, ry: number) => {
    ctx.save();
    ctx.translate(x, y + dy);
    ctx.scale(rx, ry);
    ctx.fillStyle = shadow;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  };
  cast(15, h + 11, 15, 17);
  const reach = foldReach(w);
  cast(reach * 0.85, h - 8, reach * 0.85, 16);
  cast(w - 36, h - 1, 36, 14);
  cast(w - 13, h - 1, 13, 17);
}

export function shadeScroll(ctx: CanvasRenderingContext2D, y: number, w: number, h: number) {
  // Light follows the shoulder of the exposed sheet. On the opposite end
  // the raised roll casts a short shadow onto the paper underneath.
  const left = ctx.createLinearGradient(2, 0, 98, 0);
  left.addColorStop(0, "#71401680");
  left.addColorStop(0.055, "#fff0bd50");
  left.addColorStop(0.102, "#fff9d633");
  left.addColorStop(0.25, "#95592332");
  left.addColorStop(0.38, "#b175381e");
  left.addColorStop(0.64, "#fff6cf39");
  left.addColorStop(1, "#fff5c800");
  ctx.fillStyle = left;
  ctx.fillRect(0, y - SCROLL_BLEED, 98, h + SCROLL_BLEED * 2);
  const right = ctx.createLinearGradient(w - 54, 0, w - 19, 0);
  right.addColorStop(0, "#60300f00");
  right.addColorStop(0.58, "#6b371519");
  right.addColorStop(0.83, "#65300f59");
  right.addColorStop(1, "#431f0dd6");
  ctx.fillStyle = right;
  ctx.fillRect(w - 54, y - SCROLL_BLEED, 54, h + SCROLL_BLEED * 2);
}
