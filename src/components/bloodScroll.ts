// The shaft runs over the hide. Keep the barbs entirely in the gap between rows.
const OVERHANG = 28;
export const BLOOD_GAP = 2 * OVERHANG + 8;
export const BLOOD_MARGIN = 37;
const ROD_WIDTH = 44;
const EDGE = 10;

export function traceHideBounds(ctx: CanvasRenderingContext2D, y: number, width: number, height: number) {
  ctx.beginPath();
  ctx.rect(ROD_WIDTH / 2, y - EDGE, width - ROD_WIDTH, height + 2 * EDGE);
}

export function drawIronwork(
  ctx: CanvasRenderingContext2D,
  spindle: HTMLImageElement | null,
  y: number,
  width: number,
  height: number,
) {
  if (!spindle) return;
  for (const x of [0, width - ROD_WIDTH]) {
    ctx.drawImage(spindle, x, y - OVERHANG, ROD_WIDTH, height + 2 * OVERHANG);
  }
}

// Two scales of wear: long, shallow folds in the stretched hide and a
// splintered cut edge. The same cut must survive a resize or a change of beat.
function traceHide(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const half = ROD_WIDTH / 2;
  let seed = 171;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  ctx.beginPath();
  for (const bottom of [false, true]) {
    const span = width - 2 * half;
    for (let i = 0; i <= span; i++) {
      const x = bottom ? width - half - i : half + i;
      const pull = Math.exp(-Math.min(i, span - i) / 38);
      const fold = 2.3 * Math.sin(i * .021) + 1.3 * Math.sin(i * .076);
      const tear = random() ** 18 * 3.5 + random() * 1.9;
      const inset = 5 * pull + fold + tear;
      ctx.lineTo(x, bottom ? height + 5 - inset : -5 + inset);
    }
  }
  ctx.closePath();
}

// Bake once per size and state, including the shadows under the ironwork.
// Fret and bend knockouts use this exact same pattern as the row face.
export function makeHide(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  width: number,
  height: number,
  dpr: number,
  active: boolean,
) {
  const tile = document.createElement("canvas");
  tile.width = Math.ceil(width * dpr);
  tile.height = Math.ceil((height + 2 * EDGE) * dpr);
  const surface = tile.getContext("2d");
  if (!surface) return null;
  surface.scale(dpr, dpr);
  surface.translate(0, EDGE);
  traceHide(surface, width, height);
  surface.clip();

  // Preserve the scale of the grain on narrow staves.
  const crop = Math.min(image.naturalWidth, image.naturalHeight * width / height);
  surface.drawImage(
    image, (image.naturalWidth - crop) / 2, 0, crop, image.naturalHeight,
    0, -EDGE, width, height + 2 * EDGE,
  );
  surface.globalCompositeOperation = "screen";
  surface.globalAlpha = .52;
  surface.drawImage(tile, 0, -EDGE, width, height + 2 * EDGE);
  surface.globalAlpha = 1;
  const stain = surface.createLinearGradient(0, 0, 0, height);
  stain.addColorStop(0, active ? "#95000a99" : "#5f21151c");
  stain.addColorStop(.23, active ? "#50000966" : "#160e0e32");
  stain.addColorStop(.78, active ? "#42000a55" : "#160e0e24");
  stain.addColorStop(1, active ? "#8b000b88" : "#7015002b");
  surface.fillStyle = stain;
  surface.fillRect(0, -EDGE, width, height + EDGE * 2);
  surface.globalCompositeOperation = "source-over";

  for (const x of [0, width]) {
    const fold = surface.createLinearGradient(x, 0, x === 0 ? 92 : x - 92, 0);
    fold.addColorStop(.3, "#030101ee");
    fold.addColorStop(.405, "#09010172");
    fold.addColorStop(.51, "#ff815e16");
    fold.addColorStop(.68, "#00000032");
    fold.addColorStop(1, "#10000000");
    surface.fillStyle = fold;
    surface.fillRect(x === 0 ? 0 : width - 92, -EDGE, 92, height + EDGE * 2);
  }

  // Only the inner half of the ragged edge catches the light.
  surface.strokeStyle = active ? "#ff754d91" : "#e2a38158";
  surface.lineWidth = 2.3;
  surface.stroke();
  return { pattern: ctx.createPattern(tile, "no-repeat"), scale: 1 / dpr };
}

export function hideTransform(rowY: number, rowIndex: number, width: number, scale: number) {
  const flip = rowIndex % 2 !== 0;
  return new DOMMatrix().translate(flip ? width : 0, rowY - EDGE).scale(flip ? -scale : scale, scale);
}

// The ends come to a point like the quillons on the title swords.
export function drawBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  top: number,
  bottom: number,
) {
  const metal = ctx.createLinearGradient(0, top, 0, bottom);
  metal.addColorStop(0, "#e1b591");
  metal.addColorStop(.17, "#a67861");
  metal.addColorStop(.72, "#926659a6");
  metal.addColorStop(1, "#d5ab87");
  ctx.fillStyle = metal;
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(x + 3, top + 9);
  ctx.lineTo(x + .55, top + 13);
  ctx.lineTo(x + .55, bottom - 10);
  ctx.lineTo(x + 2, bottom - 7);
  ctx.lineTo(x, bottom);
  ctx.lineTo(x - 2, bottom - 7);
  ctx.lineTo(x - .55, bottom - 10);
  ctx.lineTo(x - .55, top + 13);
  ctx.lineTo(x - 3, top + 9);
  ctx.closePath();
  ctx.fill();
}

export function drawGarnet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const rx = width / 2;
  const ry = height / 2;
  const ruby = ctx.createLinearGradient(x, y - ry, x, y + ry);
  ruby.addColorStop(0, "#ff5844");
  ruby.addColorStop(.32, "#b40515");
  ruby.addColorStop(.76, "#6e000d");
  ruby.addColorStop(1, "#ed1722");
  ctx.fillStyle = ruby;
  ctx.strokeStyle = "#f6bd92";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y - ry);
  ctx.lineTo(x + rx, y - ry * .57);
  ctx.lineTo(x + rx, y + ry * .57);
  ctx.lineTo(x, y + ry);
  ctx.lineTo(x - rx, y + ry * .57);
  ctx.lineTo(x - rx, y - ry * .57);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}
