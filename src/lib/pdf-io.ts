import { PDFDocument, StandardFonts, degrees, rgb, PageSizes } from "pdf-lib";
import { pdfjsLib } from "./pdf-worker";
import type { PdfDoc, Annotation } from "./types";
import { uid } from "./editor-store";

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const m = hex.replace("#", "");
  const v = m.length === 3 ? m.split("").map((c) => c + c).join("") : m;
  const n = parseInt(v, 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}

export async function loadPdfFromFile(file: File): Promise<PdfDoc> {
  const buf = new Uint8Array(await file.arrayBuffer());
  // pdfjs needs a fresh copy because it transfers ownership
  const task = pdfjsLib.getDocument({ data: buf.slice(0) });
  const pdf = await task.promise;
  const sourceId = uid();
  const pages = [];
  for (let i = 0; i < pdf.numPages; i++) {
    const page = await pdf.getPage(i + 1);
    const vp = page.getViewport({ scale: 1 });
    pages.push({
      id: uid(),
      sourceId,
      originalIndex: i,
      rotation: 0 as const,
      width: vp.width,
      height: vp.height,
    });
  }
  return {
    fileName: file.name,
    fileBytes: buf,
    primarySourceId: sourceId,
    sources: { [sourceId]: buf },
    pages,
    annotations: [],
  };
}

export interface LoadedSource {
  sourceId: string;
  bytes: Uint8Array;
  pages: { originalIndex: number; width: number; height: number }[];
}

/**
 * Load an additional PDF as a new source. Caller is responsible for adding
 * the bytes to doc.sources and inserting page metas.
 */
export async function loadAdditionalPdf(file: File): Promise<LoadedSource> {
  const buf = new Uint8Array(await file.arrayBuffer());
  const task = pdfjsLib.getDocument({ data: buf.slice(0) });
  const pdf = await task.promise;
  const pages: LoadedSource["pages"] = [];
  for (let i = 0; i < pdf.numPages; i++) {
    const page = await pdf.getPage(i + 1);
    const vp = page.getViewport({ scale: 1 });
    pages.push({ originalIndex: i, width: vp.width, height: vp.height });
  }
  return { sourceId: uid(), bytes: buf, pages };
}

/** Standard A4 portrait dimensions in PDF user-space units (points). */
export function blankPageSize(): { width: number; height: number } {
  const [w, h] = PageSizes.A4;
  return { width: w, height: h };
}

export async function exportPdf(doc: PdfDoc): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  const fontMap = {
    Helvetica: {
      regular: await out.embedFont(StandardFonts.Helvetica),
      bold: await out.embedFont(StandardFonts.HelveticaBold),
      italic: await out.embedFont(StandardFonts.HelveticaOblique),
      boldItalic: await out.embedFont(StandardFonts.HelveticaBoldOblique),
    },
    Times: {
      regular: await out.embedFont(StandardFonts.TimesRoman),
      bold: await out.embedFont(StandardFonts.TimesRomanBold),
      italic: await out.embedFont(StandardFonts.TimesRomanItalic),
      boldItalic: await out.embedFont(StandardFonts.TimesRomanBoldItalic),
    },
    Courier: {
      regular: await out.embedFont(StandardFonts.Courier),
      bold: await out.embedFont(StandardFonts.CourierBold),
      italic: await out.embedFont(StandardFonts.CourierOblique),
      boldItalic: await out.embedFont(StandardFonts.CourierBoldOblique),
    },
  } as const;

  // Lazily load each unique source PDF and copy pages from it in order.
  const sourceDocs = new Map<string, any>();
  async function getSource(id: string) {
    if (sourceDocs.has(id)) return sourceDocs.get(id);
    const bytes = doc.sources[id] ?? doc.fileBytes;
    const d = await PDFDocument.load(bytes);
    sourceDocs.set(id, d);
    return d;
  }

  for (const meta of doc.pages) {
    if (meta.sourceId === "blank") {
      out.addPage([meta.width, meta.height]);
      const p = out.getPage(out.getPageCount() - 1);
      p.setRotation(degrees(meta.rotation % 360));
      continue;
    }
    const src = await getSource(meta.sourceId);
    const [copied] = await out.copyPages(src, [meta.originalIndex]);
    const baseRot = copied.getRotation().angle;
    copied.setRotation(degrees((baseRot + meta.rotation) % 360));
    out.addPage(copied);
  }

  // Embed annotations on each page.
  const imageCache = new Map<string, any>();
  async function embedImage(dataUrl: string) {
    if (imageCache.has(dataUrl)) return imageCache.get(dataUrl);
    const isPng = dataUrl.startsWith("data:image/png");
    const bytes = Uint8Array.from(atob(dataUrl.split(",")[1]), (c) => c.charCodeAt(0));
    const img = isPng ? await out.embedPng(bytes) : await out.embedJpg(bytes);
    imageCache.set(dataUrl, img);
    return img;
  }

  for (let pageIdx = 0; pageIdx < doc.pages.length; pageIdx++) {
    const page = out.getPage(pageIdx);
    const { width: pw, height: ph } = page.getSize();
    const annots = doc.annotations.filter((a) => a.pageIndex === pageIdx);
    for (const a of annots) {
      await drawAnnotation(a, page, pw, ph, {
        fontMap,
        embedImage,
      });
    }
  }

  return await out.save();
}

async function drawAnnotation(
  a: Annotation,
  page: any,
  pw: number,
  ph: number,
  fonts: any,
) {
  const x = a.x * pw;
  // pdf-lib origin is bottom-left; our normalized y is top-left
  const yTop = a.y * ph;
  const w = a.w * pw;
  const h = a.h * ph;
  const yBottom = ph - yTop - h;
  const opacity = a.opacity ?? 1;

  if (a.type === "highlight") {
    const c = hexToRgb(a.color || "#fde047");
    page.drawRectangle({
      x,
      y: yBottom,
      width: w,
      height: h,
      color: rgb(c.r, c.g, c.b),
      opacity: opacity * 0.4,
    });
    return;
  }
  if (a.type === "rect") {
    const c = hexToRgb(a.color || "#3b82f6");
    page.drawRectangle({
      x,
      y: yBottom,
      width: w,
      height: h,
      borderColor: rgb(c.r, c.g, c.b),
      borderWidth: a.strokeWidth,
      opacity,
    });
    return;
  }
  if (a.type === "ellipse") {
    const c = hexToRgb(a.color || "#3b82f6");
    page.drawEllipse({
      x: x + w / 2,
      y: yBottom + h / 2,
      xScale: w / 2,
      yScale: h / 2,
      borderColor: rgb(c.r, c.g, c.b),
      borderWidth: a.strokeWidth,
      opacity,
    });
    return;
  }
  if (a.type === "draw") {
    const c = hexToRgb(a.color || "#111827");
    const pts = a.points;
    for (let i = 1; i < pts.length; i++) {
      const p1 = pts[i - 1];
      const p2 = pts[i];
      page.drawLine({
        start: { x: x + p1.x * w, y: ph - (yTop + p1.y * h) },
        end: { x: x + p2.x * w, y: ph - (yTop + p2.y * h) },
        thickness: a.strokeWidth,
        color: rgb(c.r, c.g, c.b),
        opacity,
      });
    }
    return;
  }
  if (a.type === "text") {
    const c = hexToRgb(a.color || "#111827");
    const family = (a.fontFamily as keyof typeof fonts.fontMap) in fonts.fontMap
      ? (a.fontFamily as keyof typeof fonts.fontMap)
      : "Helvetica";
    const variant =
      a.bold && a.italic ? "boldItalic" : a.bold ? "bold" : a.italic ? "italic" : "regular";
    const font = fonts.fontMap[family][variant];
    const align = a.align || "left";
    const lineHeight = a.fontSize * 1.25;
    // Word-wrap each input line to box width
    const wrapped: string[] = [];
    for (const raw of a.text.split("\n")) {
      if (!raw) {
        wrapped.push("");
        continue;
      }
      const words = raw.split(/(\s+)/); // keep spaces
      let line = "";
      for (const tok of words) {
        const test = line + tok;
        if (font.widthOfTextAtSize(test, a.fontSize) > w && line.trim()) {
          wrapped.push(line.replace(/\s+$/, ""));
          line = tok.replace(/^\s+/, "");
        } else {
          line = test;
        }
      }
      wrapped.push(line);
    }
    wrapped.forEach((line, i) => {
      const lineW = font.widthOfTextAtSize(line, a.fontSize);
      let lx = x;
      if (align === "center") lx = x + (w - lineW) / 2;
      else if (align === "right") lx = x + (w - lineW);
      page.drawText(line, {
        x: lx,
        y: ph - yTop - a.fontSize - i * lineHeight,
        size: a.fontSize,
        font,
        color: rgb(c.r, c.g, c.b),
        opacity,
      });
    });
    return;
  }
  if (a.type === "image" || a.type === "signature") {
    const img = await fonts.embedImage(a.dataUrl);
    page.drawImage(img, { x, y: yBottom, width: w, height: h, opacity });
    return;
  }
  if (a.type === "note") {
    const c = hexToRgb(a.color || "#facc15");
    // Marker square
    page.drawRectangle({
      x,
      y: yBottom,
      width: w,
      height: h,
      color: rgb(c.r, c.g, c.b),
      borderColor: rgb(0.4, 0.3, 0),
      borderWidth: 0.5,
      opacity,
    });
    // Body label (truncated, beneath the marker)
    if (a.body && a.body.trim()) {
      const font = fonts.fontMap.Helvetica.regular;
      const size = 8;
      const maxW = Math.min(pw - x - 4, 180);
      const words = a.body.replace(/\s+/g, " ").trim().split(" ");
      const lines: string[] = [];
      let line = "";
      for (const wd of words) {
        const t = line ? line + " " + wd : wd;
        if (font.widthOfTextAtSize(t, size) > maxW && line) {
          lines.push(line);
          line = wd;
        } else {
          line = t;
        }
        if (lines.length >= 4) break;
      }
      if (line && lines.length < 5) lines.push(line);
      lines.forEach((l, i) => {
        page.drawText(l, {
          x: x + w + 3,
          y: yBottom + h - size - i * (size + 1),
          size,
          font,
          color: rgb(0.1, 0.1, 0.1),
          opacity,
        });
      });
    }
    return;
  }
}

export function downloadBytes(bytes: Uint8Array, fileName: string) {
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function mergePdfs(files: File[]): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  for (const f of files) {
    const src = await PDFDocument.load(await f.arrayBuffer());
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
  }
  return out.save();
}