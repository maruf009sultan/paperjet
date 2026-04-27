import { useEffect, useRef, useState } from "react";
import { pdfjsLib } from "@/lib/pdf-worker";
import { useEditor } from "@/lib/editor-store";
import { AnnotationLayer } from "./AnnotationLayer";
import type { PageMeta } from "@/lib/types";

const pdfCache = new WeakMap<Uint8Array, Promise<any>>();

export function getPdf(bytes: Uint8Array) {
  let p = pdfCache.get(bytes);
  if (!p) {
    p = pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
    pdfCache.set(bytes, p);
  }
  return p;
}

interface Props {
  meta: PageMeta;
  pageIndex: number;
  containerWidth: number;
}

export function PdfPage({ meta, pageIndex, containerWidth }: Props) {
  const { doc, zoom } = useEditor();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [renderedSize, setRenderedSize] = useState({ w: 0, h: 0 });

  // base scale fits container width with comfortable margin
  const baseScale = Math.min(1.5, (containerWidth - 64) / meta.width);
  const scale = baseScale * zoom;
  const rot = meta.rotation;
  const swap = rot === 90 || rot === 270;
  const renderW = (swap ? meta.height : meta.width) * scale;
  const renderH = (swap ? meta.width : meta.height) * scale;

  useEffect(() => {
    let cancelled = false;
    if (!doc) return;
    (async () => {
      if (meta.sourceId === "blank") {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        const w = renderW * dpr;
        const h = renderH * dpr;
        canvas.width = w;
        canvas.height = h;
        canvas.style.width = `${renderW}px`;
        canvas.style.height = `${renderH}px`;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
        }
        if (!cancelled) setRenderedSize({ w: renderW, h: renderH });
        return;
      }
      const bytes = doc.sources[meta.sourceId] ?? doc.fileBytes;
      const pdf = await getPdf(bytes);
      const page = await pdf.getPage(meta.originalIndex + 1);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: scale * dpr, rotation: rot });
      const canvas = canvasRef.current;
      if (!canvas || cancelled) return;
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      canvas.style.width = `${viewport.width / dpr}px`;
      canvas.style.height = `${viewport.height / dpr}px`;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const task = page.render({ canvasContext: ctx, viewport, canvas });
      try {
        await task.promise;
        if (!cancelled) setRenderedSize({ w: viewport.width / dpr, h: viewport.height / dpr });
      } catch {
        // ignore render cancellations
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [doc, meta.sourceId, meta.originalIndex, scale, rot, renderW, renderH]);

  return (
    <div
      data-page-index={pageIndex}
      className="relative mx-auto bg-white pdf-page-shadow rounded-md overflow-hidden"
      style={{ width: renderW || 1, height: renderH || 1 }}
    >
      <canvas ref={canvasRef} className="block" />
      {renderedSize.w > 0 && (
        <AnnotationLayer
          pageIndex={pageIndex}
          width={renderedSize.w}
          height={renderedSize.h}
        />
      )}
    </div>
  );
}