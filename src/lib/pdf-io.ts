import {
  PDFDocument,
  StandardFonts,
  degrees,
  rgb,
  PageSizes,
  PDFName,
  PDFArray,
} from "pdf-lib";
import { pdfjsLib } from "./pdf-worker";
import type { PdfDoc, Annotation } from "./types";
import { uid } from "./editor-store";
import { todayStr } from "./stamps";

/** Replace {{page}}, {{pages}}, {{date}}, {{filename}} tokens in user text. */
function substituteVariables(
  text: string,
  ctx: { pageIndex: number; pageCount: number; fileName: string },
) {
  return text
    .replace(/\{\{\s*page\s*\}\}/gi, String(ctx.pageIndex + 1))
    .replace(/\{\{\s*pages?\s*total\s*\}\}/gi, String(ctx.pageCount))
    .replace(/\{\{\s*pages\s*\}\}/gi, String(ctx.pageCount))
    .replace(/\{\{\s*date\s*\}\}/gi, todayStr())
    .replace(/\{\{\s*filename\s*\}\}/gi, ctx.fileName.replace(/\.pdf$/i, ""));
}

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
        pageIndex: pageIdx,
        pageCount: doc.pages.length,
        fileName: doc.fileName,
      });
    }
    // Attach interactive link annotations to the page's /Annots array
    const linkAnns = annots.filter((a) => a.type === "link") as Extract<Annotation, { type: "link" }>[];
    if (linkAnns.length) {
      const ctx = page.doc.context;
      const existing =
        (page.node.lookup(PDFName.of("Annots"), PDFArray) as PDFArray | undefined) ??
        ctx.obj([]);
      for (const a of linkAnns) {
        const x = a.x * pw;
        const yTop = a.y * ph;
        const w = a.w * pw;
        const h = a.h * ph;
        const yBottom = ph - yTop - h;
        const linkDict = ctx.obj({
          Type: "Annot",
          Subtype: "Link",
          Rect: [x, yBottom, x + w, yBottom + h],
          Border: [0, 0, 0],
          A: { Type: "Action", S: "URI", URI: a.url },
        });
        existing.push(ctx.register(linkDict));
      }
      page.node.set(PDFName.of("Annots"), existing);
    }

    // Interactive AcroForm fields
    const form = out.getForm();
    const usedNames = new Set<string>();
    for (const a of annots) {
      if (a.type === "form-text") {
        let name = a.name?.trim() || `field_${a.id}`;
        let i = 2;
        while (usedNames.has(name) || form.getFields().some((f) => f.getName() === name)) {
          name = `${a.name || "field"}_${i++}`;
        }
        usedNames.add(name);
        const tf = form.createTextField(name);
        if (a.defaultValue) tf.setText(a.defaultValue);
        if (a.multiline) tf.enableMultiline();
        if (a.required) tf.enableRequired();
        tf.setFontSize(a.fontSize || 12);
        const x = a.x * pw;
        const w = a.w * pw;
        const h = a.h * ph;
        const yBottom = ph - a.y * ph - h;
        tf.addToPage(page, {
          x,
          y: yBottom,
          width: w,
          height: h,
          borderColor: rgb(...rgbTuple(a.color || "#3b82f6")),
          borderWidth: 0.75,
        });
      } else if (a.type === "form-check") {
        let name = a.name?.trim() || `check_${a.id}`;
        let i = 2;
        while (usedNames.has(name) || form.getFields().some((f) => f.getName() === name)) {
          name = `${a.name || "check"}_${i++}`;
        }
        usedNames.add(name);
        const cb = form.createCheckBox(name);
        const x = a.x * pw;
        const w = a.w * pw;
        const h = a.h * ph;
        const yBottom = ph - a.y * ph - h;
        cb.addToPage(page, {
          x,
          y: yBottom,
          width: w,
          height: h,
          borderColor: rgb(...rgbTuple(a.color || "#111827")),
          borderWidth: 0.75,
        });
        if (a.checked) cb.check();
      }
    }
  }

  return await out.save();
}

function rgbTuple(hex: string): [number, number, number] {
  const c = hexToRgb(hex);
  return [c.r, c.g, c.b];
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
  if (a.type === "redact") {
    page.drawRectangle({
      x,
      y: yBottom,
      width: w,
      height: h,
      color: rgb(0, 0, 0),
      opacity: 1,
    });
    if (a.label && a.label.trim()) {
      const font = fonts.fontMap.Helvetica.bold;
      const size = Math.max(6, Math.min(h * 0.6, 14));
      const lw = font.widthOfTextAtSize(a.label, size);
      page.drawText(a.label, {
        x: x + (w - lw) / 2,
        y: yBottom + (h - size) / 2 + 1,
        size,
        font,
        color: rgb(1, 1, 1),
      });
    }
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
  if (a.type === "line") {
    const c = hexToRgb(a.color || "#111827");
    // Map normalized box → pdf coords. dir 1 → top-left to bottom-right, -1 → top-right to bottom-left.
    const sx = a.dir === 1 ? x : x + w;
    const sy = ph - yTop; // top
    const ex = a.dir === 1 ? x + w : x;
    const ey = ph - yTop - h; // bottom
    page.drawLine({
      start: { x: sx, y: sy },
      end: { x: ex, y: ey },
      thickness: a.strokeWidth,
      color: rgb(c.r, c.g, c.b),
      opacity,
    });
    if (a.arrow) {
      // Simple arrowhead at the end point
      const dx = ex - sx;
      const dy = ey - sy;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const head = Math.max(6, a.strokeWidth * 3);
      const left = { x: ex - ux * head - uy * head * 0.5, y: ey - uy * head + ux * head * 0.5 };
      const right = { x: ex - ux * head + uy * head * 0.5, y: ey - uy * head - ux * head * 0.5 };
      page.drawLine({ start: { x: ex, y: ey }, end: left, thickness: a.strokeWidth, color: rgb(c.r, c.g, c.b), opacity });
      page.drawLine({ start: { x: ex, y: ey }, end: right, thickness: a.strokeWidth, color: rgb(c.r, c.g, c.b), opacity });
    }
    return;
  }
  if (a.type === "link") {
    // Visible underline so the link region is discoverable on print; the
    // interactive /Link annotation is attached separately in exportPdf.
    const c = hexToRgb(a.color || "#3b82f6");
    page.drawLine({
      start: { x, y: yBottom },
      end: { x: x + w, y: yBottom },
      thickness: 0.75,
      color: rgb(c.r, c.g, c.b),
      opacity: opacity * 0.6,
    });
    return;
  }
  if (a.type === "form-text" || a.type === "form-check") {
    // Rendered as interactive AcroForm widgets in exportPdf; nothing to draw here.
    return;
  }
  if (a.type === "measure") {
    const c = hexToRgb(a.color || "#0ea5e9");
    const sx = a.dir === 1 ? x : x + w;
    const sy = ph - yTop; // top
    const ex = a.dir === 1 ? x + w : x;
    const ey = ph - yTop - h; // bottom
    page.drawLine({
      start: { x: sx, y: sy },
      end: { x: ex, y: ey },
      thickness: a.strokeWidth,
      color: rgb(c.r, c.g, c.b),
      opacity,
    });
    // Perpendicular end caps
    const dx = ex - sx;
    const dy = ey - sy;
    const len = Math.hypot(dx, dy) || 1;
    const px = -dy / len;
    const py = dx / len;
    const cap = Math.max(4, a.strokeWidth * 2);
    page.drawLine({ start: { x: sx - px * cap, y: sy - py * cap }, end: { x: sx + px * cap, y: sy + py * cap }, thickness: a.strokeWidth, color: rgb(c.r, c.g, c.b), opacity });
    page.drawLine({ start: { x: ex - px * cap, y: ey - py * cap }, end: { x: ex + px * cap, y: ey + py * cap }, thickness: a.strokeWidth, color: rgb(c.r, c.g, c.b), opacity });
    // Label
    const value = len * (a.scale || 1);
    const label = `${value.toFixed(a.precision ?? 2)} ${a.unit}`;
    const font = fonts.fontMap.Helvetica.bold;
    const size = 9;
    const labelW = font.widthOfTextAtSize(label, size);
    const padX = 3;
    const padY = 2;
    const cx = (sx + ex) / 2;
    const cy = (sy + ey) / 2;
    page.drawRectangle({
      x: cx - labelW / 2 - padX,
      y: cy - size / 2 - padY,
      width: labelW + padX * 2,
      height: size + padY * 2,
      color: rgb(c.r, c.g, c.b),
      opacity,
    });
    page.drawText(label, {
      x: cx - labelW / 2,
      y: cy - size / 2 + 1,
      size,
      font,
      color: rgb(1, 1, 1),
      opacity,
    });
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
    const renderedText = substituteVariables(a.text, {
      pageIndex: fonts.pageIndex,
      pageCount: fonts.pageCount,
      fileName: fonts.fileName,
    });
    // Rotated single-line text path (used by watermarks). Rotates around box center.
    if (a.rotation) {
      const lineW = font.widthOfTextAtSize(renderedText, a.fontSize);
      const cx = x + w / 2;
      const cy = yBottom + h / 2;
      const rad = (a.rotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      // Anchor text so rotated baseline is centered on (cx, cy).
      // Local offset from center to baseline-start: (-lineW/2, -fontSize*0.35)
      const lx = -lineW / 2;
      const ly = -a.fontSize * 0.35;
      const tx = cx + lx * cos - ly * sin;
      const ty = cy + lx * sin + ly * cos;
      page.drawText(renderedText, {
        x: tx,
        y: ty,
        size: a.fontSize,
        font,
        color: rgb(c.r, c.g, c.b),
        opacity,
        rotate: degrees(a.rotation),
      });
      return;
    }
    // Word-wrap each input line to box width
    const wrapped: string[] = [];
    for (const raw of renderedText.split("\n")) {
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
  if (a.type === "stamp") {
    const c = hexToRgb(a.color || "#dc2626");
    const font = fonts.fontMap.Helvetica.bold;
    // Determine label font size that fits
    const padX = w * 0.08;
    const padY = h * 0.18;
    const maxLabelW = w - padX * 2;
    const dateLines = a.showDate && a.dateText ? 1 : 0;
    let labelSize = h * (dateLines ? 0.55 : 0.7);
    while (labelSize > 6 && font.widthOfTextAtSize(a.label, labelSize) > maxLabelW) {
      labelSize -= 1;
    }
    const dateSize = labelSize * 0.42;
    // Border (rounded corners not supported on rectangle border in pdf-lib drawRectangle? use plain rect).
    const cx = x + w / 2;
    const cy = yBottom + h / 2;
    page.drawRectangle({
      x,
      y: yBottom,
      width: w,
      height: h,
      borderColor: rgb(c.r, c.g, c.b),
      borderWidth: Math.max(1.5, h * 0.04),
      opacity,
    });
    // Center the label horizontally; compute baseline so text is vertically centered.
    const labelW = font.widthOfTextAtSize(a.label, labelSize);
    const totalH = labelSize + (dateLines ? dateSize + 2 : 0);
    const labelBaselineFromCenter = totalH / 2 - labelSize * 0.8;
    page.drawText(a.label, {
      x: cx - labelW / 2,
      y: cy + labelBaselineFromCenter,
      size: labelSize,
      font,
      color: rgb(c.r, c.g, c.b),
      opacity,
    });
    if (a.showDate && a.dateText) {
      const dW = fonts.fontMap.Helvetica.regular.widthOfTextAtSize(a.dateText, dateSize);
      page.drawText(a.dateText, {
        x: cx - dW / 2,
        y: cy - totalH / 2 + 1,
        size: dateSize,
        font: fonts.fontMap.Helvetica.regular,
        color: rgb(c.r, c.g, c.b),
        opacity,
      });
    }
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