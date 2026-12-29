// The spindle is a pre-rendered 26 x 240 projection. The paper winds
// behind the face at the low end and over it at the high end.
export const SCROLL_BLEED = 32;
export const SCROLL_GAP = 46;
export const SCROLL_MARGIN = 29;
const SPINDLE_WIDTH = 26;
const SPINDLE_HEIGHT = 240;
const FINIAL_HEIGHT = 18;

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

// Projection of the left roll, in row coordinates.
const AXIS = 15.5;
const RADIUS = 13.5;
const FORESHORTENING = 0.45;
const DROP = 3;
const RELEASE = Math.PI * 0.27;

function foldReach(width: number) {
  return Math.min(136, width * 0.255);
}

export function traceScroll(ctx: CanvasRenderingContext2D, y: number, w: number, h: number) {
  const reach = foldReach(w);
  ctx.save();
  ctx.translate(0, y);
  ctx.beginPath();

  // Follow the front of the roll, leaving it on the tangent.
  const depth = RADIUS * FORESHORTENING;
  const dx = RADIUS * Math.cos(RELEASE);
  const dy = depth * Math.sin(RELEASE);
  const slope = FORESHORTENING / Math.tan(RELEASE);
  const x = AXIS + dx;
  const tangentX = x + 17;
  const tangentY = DROP + dy - 17 * slope;
  ctx.ellipse(AXIS, DROP, RADIUS, depth, 0, Math.PI, RELEASE, true);
  ctx.bezierCurveTo(tangentX, tangentY, reach * 0.55, -8, reach, -8);
  ctx.bezierCurveTo(w * 0.42, -8, w * 0.65, 5, w - reach, 5);
  ctx.bezierCurveTo(w - 46, 5, w - 32, 10, w - 20, -8);

  ctx.lineTo(w - 19, h - 23);
  ctx.bezierCurveTo(w - 23, h + 9, w - 41, h + 10, w - reach, h + 10);
  ctx.bezierCurveTo(w * 0.62, h + 10, w * 0.45, h - 8, reach, h - 8);
  ctx.bezierCurveTo(reach * 0.55, h - 8, tangentX, h + tangentY, x, h + DROP + dy);
  ctx.ellipse(AXIS, h + DROP, RADIUS, depth, 0, RELEASE, Math.PI);
  ctx.bezierCurveTo(AXIS - RADIUS, h * 0.76, AXIS - RADIUS + 4, h * 0.36, AXIS - RADIUS, DROP);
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
  const radius = left ? RADIUS : 11;
  const depth = radius * FORESHORTENING;
  const crop = image.naturalHeight * FINIAL_HEIGHT / SPINDLE_HEIGHT;

  ctx.save();
  ctx.translate(left ? AXIS : w - 14.5, y + (left ? DROP : -10));
  if (!left) ctx.transform(1, 0, 1.5 / h, 1, 0, 0);

  ctx.drawImage(
    image, 0, image.naturalHeight - crop, image.naturalWidth, crop,
    -SPINDLE_WIDTH / 2, h + depth - 1, SPINDLE_WIDTH, FINIAL_HEIGHT,
  );
  if (!left) {
    // The right winding lies on top of the sheet. Use the original paper
    // texture between the two collars, clipped to its projected lower edge.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-radius, 0);
    ctx.lineTo(radius, 0);
    ctx.ellipse(0, h, radius, depth, 0, 0, Math.PI);
    ctx.closePath();
    ctx.clip();
    const inset = image.naturalWidth * 0.105;
    const pad = crop * 1.4;
    ctx.drawImage(
      image, inset, pad, image.naturalWidth - 2 * inset, image.naturalHeight - 2 * pad,
      -radius, 0, radius * 2, h + depth,
    );
    ctx.restore();
  }

  ctx.beginPath();
  ctx.ellipse(0, 0, radius, depth, 0, 0, 2 * Math.PI);
  const rim = ctx.createLinearGradient(0, -depth, 1, depth);
  rim.addColorStop(0, "#f2d69e");
  rim.addColorStop(0.45, "#a37a41");
  rim.addColorStop(1, "#64401f");
  ctx.fillStyle = rim;
  ctx.fill();
  ctx.strokeStyle = "#aa854e";
  ctx.lineWidth = 0.85;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, 0.5, radius - 2.5, depth - 1.3, 0, 0, 2 * Math.PI);
  ctx.fillStyle = "#4b301b";
  ctx.fill();
  ctx.strokeStyle = "#f7da9cb5";
  ctx.stroke();
  // The near rim occludes the bottom of the brass collar.
  ctx.beginPath();
  ctx.moveTo(-radius, -FINIAL_HEIGHT);
  ctx.lineTo(radius, -FINIAL_HEIGHT);
  ctx.ellipse(0, 0, radius, depth - 1, 0, 0, Math.PI);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(
    image, 0, 0, image.naturalWidth, crop,
    -SPINDLE_WIDTH / 2, depth - 1 - FINIAL_HEIGHT, SPINDLE_WIDTH, FINIAL_HEIGHT,
  );
  ctx.restore();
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
  left.addColorStop(0, "#714016aa");
  left.addColorStop(0.092, "#fff0bd50");
  left.addColorStop(0.16, "#fff9d633");
  left.addColorStop(0.3, "#95592344");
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
