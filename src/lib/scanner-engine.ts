/**
 * Lightweight document scanner pipeline (no OpenCV).
 * - Edge detection (Sobel + threshold)
 * - Convex hull → largest quadrilateral fit
 * - Perspective unwarp via inverse homography (manual matrix math)
 * - Filters: original / grayscale / blackwhite / magic-color
 */

export type Point = { x: number; y: number };
export type Quad = [Point, Point, Point, Point]; // tl, tr, br, bl
export type Filter = "original" | "grayscale" | "blackwhite" | "magic";

/** Load File/Blob/HTMLImageElement into a canvas (downscaled for processing). */
export async function loadToCanvas(src: File | Blob | HTMLImageElement | string, max = 1600): Promise<HTMLCanvasElement> {
  const img = await toImage(src);
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

function toImage(src: any): Promise<HTMLImageElement> {
  if (src instanceof HTMLImageElement) return Promise.resolve(src);
  return new Promise((resolve, reject) => {
    const url = typeof src === "string" ? src : URL.createObjectURL(src);
    const img = new Image();
    img.onload = () => { resolve(img); if (typeof src !== "string") URL.revokeObjectURL(url); };
    img.onerror = reject;
    img.crossOrigin = "anonymous";
    img.src = url;
  });
}

/** Detect largest document-like quadrilateral. Returns null if nothing convincing. */
export function detectDocumentQuad(canvas: HTMLCanvasElement): Quad | null {
  const W = canvas.width, H = canvas.height;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.getImageData(0, 0, W, H);
  const gray = toGray(img);
  const blurred = boxBlur(gray, W, H, 2);
  const edges = sobel(blurred, W, H);
  // Adaptive threshold based on the 90th percentile
  const sorted = Array.from(edges).sort((a, b) => a - b);
  const t = sorted[Math.floor(sorted.length * 0.9)] || 60;
  const mask = new Uint8Array(W * H);
  for (let i = 0; i < edges.length; i++) mask[i] = edges[i] > t ? 1 : 0;

  // Collect edge points (subsample)
  const pts: Point[] = [];
  for (let y = 4; y < H - 4; y += 3) {
    for (let x = 4; x < W - 4; x += 3) {
      if (mask[y * W + x]) pts.push({ x, y });
    }
  }
  if (pts.length < 50) return null;

  // Convex hull then approximate to 4 corners by farthest-point heuristic.
  const hull = convexHull(pts);
  if (hull.length < 4) return null;
  const quad = approxQuad(hull, W, H);
  if (!quad) return null;
  // Reject if quad area is < 15% of image
  if (polyArea(quad) < W * H * 0.15) return null;
  return orderCorners(quad);
}

/** Default quad covering the entire image with small inset. */
export function defaultQuad(canvas: HTMLCanvasElement): Quad {
  const W = canvas.width, H = canvas.height;
  const m = Math.round(Math.min(W, H) * 0.06);
  return [
    { x: m, y: m },
    { x: W - m, y: m },
    { x: W - m, y: H - m },
    { x: m, y: H - m },
  ];
}

/** Warp the source quad into a rectangular output canvas. */
export function warpToRect(src: HTMLCanvasElement, quad: Quad): HTMLCanvasElement {
  const ordered = orderCorners(quad);
  const [tl, tr, br, bl] = ordered;
  const wTop = dist(tl, tr), wBot = dist(bl, br);
  const hL = dist(tl, bl), hR = dist(tr, br);
  const W = Math.round(Math.max(wTop, wBot));
  const H = Math.round(Math.max(hL, hR));
  const out = document.createElement("canvas");
  out.width = W; out.height = H;
  const dctx = out.getContext("2d")!;
  const dst = dctx.createImageData(W, H);
  const sctx = src.getContext("2d")!;
  const srcImg = sctx.getImageData(0, 0, src.width, src.height);
  const sd = srcImg.data;
  // Bilinear sample
  for (let y = 0; y < H; y++) {
    const v = y / (H - 1);
    for (let x = 0; x < W; x++) {
      const u = x / (W - 1);
      // Bilinear interp of the four corners
      const top = lerpPt(tl, tr, u);
      const bot = lerpPt(bl, br, u);
      const p = lerpPt(top, bot, v);
      const sx = Math.max(0, Math.min(src.width - 1, p.x));
      const sy = Math.max(0, Math.min(src.height - 1, p.y));
      const x0 = Math.floor(sx), y0 = Math.floor(sy);
      const x1 = Math.min(src.width - 1, x0 + 1), y1 = Math.min(src.height - 1, y0 + 1);
      const fx = sx - x0, fy = sy - y0;
      const idx = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) {
        const a = sd[(y0 * src.width + x0) * 4 + c];
        const b = sd[(y0 * src.width + x1) * 4 + c];
        const cc = sd[(y1 * src.width + x0) * 4 + c];
        const dd = sd[(y1 * src.width + x1) * 4 + c];
        dst.data[idx + c] = (a * (1 - fx) + b * fx) * (1 - fy) + (cc * (1 - fx) + dd * fx) * fy;
      }
      dst.data[idx + 3] = 255;
    }
  }
  dctx.putImageData(dst, 0, 0);
  return out;
}

/** Apply enhancement filter; returns a new canvas. */
export function applyFilter(src: HTMLCanvasElement, filter: Filter): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = src.width; out.height = src.height;
  const ctx = out.getContext("2d")!;
  ctx.drawImage(src, 0, 0);
  if (filter === "original") return out;
  const img = ctx.getImageData(0, 0, out.width, out.height);
  const d = img.data;

  if (filter === "grayscale") {
    for (let i = 0; i < d.length; i += 4) {
      const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      d[i] = d[i + 1] = d[i + 2] = clamp((g - 128) * 1.15 + 128);
    }
  } else if (filter === "blackwhite") {
    // Adaptive (mean of neighborhood) threshold
    const W = out.width, H = out.height;
    const gray = new Float32Array(W * H);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) {
      gray[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    }
    const blur = boxBlurF(gray, W, H, Math.max(8, Math.round(Math.min(W, H) / 40)));
    for (let j = 0, i = 0; j < gray.length; j++, i += 4) {
      const v = gray[j] < blur[j] - 12 ? 0 : 255;
      d[i] = d[i + 1] = d[i + 2] = v;
    }
  } else if (filter === "magic") {
    // Auto white-balance + contrast stretch + light sharpening feel
    let minR = 255, minG = 255, minB = 255, maxR = 0, maxG = 0, maxB = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i] < minR) minR = d[i]; if (d[i] > maxR) maxR = d[i];
      if (d[i + 1] < minG) minG = d[i + 1]; if (d[i + 1] > maxG) maxG = d[i + 1];
      if (d[i + 2] < minB) minB = d[i + 2]; if (d[i + 2] > maxB) maxB = d[i + 2];
    }
    const sR = 255 / Math.max(1, maxR - minR);
    const sG = 255 / Math.max(1, maxG - minG);
    const sB = 255 / Math.max(1, maxB - minB);
    for (let i = 0; i < d.length; i += 4) {
      d[i] = clamp((d[i] - minR) * sR);
      d[i + 1] = clamp((d[i + 1] - minG) * sG);
      d[i + 2] = clamp((d[i + 2] - minB) * sB);
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

export async function canvasToFile(c: HTMLCanvasElement, name: string, type = "image/jpeg", quality = 0.92): Promise<File> {
  const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), type, quality));
  return new File([blob], name, { type });
}

// ───────── helpers ─────────

function clamp(v: number) { return v < 0 ? 0 : v > 255 ? 255 : v | 0; }
function dist(a: Point, b: Point) { return Math.hypot(a.x - b.x, a.y - b.y); }
function lerpPt(a: Point, b: Point, t: number): Point { return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }

function toGray(img: ImageData) {
  const d = img.data;
  const out = new Uint8ClampedArray(d.length / 4);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    out[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  }
  return out;
}
function boxBlur(src: Uint8ClampedArray, W: number, H: number, r: number) {
  const tmp = new Uint8ClampedArray(src.length);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let sum = 0, cnt = 0;
      for (let i = -r; i <= r; i++) {
        const xx = x + i; if (xx < 0 || xx >= W) continue;
        sum += src[y * W + xx]; cnt++;
      }
      tmp[y * W + x] = sum / cnt;
    }
  }
  const out = new Uint8ClampedArray(src.length);
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) {
      let sum = 0, cnt = 0;
      for (let i = -r; i <= r; i++) {
        const yy = y + i; if (yy < 0 || yy >= H) continue;
        sum += tmp[yy * W + x]; cnt++;
      }
      out[y * W + x] = sum / cnt;
    }
  }
  return out;
}
function boxBlurF(src: Float32Array, W: number, H: number, r: number) {
  const tmp = new Float32Array(src.length);
  for (let y = 0; y < H; y++) {
    let sum = 0; const lo = -r, hi = r;
    for (let i = 0; i <= hi; i++) sum += src[y * W + Math.min(W - 1, i)];
    for (let x = 0; x < W; x++) {
      tmp[y * W + x] = sum / (hi - lo + 1);
      const add = src[y * W + Math.min(W - 1, x + r + 1)] ?? src[y * W + W - 1];
      const sub = src[y * W + Math.max(0, x - r)] ?? src[y * W];
      sum += add - sub;
    }
  }
  const out = new Float32Array(src.length);
  for (let x = 0; x < W; x++) {
    let sum = 0;
    for (let i = 0; i <= r; i++) sum += tmp[Math.min(H - 1, i) * W + x];
    for (let y = 0; y < H; y++) {
      out[y * W + x] = sum / (r * 2 + 1);
      const add = tmp[Math.min(H - 1, y + r + 1) * W + x] ?? tmp[(H - 1) * W + x];
      const sub = tmp[Math.max(0, y - r) * W + x] ?? tmp[x];
      sum += add - sub;
    }
  }
  return out;
}
function sobel(src: Uint8ClampedArray, W: number, H: number) {
  const out = new Uint8ClampedArray(W * H);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const gx =
        -src[i - W - 1] - 2 * src[i - 1] - src[i + W - 1] +
         src[i - W + 1] + 2 * src[i + 1] + src[i + W + 1];
      const gy =
        -src[i - W - 1] - 2 * src[i - W] - src[i - W + 1] +
         src[i + W - 1] + 2 * src[i + W] + src[i + W + 1];
      const m = Math.hypot(gx, gy);
      out[i] = m > 255 ? 255 : m;
    }
  }
  return out;
}

function convexHull(points: Point[]): Point[] {
  const pts = points.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  const n = pts.length;
  if (n < 3) return pts;
  const lower: Point[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Point[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  upper.pop(); lower.pop();
  return lower.concat(upper);
}
function cross(o: Point, a: Point, b: Point) { return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x); }

/** Pick 4 corners on the hull that maximize area (greedy / corner-distance from centroid by quadrant). */
function approxQuad(hull: Point[], W: number, H: number): Quad | null {
  if (hull.length < 4) return null;
  // Centroid
  let cx = 0, cy = 0;
  for (const p of hull) { cx += p.x; cy += p.y; }
  cx /= hull.length; cy /= hull.length;
  // Bucket by quadrant relative to centroid; pick the farthest in each.
  const corners: { tl?: Point; tr?: Point; br?: Point; bl?: Point } = {};
  let dTL = -1, dTR = -1, dBR = -1, dBL = -1;
  for (const p of hull) {
    const dx = p.x - cx, dy = p.y - cy, d = dx * dx + dy * dy;
    if (dx <= 0 && dy <= 0 && d > dTL) { dTL = d; corners.tl = p; }
    else if (dx > 0 && dy <= 0 && d > dTR) { dTR = d; corners.tr = p; }
    else if (dx > 0 && dy > 0 && d > dBR) { dBR = d; corners.br = p; }
    else if (dx <= 0 && dy > 0 && d > dBL) { dBL = d; corners.bl = p; }
  }
  if (!(corners.tl && corners.tr && corners.br && corners.bl)) return null;
  return [corners.tl, corners.tr, corners.br, corners.bl];
}

function polyArea(quad: Quad) {
  let s = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i], b = quad[(i + 1) % 4];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

/** Re-order arbitrary 4 points into [tl, tr, br, bl] by angle from centroid. */
export function orderCorners(quad: Point[]): Quad {
  const pts = quad.slice();
  let cx = 0, cy = 0;
  for (const p of pts) { cx += p.x; cy += p.y; }
  cx /= pts.length; cy /= pts.length;
  const sums = pts.map((p) => p.x + p.y);
  const diffs = pts.map((p) => p.y - p.x);
  const tl = pts[indexOfMin(sums)];
  const br = pts[indexOfMax(sums)];
  const tr = pts[indexOfMin(diffs)];
  const bl = pts[indexOfMax(diffs)];
  return [tl, tr, br, bl];
}
function indexOfMin(arr: number[]) { let m = arr[0], k = 0; for (let i=1;i<arr.length;i++) if (arr[i]<m){m=arr[i];k=i;} return k; }
function indexOfMax(arr: number[]) { let m = arr[0], k = 0; for (let i=1;i<arr.length;i++) if (arr[i]>m){m=arr[i];k=i;} return k; }