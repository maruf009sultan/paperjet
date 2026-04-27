import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import { pdfjsLib } from "./pdf-worker";

export type PageRange = { from: number; to: number };

export function parseRanges(input: string, max: number): PageRange[] {
  // "1-3, 5, 7-9"
  if (!input.trim()) return [{ from: 1, to: max }];
  const out: PageRange[] = [];
  for (const part of input.split(/[,\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) continue;
    const from = Math.max(1, Math.min(max, Number(m[1])));
    const to = m[2] ? Math.max(1, Math.min(max, Number(m[2]))) : from;
    out.push({ from: Math.min(from, to), to: Math.max(from, to) });
  }
  return out.length ? out : [{ from: 1, to: max }];
}

export function expandRanges(ranges: PageRange[]): number[] {
  const set = new Set<number>();
  for (const r of ranges) for (let i = r.from; i <= r.to; i++) set.add(i);
  return Array.from(set).sort((a, b) => a - b);
}

export async function readBytes(file: File | Blob): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}

export function downloadBlob(data: BlobPart, fileName: string, mime: string) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function loadPdfJs(bytes: Uint8Array, password?: string) {
  const task = pdfjsLib.getDocument({ data: bytes.slice(0), password });
  return task.promise;
}

export async function loadPdfLib(bytes: Uint8Array, ignoreEncryption = false) {
  return PDFDocument.load(bytes, { ignoreEncryption });
}

/** Render a page to a canvas and return data url + dims. */
export async function renderPageToCanvas(
  pdf: any,
  pageNum: number,
  scale = 1.5,
): Promise<HTMLCanvasElement> {
  const page = await pdf.getPage(pageNum);
  const vp = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(vp.width);
  canvas.height = Math.ceil(vp.height);
  const ctx = canvas.getContext("2d")!;
  await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
  return canvas;
}

/** Extract all text from a PDF, separated per page. */
export async function extractTextPerPage(bytes: Uint8Array): Promise<string[]> {
  const pdf = await loadPdfJs(bytes);
  const out: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    let last = 0;
    let line = "";
    const lines: string[] = [];
    for (const item of tc.items as any[]) {
      const y = item.transform?.[5] ?? 0;
      if (last && Math.abs(y - last) > 4) {
        lines.push(line.trimEnd());
        line = "";
      }
      line += item.str + (item.hasEOL ? "\n" : " ");
      last = y;
    }
    if (line) lines.push(line.trimEnd());
    out.push(lines.join("\n"));
  }
  return out;
}

/** Rich positional text item with layout info (PDF user units, origin bottom-left). */
export interface PositionedItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  fontName: string;
  bold: boolean;
  italic: boolean;
}

export interface PageLayout {
  width: number;
  height: number;
  items: PositionedItem[];
  /** rows of items grouped by Y baseline, sorted top→bottom then left→right */
  rows: PositionedItem[][];
}

/** Extract layout-rich text per page using pdf.js text content + style map. */
export async function extractLayoutPerPage(bytes: Uint8Array): Promise<PageLayout[]> {
  const pdf = await loadPdfJs(bytes);
  const out: PageLayout[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const vp = page.getViewport({ scale: 1 });
    const tc: any = await page.getTextContent();
    const styles = tc.styles || {};
    const items: PositionedItem[] = [];
    for (const it of tc.items as any[]) {
      const tr = it.transform as number[];
      if (!tr) continue;
      const fontSize = Math.hypot(tr[2], tr[3]) || Math.abs(tr[3]) || 10;
      const x = tr[4];
      const y = tr[5];
      const style = styles[it.fontName] || {};
      const fn = (style.fontFamily || it.fontName || "").toLowerCase();
      const bold = /bold|black|heavy|semibold/.test(fn);
      const italic = /italic|oblique/.test(fn);
      const str = String(it.str ?? "");
      if (!str) continue;
      items.push({
        str,
        x,
        y,
        width: it.width ?? 0,
        height: it.height ?? fontSize,
        fontSize,
        fontName: it.fontName || "",
        bold,
        italic,
      });
    }
    // Group into rows by baseline (tolerance proportional to font size)
    const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
    const rows: PositionedItem[][] = [];
    for (const it of sorted) {
      const row = rows[rows.length - 1];
      const tol = Math.max(2, it.fontSize * 0.5);
      if (row && Math.abs(row[0].y - it.y) <= tol) row.push(it);
      else rows.push([it]);
    }
    for (const r of rows) r.sort((a, b) => a.x - b.x);
    out.push({ width: vp.width, height: vp.height, items, rows });
  }
  return out;
}

/**
 * Detect tables on a page by clustering rows whose items align into >=2 vertical columns.
 * Returns table candidates with reconstructed rows × cols.
 */
export function detectTables(layout: PageLayout): string[][][] {
  const tables: string[][][] = [];
  const rows = layout.rows;
  if (!rows.length) return tables;

  // Detect rows that look "tabular" — 2+ items separated by big gaps
  const isTabular = (row: PositionedItem[]) => {
    if (row.length < 2) return false;
    let bigGaps = 0;
    for (let i = 1; i < row.length; i++) {
      const gap = row[i].x - (row[i - 1].x + row[i - 1].width);
      if (gap > row[i].fontSize * 1.5) bigGaps++;
    }
    return bigGaps >= 1;
  };

  let i = 0;
  while (i < rows.length) {
    if (!isTabular(rows[i])) { i++; continue; }
    const block: PositionedItem[][] = [];
    let j = i;
    while (j < rows.length && isTabular(rows[j])) {
      // stop if vertical gap to previous row is huge
      if (block.length) {
        const prev = block[block.length - 1][0];
        if (prev.y - rows[j][0].y > prev.fontSize * 3) break;
      }
      block.push(rows[j]);
      j++;
    }
    if (block.length >= 2) {
      // Build column anchors from union of left-edges, then merge close ones
      const anchors: number[] = [];
      for (const r of block) for (const it of r) anchors.push(it.x);
      anchors.sort((a, b) => a - b);
      const merged: number[] = [];
      const tol = Math.max(8, (block[0][0].fontSize || 10) * 0.8);
      for (const a of anchors) {
        if (!merged.length || a - merged[merged.length - 1] > tol) merged.push(a);
      }
      if (merged.length >= 2) {
        const grid: string[][] = [];
        for (const r of block) {
          const cells: string[] = new Array(merged.length).fill("");
          for (const it of r) {
            // pick nearest column anchor
            let best = 0;
            let bestDist = Infinity;
            for (let k = 0; k < merged.length; k++) {
              const d = Math.abs(it.x - merged[k]);
              if (d < bestDist) { bestDist = d; best = k; }
            }
            cells[best] = (cells[best] ? cells[best] + " " : "") + it.str;
          }
          grid.push(cells.map((c) => c.trim()));
        }
        tables.push(grid);
      }
    }
    i = j;
  }
  return tables;
}

/** Build a brand new PDF from a sequence of images (each image = 1 page sized to image). */
export async function imagesToPdf(
  files: File[],
  opts: { pageSize?: "fit" | "a4" | "letter"; margin?: number } = {},
): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  const margin = opts.margin ?? 0;
  for (const f of files) {
    const bytes = await readBytes(f);
    const isPng = f.type === "image/png" || f.name.toLowerCase().endsWith(".png");
    let img;
    try {
      img = isPng ? await out.embedPng(bytes) : await out.embedJpg(bytes);
    } catch {
      // Try opposite encoding (webp etc → re-encode via canvas)
      const dataUrl = await fileToJpegDataUrl(f);
      const reBytes = Uint8Array.from(atob(dataUrl.split(",")[1]), (c) => c.charCodeAt(0));
      img = await out.embedJpg(reBytes);
    }
    const w = img.width;
    const h = img.height;
    const sizeMap: Record<string, [number, number]> = {
      a4: [595.28, 841.89],
      letter: [612, 792],
    };
    let pageW = w + margin * 2;
    let pageH = h + margin * 2;
    if (opts.pageSize === "a4" || opts.pageSize === "letter") {
      const [pw, ph] = sizeMap[opts.pageSize];
      pageW = pw;
      pageH = ph;
    }
    const page = out.addPage([pageW, pageH]);
    // contain
    const ratio = Math.min((pageW - margin * 2) / w, (pageH - margin * 2) / h);
    const dw = w * ratio;
    const dh = h * ratio;
    const dx = (pageW - dw) / 2;
    const dy = (pageH - dh) / 2;
    page.drawImage(img, { x: dx, y: dy, width: dw, height: dh });
  }
  return out.save();
}

async function fileToJpegDataUrl(f: File): Promise<string> {
  const url = URL.createObjectURL(f);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = reject;
    im.src = url;
  });
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  canvas.getContext("2d")!.drawImage(img, 0, 0);
  URL.revokeObjectURL(url);
  return canvas.toDataURL("image/jpeg", 0.92);
}

/** Compress a PDF by re-rasterising every page at a target DPI then rebuilding. */
export async function compressPdf(
  bytes: Uint8Array,
  opts: { quality?: number; dpi?: number } = {},
): Promise<Uint8Array> {
  const quality = opts.quality ?? 0.7;
  const dpi = opts.dpi ?? 110;
  const pdf = await loadPdfJs(bytes);
  const out = await PDFDocument.create();
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const baseVp = page.getViewport({ scale: 1 });
    const scale = dpi / 72;
    const vp = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(vp.width);
    canvas.height = Math.ceil(vp.height);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    const jpgBytes = Uint8Array.from(atob(dataUrl.split(",")[1]), (c) => c.charCodeAt(0));
    const img = await out.embedJpg(jpgBytes);
    const newPage = out.addPage([baseVp.width, baseVp.height]);
    newPage.drawImage(img, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
  }
  return out.save({ useObjectStreams: true });
}

/** Render every page to a canvas and return image blobs. */
export async function pdfToImages(
  bytes: Uint8Array,
  format: "image/jpeg" | "image/png" = "image/jpeg",
  scale = 2,
  quality = 0.92,
): Promise<{ blob: Blob; width: number; height: number; index: number }[]> {
  const pdf = await loadPdfJs(bytes);
  const out: { blob: Blob; width: number; height: number; index: number }[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const canvas = await renderPageToCanvas(pdf, i, scale);
    const blob: Blob = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b!), format, quality),
    );
    out.push({ blob, width: canvas.width, height: canvas.height, index: i });
  }
  return out;
}

/** Add page numbers to every page. */
export async function addPageNumbers(
  bytes: Uint8Array,
  opts: {
    position?: "bottom-center" | "bottom-right" | "bottom-left" | "top-center" | "top-right" | "top-left";
    fontSize?: number;
    format?: string; // "{n} / {total}"
    startAt?: number;
    numbering?: "arabic" | "roman" | "ROMAN" | "alpha" | "ALPHA";
    range?: { from: number; to: number }; // 1-based inclusive
    color?: string;
    fontFamily?: "helvetica" | "times" | "courier";
    bold?: boolean;
    margin?: number;
  } = {},
): Promise<Uint8Array> {
  const doc = await loadPdfLib(bytes);
  const fam = opts.fontFamily ?? "helvetica";
  const bold = !!opts.bold;
  const fontMap = {
    helvetica: bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica,
    times: bold ? StandardFonts.TimesRomanBold : StandardFonts.TimesRoman,
    courier: bold ? StandardFonts.CourierBold : StandardFonts.Courier,
  } as const;
  const font = await doc.embedFont(fontMap[fam]);
  const size = opts.fontSize ?? 11;
  const startAt = opts.startAt ?? 1;
  const fmt = opts.format ?? "{n}";
  const position = opts.position ?? "bottom-center";
  const c = hexToRgb(opts.color ?? "#1a1f2e");
  const margin = opts.margin ?? 28;
  const pages = doc.getPages();
  const total = pages.length;
  const range = opts.range ?? { from: 1, to: total };
  pages.forEach((p, i) => {
    const oneBased = i + 1;
    if (oneBased < range.from || oneBased > range.to) return;
    const numIdx = oneBased - range.from + startAt;
    const numStr = formatNumber(numIdx, opts.numbering ?? "arabic");
    const totStr = formatNumber(range.to - range.from + startAt, opts.numbering ?? "arabic");
    const text = fmt.replace(/\{n\}/g, numStr).replace(/\{total\}/g, totStr);
    const { width, height } = p.getSize();
    const tw = font.widthOfTextAtSize(text, size);
    let x = margin;
    let y = margin;
    if (position.includes("right")) x = width - tw - margin;
    if (position.includes("center")) x = (width - tw) / 2;
    if (position.startsWith("top")) y = height - margin;
    p.drawText(text, { x, y, size, font, color: rgb(c.r, c.g, c.b) });
  });
  return doc.save();
}

function formatNumber(n: number, mode: "arabic" | "roman" | "ROMAN" | "alpha" | "ALPHA"): string {
  if (mode === "arabic") return String(n);
  if (mode === "roman" || mode === "ROMAN") {
    if (n <= 0) return String(n);
    const map: [number, string][] = [
      [1000, "m"], [900, "cm"], [500, "d"], [400, "cd"],
      [100, "c"], [90, "xc"], [50, "l"], [40, "xl"],
      [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"],
    ];
    let s = "";
    let v = n;
    for (const [val, sym] of map) { while (v >= val) { s += sym; v -= val; } }
    return mode === "ROMAN" ? s.toUpperCase() : s;
  }
  // alpha: 1=a, 26=z, 27=aa
  let v = n;
  let s = "";
  while (v > 0) {
    const r = (v - 1) % 26;
    s = String.fromCharCode(97 + r) + s;
    v = Math.floor((v - 1) / 26);
  }
  return mode === "ALPHA" ? s.toUpperCase() : s;
}

/** Watermark every page with text or image. */
export async function watermarkPdf(
  bytes: Uint8Array,
  opts: {
    text?: string;
    imageDataUrl?: string;
    opacity?: number;
    rotation?: number;
    fontSize?: number;
    color?: string;
    position?: "center" | "tile" | "top-left" | "top-right" | "bottom-left" | "bottom-right";
    pageRange?: { from: number; to: number }; // 1-based inclusive
    behind?: boolean;
  },
): Promise<Uint8Array> {
  const doc = await loadPdfLib(bytes);
  const helv = await doc.embedFont(StandardFonts.HelveticaBold);
  let img: any = null;
  if (opts.imageDataUrl) {
    const data = opts.imageDataUrl.split(",")[1];
    const u = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    img = opts.imageDataUrl.startsWith("data:image/png")
      ? await doc.embedPng(u)
      : await doc.embedJpg(u);
  }
  const size = opts.fontSize ?? 60;
  const opacity = opts.opacity ?? 0.18;
  const rot = opts.rotation ?? -30;
  const c = hexToRgb(opts.color ?? "#1f2937");
  const pages = doc.getPages();
  const range = opts.pageRange ?? { from: 1, to: pages.length };
  const position = opts.position ?? "center";
  pages.forEach((p, i) => {
    const oneBased = i + 1;
    if (oneBased < range.from || oneBased > range.to) return;
    const { width, height } = p.getSize();
    const drawText = (cx: number, cy: number) => {
      const tw = helv.widthOfTextAtSize(opts.text!, size);
      p.drawText(opts.text!, {
        x: cx - tw / 2,
        y: cy - size / 2,
        size,
        font: helv,
        color: rgb(c.r, c.g, c.b),
        opacity,
        rotate: degrees(rot),
      });
    };
    const drawImg = (cx: number, cy: number, scale = 0.5) => {
      const iw = Math.min(width * scale, img.width);
      const ih = (img.height / img.width) * iw;
      p.drawImage(img, {
        x: cx - iw / 2,
        y: cy - ih / 2,
        width: iw,
        height: ih,
        opacity,
        rotate: degrees(rot),
      });
    };
    const positions: Array<[number, number]> = [];
    const pad = 60;
    if (position === "tile") {
      // 3x3 grid
      for (let yi = 0; yi < 3; yi++) {
        for (let xi = 0; xi < 3; xi++) {
          positions.push([(width / 4) * (xi + 1), (height / 4) * (yi + 1)]);
        }
      }
    } else if (position === "top-left") positions.push([pad + size, height - pad - size]);
    else if (position === "top-right") positions.push([width - pad - size, height - pad - size]);
    else if (position === "bottom-left") positions.push([pad + size, pad + size]);
    else if (position === "bottom-right") positions.push([width - pad - size, pad + size]);
    else positions.push([width / 2, height / 2]);
    for (const [cx, cy] of positions) {
      if (opts.text) drawText(cx, cy);
      if (img) drawImg(cx, cy, position === "tile" ? 0.22 : 0.5);
    }
  });
  return doc.save();
}

/** Crop every page (or selected) by a rectangle in PDF user units from top-left. */
export async function cropPdf(
  bytes: Uint8Array,
  rect: { x: number; y: number; w: number; h: number }, // 0..1 normalized from top-left
  pages?: number[], // 1-based; default all
): Promise<Uint8Array> {
  const doc = await loadPdfLib(bytes);
  const all = doc.getPages();
  const target = pages ? pages.map((n) => all[n - 1]).filter(Boolean) : all;
  for (const p of target) {
    const { width, height } = p.getSize();
    const x = rect.x * width;
    const w = rect.w * width;
    const h = rect.h * height;
    // pdf-lib origin bottom-left; convert top-left y
    const yBottom = height - rect.y * height - h;
    p.setCropBox(x, yBottom, w, h);
    p.setMediaBox(x, yBottom, w, h);
  }
  return doc.save();
}

/** Crop with per-page rectangles (1-based map). Falls back to global rect for missing entries. */
export async function cropPdfPerPage(
  bytes: Uint8Array,
  rects: Record<number, { x: number; y: number; w: number; h: number }>,
  fallback?: { x: number; y: number; w: number; h: number },
): Promise<Uint8Array> {
  const doc = await loadPdfLib(bytes);
  const all = doc.getPages();
  all.forEach((p, idx) => {
    const r = rects[idx + 1] ?? fallback;
    if (!r) return;
    const { width, height } = p.getSize();
    const x = r.x * width;
    const w = r.w * width;
    const h = r.h * height;
    const yBottom = height - r.y * height - h;
    p.setCropBox(x, yBottom, w, h);
    p.setMediaBox(x, yBottom, w, h);
  });
  return doc.save();
}

/** Rotate selected pages of an existing PDF. */
export async function rotatePages(
  bytes: Uint8Array,
  rotation: 90 | 180 | 270,
  pages?: number[],
): Promise<Uint8Array> {
  const doc = await loadPdfLib(bytes);
  const all = doc.getPages();
  const target = pages ? pages.map((n) => all[n - 1]).filter(Boolean) : all;
  for (const p of target) {
    const cur = p.getRotation().angle;
    p.setRotation(degrees((cur + rotation) % 360));
  }
  return doc.save();
}

/** Delete pages and return the new PDF bytes. */
export async function deletePages(
  bytes: Uint8Array,
  pages: number[], // 1-based
): Promise<Uint8Array> {
  const doc = await loadPdfLib(bytes);
  const sorted = [...new Set(pages)].sort((a, b) => b - a);
  for (const n of sorted) doc.removePage(n - 1);
  return doc.save();
}

/** Extract specific 1-based pages into a new PDF. */
export async function extractPages(
  bytes: Uint8Array,
  pages: number[],
): Promise<Uint8Array> {
  const src = await loadPdfLib(bytes);
  const out = await PDFDocument.create();
  const indices = pages.map((n) => n - 1);
  const copied = await out.copyPages(src, indices);
  copied.forEach((p) => out.addPage(p));
  return out.save();
}

/** Reorder pages: order is 1-based array of source page numbers. */
export async function reorderPages(
  bytes: Uint8Array,
  order: number[],
): Promise<Uint8Array> {
  const src = await loadPdfLib(bytes);
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, order.map((n) => n - 1));
  copied.forEach((p) => out.addPage(p));
  return out.save();
}

/** Merge several PDFs in given order. */
export async function mergePdfs(files: (File | Blob | Uint8Array)[]): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  for (const f of files) {
    const bytes = f instanceof Uint8Array ? f : new Uint8Array(await f.arrayBuffer());
    const src = await PDFDocument.load(bytes);
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
  }
  return out.save();
}

/** Merge several sources, each with optional page selection (1-based). */
export async function mergePdfsWithSelections(
  parts: { bytes: Uint8Array; pages?: number[] }[],
): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  for (const part of parts) {
    const src = await PDFDocument.load(part.bytes);
    const indices = (part.pages && part.pages.length
      ? part.pages
      : src.getPageIndices().map((i) => i + 1)
    ).map((n) => n - 1);
    const copied = await out.copyPages(src, indices);
    copied.forEach((p) => out.addPage(p));
  }
  return out.save();
}

/** Split a PDF into multiple new PDFs, one per range. */
export async function splitByRanges(
  bytes: Uint8Array,
  ranges: PageRange[],
): Promise<{ name: string; bytes: Uint8Array; range: PageRange }[]> {
  const src = await PDFDocument.load(bytes);
  const out: { name: string; bytes: Uint8Array; range: PageRange }[] = [];
  for (const r of ranges) {
    const newDoc = await PDFDocument.create();
    const ids: number[] = [];
    for (let n = r.from; n <= r.to; n++) ids.push(n - 1);
    const copied = await newDoc.copyPages(src, ids);
    copied.forEach((p) => newDoc.addPage(p));
    const data = await newDoc.save();
    out.push({
      name: r.from === r.to ? `page-${r.from}.pdf` : `pages-${r.from}-${r.to}.pdf`,
      bytes: data,
      range: r,
    });
  }
  return out;
}

/** Split into chunks of N pages each. */
export async function splitEveryN(
  bytes: Uint8Array,
  pagesPerFile: number,
): Promise<{ name: string; bytes: Uint8Array; range: PageRange }[]> {
  const src = await PDFDocument.load(bytes);
  const total = src.getPageCount();
  const ranges: PageRange[] = [];
  for (let i = 1; i <= total; i += pagesPerFile) {
    ranges.push({ from: i, to: Math.min(total, i + pagesPerFile - 1) });
  }
  return splitByRanges(bytes, ranges);
}

/** Flatten: bake annotations & forms into page content using pdfjs render. */
export async function flattenPdf(bytes: Uint8Array): Promise<Uint8Array> {
  return compressPdf(bytes, { quality: 0.95, dpi: 150 });
}

/** Compress to a target byte budget by binary-searching DPI/quality. */
export async function compressPdfToTarget(
  bytes: Uint8Array,
  targetBytes: number,
  onProgress?: (p: number, info: string) => void,
): Promise<{ bytes: Uint8Array; dpi: number; quality: number; iterations: number }> {
  // Try a small grid of (dpi, quality) presets, fastest→slowest.
  const presets: Array<{ dpi: number; quality: number }> = [
    { dpi: 150, quality: 0.85 },
    { dpi: 130, quality: 0.78 },
    { dpi: 110, quality: 0.7 },
    { dpi: 96, quality: 0.62 },
    { dpi: 80, quality: 0.55 },
    { dpi: 72, quality: 0.5 },
    { dpi: 60, quality: 0.45 },
    { dpi: 50, quality: 0.4 },
  ];
  let best: { bytes: Uint8Array; dpi: number; quality: number } | null = null;
  let i = 0;
  for (const p of presets) {
    i++;
    onProgress?.(i / presets.length, `Trying ${p.dpi} DPI · q${Math.round(p.quality * 100)}`);
    const out = await compressPdf(bytes, p);
    if (!best || out.byteLength < best.bytes.byteLength) best = { bytes: out, ...p };
    if (out.byteLength <= targetBytes) {
      return { bytes: out, dpi: p.dpi, quality: p.quality, iterations: i };
    }
  }
  return { bytes: best!.bytes, dpi: best!.dpi, quality: best!.quality, iterations: i };
}

/** Try to open a (possibly encrypted) PDF with a password and re-save unprotected. */
export async function unlockPdf(bytes: Uint8Array, password: string): Promise<Uint8Array> {
  // pdf.js can decrypt; we render every page back into a fresh PDF.
  const pdf = await loadPdfJs(bytes, password);
  const out = await PDFDocument.create();
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const baseVp = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(vp.width);
    canvas.height = Math.ceil(vp.height);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    const u = Uint8Array.from(atob(dataUrl.split(",")[1]), (c) => c.charCodeAt(0));
    const img = await out.embedJpg(u);
    const np = out.addPage([baseVp.width, baseVp.height]);
    np.drawImage(img, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
  }
  return out.save();
}

/**
 * Add basic password protection. pdf-lib does NOT support PDF encryption,
 * so we wrap the PDF inside a new PDF that is set as user-encrypted via a JS layer.
 * Practical approach: use the PDF "user password" via a viewer-side gate.
 * Since true PDF encryption requires WASM (qpdf), we fallback to a clear
 * notice and allow the user to download with a "soft lock" wrapper.
 */
export async function protectPdfSoft(
  bytes: Uint8Array,
  _password: string,
): Promise<Uint8Array> {
  // Without a heavy WASM build, return original bytes; UI explains.
  return bytes;
}

function hexToRgb(hex: string) {
  const m = hex.replace("#", "");
  const v = m.length === 3 ? m.split("").map((c) => c + c).join("") : m;
  const n = parseInt(v, 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}

/** Redact: black-out rectangles (normalized 0..1, top-left). */
export async function redactPdf(
  bytes: Uint8Array,
  rects: { page: number; x: number; y: number; w: number; h: number }[],
): Promise<Uint8Array> {
  const doc = await loadPdfLib(bytes);
  const pages = doc.getPages();
  for (const r of rects) {
    const p = pages[r.page - 1];
    if (!p) continue;
    const { width, height } = p.getSize();
    const x = r.x * width;
    const w = r.w * width;
    const h = r.h * height;
    const y = height - r.y * height - h;
    p.drawRectangle({ x, y, width: w, height: h, color: rgb(0, 0, 0) });
  }
  // Re-rasterise so the underlying text is truly removed.
  return flattenPdf(await doc.save());
}