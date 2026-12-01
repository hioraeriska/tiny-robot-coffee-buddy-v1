// Tiny Robot Coffee Buddy — procedural art entry.
// Draws one square PNG (1024x1024) of the cutest tiny robot buddy holding a
// cup of coffee, using only Node.js stdlib. Renders at 2x supersampling and
// box-downsamples for clean, antialiased edges, then encodes PNG by hand
// (zlib deflate + CRC32). No external assets, no network, no copied images:
// every pixel is authored by this program.
import { mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";

const SS = 2; // supersampling factor
const W = 1024 * SS;
const H = 1024 * SS;
const OUT_W = 1024;
const OUT_H = 1024;

type RGBA = [number, number, number, number]; // r,g,b, 0-255; a 0-1

const canvas = new Uint8ClampedArray(W * H * 4);

function blend(px: number, r: number, g: number, b: number, a: number): void {
  const i = px * 4;
  const sa = a;
  const da = 1 - sa;
  canvas[i] = Math.round(r * sa + canvas[i] * da);
  canvas[i + 1] = Math.round(g * sa + canvas[i + 1] * da);
  canvas[i + 2] = Math.round(b * sa + canvas[i + 2] * da);
  canvas[i + 3] = 255;
}

function put(x: number, y: number, c: RGBA): void {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  if (ix < 0 || iy < 0 || ix >= W || iy >= H) return;
  blend(iy * W + ix, c[0], c[1], c[2], c[3]);
}

function fillCircle(cx: number, cy: number, r: number, c: RGBA): void {
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(W - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(H - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy <= r * r) blend(y * W + x, c[0], c[1], c[2], c[3]);
    }
  }
}

function fillEllipse(cx: number, cy: number, rx: number, ry: number, c: RGBA): void {
  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(W - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry));
  const y1 = Math.min(H - 1, Math.ceil(cy + ry));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) blend(y * W + x, c[0], c[1], c[2], c[3]);
    }
  }
}

function inRoundRect(x: number, y: number, rx: number, ry: number, rw: number, rh: number, r: number): boolean {
  const cx = Math.max(rx + r, Math.min(x, rx + rw - r));
  const cy = Math.max(ry + r, Math.min(y, ry + rh - r));
  const dx = x - cx;
  const dy = y - cy;
  if (x >= rx + r && x <= rx + rw - r && y >= ry && y <= ry + rh) return true;
  if (y >= ry + r && y <= ry + rh - r && x >= rx && x <= rx + rw) return true;
  return dx * dx + dy * dy <= r * r;
}

function fillRoundRect(x: number, y: number, w: number, h: number, r: number, c: RGBA): void {
  const x0 = Math.max(0, Math.floor(x));
  const x1 = Math.min(W - 1, Math.ceil(x + w));
  const y0 = Math.max(0, Math.floor(y));
  const y1 = Math.min(H - 1, Math.ceil(y + h));
  for (let yy = y0; yy <= y1; yy++) {
    for (let xx = x0; xx <= x1; xx++) {
      if (inRoundRect(xx + 0.5, yy + 0.5, x, y, w, h, r)) blend(yy * W + xx, c[0], c[1], c[2], c[3]);
    }
  }
}

function rrOutline(x: number, y: number, w: number, h: number, r: number, ow: number, fill: RGBA, line: RGBA): void {
  fillRoundRect(x - ow, y - ow, w + 2 * ow, h + 2 * ow, r + ow, line);
  fillRoundRect(x, y, w, h, r, fill);
}

function circleOutline(cx: number, cy: number, r: number, ow: number, fill: RGBA, line: RGBA): void {
  fillCircle(cx, cy, r + ow, line);
  fillCircle(cx, cy, r, fill);
}

function fillPoly(points: Array<[number, number]>, c: RGBA): void {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of points) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const x0 = Math.max(0, Math.floor(minX));
  const x1 = Math.min(W - 1, Math.ceil(maxX));
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(H - 1, Math.ceil(maxY));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i];
        const [xj, yj] = points[j];
        if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) blend(y * W + x, c[0], c[1], c[2], c[3]);
    }
  }
}

function distToSeg(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const qx = x1 + t * dx, qy = y1 + t * dy;
  return Math.hypot(px - qx, py - qy);
}

function strokeSeg(x1: number, y1: number, x2: number, y2: number, w: number, c: RGBA): void {
  const r = w / 2;
  const x0 = Math.max(0, Math.floor(Math.min(x1, x2) - r));
  const x1b = Math.min(W - 1, Math.ceil(Math.max(x1, x2) + r));
  const y0 = Math.max(0, Math.floor(Math.min(y1, y2) - r));
  const y1b = Math.min(H - 1, Math.ceil(Math.max(y1, y2) + r));
  for (let y = y0; y <= y1b; y++) {
    for (let x = x0; x <= x1b; x++) {
      if (distToSeg(x + 0.5, y + 0.5, x1, y1, x2, y2) <= r) blend(y * W + x, c[0], c[1], c[2], c[3]);
    }
  }
}

function strokeQuad(x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w: number, c: RGBA): void {
  const N = 48;
  let px = x0, py = y0;
  for (let i = 1; i <= N; i++) {
    const t = i / N;
    const mt = 1 - t;
    const x = mt * mt * x0 + 2 * mt * t * cx + t * t * x1;
    const y = mt * mt * y0 + 2 * mt * t * cy + t * t * y1;
    strokeSeg(px, py, x, y, w, c);
    px = x; py = y;
  }
}

function heart(cx: number, cy: number, s: number, c: RGBA): void {
  // s = half-width of the heart
  fillCircle(cx - s * 0.45, cy - s * 0.25, s * 0.55, c);
  fillCircle(cx + s * 0.45, cy - s * 0.25, s * 0.55, c);
  fillPoly([[cx - s, cy - s * 0.1], [cx + s, cy - s * 0.1], [cx, cy + s * 0.95]], c);
}

function sparkle(cx: number, cy: number, s: number, c: RGBA): void {
  fillPoly([
    [cx, cy - s], [cx + s * 0.22, cy - s * 0.22], [cx + s, cy],
    [cx + s * 0.22, cy + s * 0.22], [cx, cy + s], [cx - s * 0.22, cy + s * 0.22],
    [cx - s, cy], [cx - s * 0.22, cy - s * 0.22],
  ], c);
}

// ---------- palette (warm, cozy) ----------
const INK: RGBA = [91, 58, 41, 1];        // warm dark brown outlines
const AMBER: RGBA = [255, 184, 92, 1];   // robot body honey amber
const AMBER_DK: RGBA = [240, 154, 46, 1];
const CREAM: RGBA = [255, 246, 230, 1];  // face / belly panels
const CORAL: RGBA = [255, 107, 107, 1];  // heart, blush accents
const BLUSH: RGBA = [255, 158, 138, 0.85];
const CUP: RGBA = [255, 253, 248, 1];
const COFFEE: RGBA = [139, 94, 60, 1];
const STEAM: RGBA = [255, 255, 255, 0.75];
const GOLD: RGBA = [255, 201, 77, 1];

const S = SS; // scale helper: all coordinates below are in 1024-space, *S

function draw(): void {
  // --- background: vertical warm gradient + soft sun glow ---
  for (let y = 0; y < H; y++) {
    const t = y / (H - 1);
    const r = Math.round(255 + (255 - 255) * t);
    const g = Math.round(248 + (238 - 248) * t);
    const b = Math.round(236 + (214 - 236) * t);
    for (let x = 0; x < W; x++) blend(y * W + x, r, g, b, 1);
  }
  // sun disc glow behind the robot
  const sunCx = 512 * S, sunCy = 470 * S, sunR = 400 * S;
  for (let y = Math.floor(sunCy - sunR); y <= Math.ceil(sunCy + sunR); y++) {
    if (y < 0 || y >= H) continue;
    for (let x = Math.floor(sunCx - sunR); x <= Math.ceil(sunCx + sunR); x++) {
      if (x < 0 || x >= W) continue;
      const d = Math.hypot(x + 0.5 - sunCx, y + 0.5 - sunCy) / sunR;
      if (d < 1) {
        const glow = (1 - d) * 0.55;
        blend(y * W + x, 255, 214, 150, glow * 0.5);
      }
    }
  }

  // --- soft clouds (top corners) ---
  const cloud: RGBA = [255, 255, 255, 0.85];
  fillEllipse(180 * S, 170 * S, 90 * S, 34 * S, cloud);
  fillEllipse(240 * S, 150 * S, 70 * S, 30 * S, cloud);
  fillEllipse(850 * S, 150 * S, 80 * S, 30 * S, cloud);
  fillEllipse(800 * S, 172 * S, 60 * S, 26 * S, cloud);

  // --- sparkles ---
  sparkle(250 * S, 300 * S, 16 * S, GOLD);
  sparkle(790 * S, 280 * S, 13 * S, GOLD);
  sparkle(830 * S, 500 * S, 11 * S, GOLD);
  sparkle(200 * S, 540 * S, 12 * S, GOLD);

  // --- floor rug + soft shadow ---
  fillEllipse(512 * S, 838 * S, 330 * S, 52 * S, [239, 207, 159, 1]);
  fillEllipse(512 * S, 836 * S, 255 * S, 30 * S, [91, 58, 41, 0.16]);

  // --- coffee beans on the floor ---
  for (const [bx, by] of [[300, 872], [728, 884]] as const) {
    fillEllipse(bx * S, by * S, 24 * S, 15 * S, [122, 82, 52, 1]);
    strokeQuad((bx - 14) * S, (by - 6) * S, bx * S, by * S, (bx + 14) * S, (by + 6) * S, 5 * S, [255, 246, 230, 0.9]);
  }

  // --- legs + feet (behind body) ---
  fillRoundRect(452 * S, 724 * S, 44 * S, 66 * S, 20 * S, AMBER);
  fillRoundRect(528 * S, 724 * S, 44 * S, 66 * S, 20 * S, AMBER);
  fillEllipse(474 * S, 796 * S, 40 * S, 16 * S, AMBER_DK);
  fillEllipse(550 * S, 796 * S, 40 * S, 16 * S, AMBER_DK);

  // --- left arm waving (behind body edge) ---
  strokeSeg(404 * S, 590 * S, 330 * S, 500 * S, 36 * S, INK);
  strokeSeg(404 * S, 590 * S, 330 * S, 500 * S, 26 * S, AMBER);
  fillCircle(326 * S, 494 * S, 28 * S, AMBER);
  fillCircle(326 * S, 494 * S, 28 * S, [255, 255, 255, 0.0]); // keep shape
  // wave fingers: two tiny bumps on the hand
  fillCircle(306 * S, 470 * S, 12 * S, AMBER);
  fillCircle(330 * S, 462 * S, 12 * S, AMBER);

  // --- body ---
  rrOutline(392 * S, 540 * S, 240 * S, 196 * S, 56 * S, 8 * S, AMBER, INK);
  // belly panel
  fillRoundRect(422 * S, 572 * S, 180 * S, 128 * S, 36 * S, CREAM);
  // tiny heart on the belly
  heart(512 * S, 636 * S, 26 * S, CORAL);
  // body shading: soft darker band at the bottom
  fillRoundRect(392 * S, 690 * S, 240 * S, 46 * S, 20 * S, [240, 154, 46, 0.35]);

  // --- right arm reaching to the cup ---
  strokeSeg(620 * S, 590 * S, 706 * S, 622 * S, 36 * S, INK);
  strokeSeg(620 * S, 590 * S, 706 * S, 622 * S, 26 * S, AMBER);
  fillCircle(710 * S, 624 * S, 26 * S, AMBER);

  // --- coffee cup (held up at chest height, right side) ---
  // saucer
  fillEllipse(758 * S, 686 * S, 74 * S, 15 * S, CUP);
  fillEllipse(758 * S, 682 * S, 74 * S, 13 * S, [238, 226, 214, 1]);
  // cup body (slightly tapered): polygon + rounded bottom
  fillPoly([[706 * S, 576 * S], [810 * S, 576 * S], [798 * S, 676 * S], [718 * S, 676 * S]], INK);
  fillPoly([[712 * S, 582 * S], [804 * S, 582 * S], [794 * S, 670 * S], [722 * S, 670 * S]], CUP);
  // coral band on the cup
  fillPoly([[710 * S, 616 * S], [806 * S, 616 * S], [802 * S, 644 * S], [714 * S, 644 * S]], CORAL);
  // coffee surface + latte heart
  fillEllipse(758 * S, 580 * S, 48 * S, 12 * S, COFFEE);
  heart(758 * S, 580 * S, 12 * S, [255, 246, 230, 1]);
  // handle (smooth curve)
  strokeQuad(810 * S, 600 * S, 850 * S, 624 * S, 808 * S, 648 * S, 11 * S, INK);
  // steam curls
  strokeQuad(736 * S, 556 * S, 720 * S, 516 * S, 740 * S, 482 * S, 10 * S, STEAM);
  strokeQuad(782 * S, 556 * S, 798 * S, 518 * S, 778 * S, 486 * S, 10 * S, STEAM);

  // --- antenna + heart tip ---
  strokeSeg(512 * S, 296 * S, 512 * S, 214 * S, 12 * S, INK);
  heart(512 * S, 186 * S, 26 * S, CORAL);

  // --- head ---
  rrOutline(352 * S, 292 * S, 320 * S, 232 * S, 64 * S, 8 * S, AMBER, INK);
  // face panel
  fillRoundRect(382 * S, 322 * S, 260 * S, 172 * S, 48 * S, CREAM);
  // head highlight
  fillRoundRect(372 * S, 306 * S, 120 * S, 26 * S, 13 * S, [255, 255, 255, 0.35]);
  // ears
  circleOutline(344 * S, 408 * S, 18 * S, 6 * S, AMBER, INK);
  circleOutline(680 * S, 408 * S, 18 * S, 6 * S, AMBER, INK);
  fillCircle(344 * S, 408 * S, 7 * S, INK);
  fillCircle(680 * S, 408 * S, 7 * S, INK);
  // eyes: big, dark, glossy, looking slightly toward the cup
  for (const ex of [452, 572] as const) {
    fillCircle(ex * S, 400 * S, 32 * S, [58, 46, 42, 1]);
    fillCircle((ex - 11) * S, 389 * S, 11 * S, [255, 255, 255, 1]);
    fillCircle((ex + 12) * S, 412 * S, 5 * S, [255, 255, 255, 0.85]);
  }
  // happy eyebrows
  strokeQuad(424 * S, 352 * S, 452 * S, 340 * S, 480 * S, 352 * S, 7 * S, INK);
  strokeQuad(544 * S, 352 * S, 572 * S, 340 * S, 600 * S, 352 * S, 7 * S, INK);
  // blush
  fillEllipse(418 * S, 452 * S, 22 * S, 13 * S, BLUSH);
  fillEllipse(606 * S, 452 * S, 22 * S, 13 * S, BLUSH);
  // smile
  strokeQuad(474 * S, 458 * S, 512 * S, 492 * S, 550 * S, 458 * S, 9 * S, INK);
}

// ---------- downsample 2x -> 1024 ----------
function downsample(): Uint8Array {
  const out = new Uint8Array(OUT_W * OUT_H * 4);
  for (let y = 0; y < OUT_H; y++) {
    for (let x = 0; x < OUT_W; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let dy = 0; dy < SS; dy++) {
        for (let dx = 0; dx < SS; dx++) {
          const i = ((y * SS + dy) * W + (x * SS + dx)) * 4;
          r += canvas[i]; g += canvas[i + 1]; b += canvas[i + 2]; a += canvas[i + 3];
        }
      }
      const o = (y * OUT_W + x) * 4;
      const n = SS * SS;
      out[o] = Math.round(r / n);
      out[o + 1] = Math.round(g / n);
      out[o + 2] = Math.round(b / n);
      out[o + 3] = Math.round(a / n);
    }
  }
  return out;
}

// ---------- minimal PNG encoder (RGBA8, filter 0 rows) ----------
const CRC_TABLE: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

function encodePng(rgba: Uint8Array, w: number, h: number): Buffer {
  const src = Buffer.from(rgba);
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0; // filter: none
    src.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const idat = deflateSync(raw, { level: 9 });
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function resolveOutDir(): string {
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR;
  if (fromEnv && fromEnv.trim().length > 0) return fromEnv;
  return "/output";
}

function main(): void {
  draw();
  const rgba = downsample();
  const png = encodePng(rgba, OUT_W, OUT_H);
  const outDir = resolveOutDir();
  mkdirSync(outDir, { recursive: true });
  const outPath = `${outDir.replace(/\/$/, "")}/entry.png`;
  writeFileSync(outPath, png);
  const sha = createHash("sha256").update(png).digest("hex");
  console.log(`wrote ${outPath} ${png.length} bytes sha256=${sha}`);
}

main();
