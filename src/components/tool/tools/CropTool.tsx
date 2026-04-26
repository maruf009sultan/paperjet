import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Copy, Maximize2, Minimize2 } from "lucide-react";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { cropPdfPerPage, downloadBlob, loadPdfJs, readBytes, renderPageToCanvas } from "@/lib/pdf-engine";

type Rect = { x: number; y: number; w: number; h: number };

const PRESETS: { id: string; label: string; rect: Rect }[] = [
  { id: "full", label: "No crop", rect: { x: 0, y: 0, w: 1, h: 1 } },
  { id: "narrow", label: "Trim margin", rect: { x: 0.05, y: 0.05, w: 0.9, h: 0.9 } },
  { id: "wide", label: "Heavy trim", rect: { x: 0.1, y: 0.1, w: 0.8, h: 0.8 } },
  { id: "top", label: "Top half", rect: { x: 0, y: 0, w: 1, h: 0.5 } },
  { id: "bottom", label: "Bottom half", rect: { x: 0, y: 0.5, w: 1, h: 0.5 } },
];

export default function CropTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [thumbs, setThumbs] = useState<{ url: string }[]>([]);
  const [active, setActive] = useState(0);
  const [perPage, setPerPage] = useState(false);
  const [rects, setRects] = useState<Record<number, Rect>>({});
  const [globalRect, setGlobalRect] = useState<Rect>({ x: 0.05, y: 0.05, w: 0.9, h: 0.9 });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ mode: "draw" | "move" | "resize"; corner?: string; startX: number; startY: number; orig: Rect } | null>(null);

  useEffect(() => {
    if (!file) return;
    (async () => {
      const b = await readBytes(file); setBytes(b);
      const pdf = await loadPdfJs(b);
      const out: { url: string }[] = [];
      for (let i = 1; i <= Math.min(pdf.numPages, 50); i++) {
        const c = await renderPageToCanvas(pdf, i, 1);
        out.push({ url: c.toDataURL("image/jpeg", 0.85) });
      }
      setThumbs(out); setActive(0);
    })();
  }, [file]);

  const currentRect = useMemo<Rect>(
    () => (perPage ? rects[active] ?? globalRect : globalRect),
    [perPage, rects, active, globalRect]
  );

  const setCurrentRect = (r: Rect) => {
    if (perPage) setRects((m) => ({ ...m, [active]: r }));
    else setGlobalRect(r);
  };

  const onPointerDown = (e: React.PointerEvent, mode: "draw" | "move" | "resize", corner?: string) => {
    if (!wrapRef.current) return;
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const r = wrapRef.current.getBoundingClientRect();
    const startX = (e.clientX - r.left) / r.width;
    const startY = (e.clientY - r.top) / r.height;
    dragRef.current = { mode, corner, startX, startY, orig: currentRect };
    if (mode === "draw") setCurrentRect({ x: startX, y: startY, w: 0, h: 0 });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current; if (!d || !wrapRef.current) return;
    const r = wrapRef.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    const dx = x - d.startX; const dy = y - d.startY;
    let next: Rect = { ...d.orig };
    if (d.mode === "draw") {
      next = {
        x: Math.max(0, Math.min(d.startX, x)),
        y: Math.max(0, Math.min(d.startY, y)),
        w: Math.min(1 - Math.min(d.startX, x), Math.abs(dx)),
        h: Math.min(1 - Math.min(d.startY, y), Math.abs(dy)),
      };
    } else if (d.mode === "move") {
      next.x = clamp(d.orig.x + dx, 0, 1 - d.orig.w);
      next.y = clamp(d.orig.y + dy, 0, 1 - d.orig.h);
    } else if (d.mode === "resize") {
      const c = d.corner!;
      let { x: rx, y: ry, w: rw, h: rh } = d.orig;
      if (c.includes("e")) rw = clamp(d.orig.w + dx, 0.02, 1 - d.orig.x);
      if (c.includes("s")) rh = clamp(d.orig.h + dy, 0.02, 1 - d.orig.y);
      if (c.includes("w")) { const nx = clamp(d.orig.x + dx, 0, d.orig.x + d.orig.w - 0.02); rw = d.orig.x + d.orig.w - nx; rx = nx; }
      if (c.includes("n")) { const ny = clamp(d.orig.y + dy, 0, d.orig.y + d.orig.h - 0.02); rh = d.orig.y + d.orig.h - ny; ry = ny; }
      next = { x: rx, y: ry, w: rw, h: rh };
    }
    setCurrentRect(next);
  };

  const onPointerUp = () => { dragRef.current = null; };

  const applyToAll = () => {
    const r = currentRect;
    setGlobalRect(r);
    if (perPage) {
      const m: Record<number, Rect> = {};
      thumbs.forEach((_, i) => (m[i] = r));
      setRects(m);
    }
    toast.success("Applied to all pages");
  };

  const reset = () => setCurrentRect({ x: 0, y: 0, w: 1, h: 1 });

  const run = async () => {
    if (!bytes) return;
    setLoading(true);
    try {
      const map: Record<number, Rect> = {};
      if (perPage) for (const k of Object.keys(rects)) map[Number(k) + 1] = rects[Number(k)];
      const out = await cropPdfPerPage(bytes, map, perPage ? globalRect : globalRect);
      setResult({ name: (file?.name.replace(/\.pdf$/i, "") || "doc") + "-cropped.pdf", bytes: out });
      toast.success("Cropped!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      {!file && <Dropzone accept="application/pdf,.pdf" onFiles={(f) => setFile(f[0])} />}
      {file && thumbs.length > 0 && (
        <div className="grid gap-6 p-6 lg:grid-cols-[260px_1fr]">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Pages</span>
              <button onClick={() => setPerPage(!perPage)}
                className={`rounded-md px-2 py-1 text-[10px] font-semibold uppercase ${perPage ? "bg-primary text-primary-foreground" : "bg-surface text-muted-foreground"}`}>
                {perPage ? "Per-page" : "Same crop"}
              </button>
            </div>
            <div className="grid max-h-[28rem] grid-cols-2 gap-2 overflow-auto pr-1 scrollbar-thin">
              {thumbs.map((p, i) => {
                const r = perPage ? rects[i] ?? globalRect : globalRect;
                return (
                  <button key={i} onClick={() => setActive(i)}
                    className={`relative overflow-hidden rounded-lg border-2 transition ${active === i ? "border-primary" : "border-border hover:border-muted-foreground"}`}>
                    <img src={p.url} alt="" className="block w-full" />
                    <div className="absolute border border-primary bg-primary/20"
                      style={{ left: `${r.x*100}%`, top: `${r.y*100}%`, width: `${r.w*100}%`, height: `${r.h*100}%` }} />
                    <span className="absolute bottom-0.5 right-1 rounded bg-background/80 px-1 text-[9px] font-bold">{i + 1}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              {PRESETS.map((p) => (
                <button key={p.id} onClick={() => setCurrentRect(p.rect)}
                  className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium hover:bg-accent">
                  {p.label}
                </button>
              ))}
              <div className="ml-auto flex items-center gap-2">
                <button onClick={reset} className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs hover:bg-accent">
                  <Maximize2 className="h-3 w-3" /> Reset
                </button>
                <button onClick={applyToAll} className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs hover:bg-accent">
                  <Copy className="h-3 w-3" /> Apply to all
                </button>
              </div>
            </div>

            <div className="text-xs text-muted-foreground mb-2">
              Page {active + 1} · Drag inside box to move, edges to resize, or drag on empty area to draw new.
            </div>

            <div ref={wrapRef}
              onPointerDown={(e) => onPointerDown(e, "draw")}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              className="relative mx-auto max-w-2xl select-none overflow-hidden rounded-xl border border-border bg-white pdf-page-shadow touch-none">
              <img src={thumbs[active].url} alt="" className="block w-full" draggable={false} />
              <div className="pointer-events-none absolute inset-0 bg-black/40" style={{
                clipPath: `polygon(0 0, 100% 0, 100% 100%, 0 100%, 0 ${currentRect.y*100}%, ${currentRect.x*100}% ${currentRect.y*100}%, ${currentRect.x*100}% ${(currentRect.y+currentRect.h)*100}%, ${(currentRect.x+currentRect.w)*100}% ${(currentRect.y+currentRect.h)*100}%, ${(currentRect.x+currentRect.w)*100}% ${currentRect.y*100}%, 0 ${currentRect.y*100}%)`
              }} />
              <div
                className="absolute border-2 border-primary cursor-move"
                onPointerDown={(e) => onPointerDown(e, "move")}
                style={{ left: `${currentRect.x*100}%`, top: `${currentRect.y*100}%`, width: `${currentRect.w*100}%`, height: `${currentRect.h*100}%` }}
              >
                {(["nw","n","ne","e","se","s","sw","w"] as const).map((c) => (
                  <Handle key={c} corner={c} onDown={(e) => onPointerDown(e, "resize", c)} />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      <ResultBar
        loading={loading} resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run} primaryLabel="Crop PDF" disabled={!file}
        onReset={() => { setFile(null); setBytes(null); setThumbs([]); setRects({}); setResult(null); }}
      />
    </div>
  );
}

function clamp(v: number, lo: number, hi: number) { return Math.max(lo, Math.min(hi, v)); }

function Handle({ corner, onDown }: { corner: string; onDown: (e: React.PointerEvent) => void }) {
  const pos: Record<string, React.CSSProperties> = {
    nw: { left: -6, top: -6, cursor: "nwse-resize" },
    n:  { left: "50%", top: -6, transform: "translateX(-50%)", cursor: "ns-resize" },
    ne: { right: -6, top: -6, cursor: "nesw-resize" },
    e:  { right: -6, top: "50%", transform: "translateY(-50%)", cursor: "ew-resize" },
    se: { right: -6, bottom: -6, cursor: "nwse-resize" },
    s:  { left: "50%", bottom: -6, transform: "translateX(-50%)", cursor: "ns-resize" },
    sw: { left: -6, bottom: -6, cursor: "nesw-resize" },
    w:  { left: -6, top: "50%", transform: "translateY(-50%)", cursor: "ew-resize" },
  };
  return (
    <div onPointerDown={onDown}
      className="absolute h-3 w-3 rounded-sm border border-white bg-primary shadow ring-1 ring-primary/40 touch-none"
      style={pos[corner]} />
  );
}
