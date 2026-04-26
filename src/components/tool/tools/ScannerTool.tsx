import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Camera, Image as ImageIcon, Trash2, Wand2, RotateCw, ChevronUp, ChevronDown, Loader2 } from "lucide-react";
import { ResultBar } from "../ResultBar";
import { downloadBlob, imagesToPdf } from "@/lib/pdf-engine";
import {
  loadToCanvas, detectDocumentQuad, defaultQuad, warpToRect, applyFilter,
  canvasToFile, orderCorners, type Filter, type Point, type Quad,
} from "@/lib/scanner-engine";

type Page = {
  id: string;
  raw: HTMLCanvasElement;     // downscaled source
  quad: Quad;                 // editable corners
  filter: Filter;
  rotation: 0 | 90 | 180 | 270;
  preview: string;            // dataURL of processed result
};

const FILTERS: { id: Filter; label: string }[] = [
  { id: "magic", label: "Auto" },
  { id: "original", label: "Color" },
  { id: "grayscale", label: "Grayscale" },
  { id: "blackwhite", label: "B&W" },
];

export default function ScannerTool() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [pages, setPages] = useState<Page[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  useEffect(() => () => { stream?.getTracks().forEach((t) => t.stop()); }, [stream]);

  const startCam = async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 } } });
      setStream(s);
      if (videoRef.current) { videoRef.current.srcObject = s; videoRef.current.play(); }
    } catch (e) { console.error(e); toast.error("Camera unavailable. Use upload instead."); }
  };

  const buildPage = async (src: File | Blob | string, name: string): Promise<Page> => {
    const raw = await loadToCanvas(src, 1600);
    const quad = detectDocumentQuad(raw) ?? defaultQuad(raw);
    const id = crypto.randomUUID();
    const page: Page = { id, raw, quad, filter: "magic", rotation: 0, preview: "" };
    page.preview = await renderPreview(page);
    return page;
  };

  const snap = async () => {
    const v = videoRef.current; if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    setWorking(true);
    try {
      const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.92));
      const p = await buildPage(blob, `scan-${pages.length + 1}.jpg`);
      setPages((arr) => [...arr, p]);
      setActive(p.id);
    } finally { setWorking(false); }
  };

  const upload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []);
    e.target.value = "";
    if (!list.length) return;
    setWorking(true);
    try {
      const built: Page[] = [];
      for (const f of list) built.push(await buildPage(f, f.name));
      setPages((arr) => [...arr, ...built]);
      setActive(built[built.length - 1].id);
    } catch (err) { console.error(err); toast.error("Could not load image."); }
    finally { setWorking(false); }
  };

  const renderPreview = async (page: Page): Promise<string> => {
    let out = warpToRect(page.raw, page.quad);
    out = applyFilter(out, page.filter);
    if (page.rotation) out = rotateCanvas(out, page.rotation);
    return out.toDataURL("image/jpeg", 0.85);
  };

  const updatePage = async (id: string, patch: Partial<Page>) => {
    const idx = pages.findIndex((p) => p.id === id); if (idx < 0) return;
    const next = { ...pages[idx], ...patch } as Page;
    next.preview = await renderPreview(next);
    setPages((arr) => { const a = arr.slice(); a[idx] = next; return a; });
  };

  const removePage = (id: string) => {
    setPages((arr) => arr.filter((p) => p.id !== id));
    if (active === id) setActive(null);
  };

  const move = (id: string, dir: -1 | 1) => {
    setPages((arr) => {
      const i = arr.findIndex((p) => p.id === id); if (i < 0) return arr;
      const j = i + dir; if (j < 0 || j >= arr.length) return arr;
      const next = arr.slice(); [next[i], next[j]] = [next[j], next[i]]; return next;
    });
  };

  const run = async () => {
    if (!pages.length) return;
    setLoading(true);
    try {
      const files: File[] = [];
      for (let i = 0; i < pages.length; i++) {
        let c = warpToRect(pages[i].raw, pages[i].quad);
        c = applyFilter(c, pages[i].filter);
        if (pages[i].rotation) c = rotateCanvas(c, pages[i].rotation);
        files.push(await canvasToFile(c, `scan-${i + 1}.jpg`));
      }
      const out = await imagesToPdf(files, { pageSize: "a4", margin: 24 });
      setResult({ name: `scan-${Date.now()}.pdf`, bytes: out });
      toast.success(`PDF created from ${pages.length} page${pages.length>1?"s":""}!`);
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  const activePage = useMemo(() => pages.find((p) => p.id === active) ?? null, [pages, active]);

  return (
    <div>
      <div className="grid gap-6 p-6 lg:grid-cols-[1fr_320px]">
        <div>
          {activePage ? (
            <CornerEditor page={activePage} onChange={(quad) => updatePage(activePage.id, { quad })} />
          ) : (
            <div className="aspect-[4/3] overflow-hidden rounded-2xl border border-border bg-black">
              {stream ? (
                <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
              ) : (
                <button onClick={startCam} className="grid h-full w-full place-items-center text-white">
                  <div className="text-center">
                    <Camera className="mx-auto h-10 w-10" />
                    <div className="mt-3 font-display font-semibold">Start camera</div>
                    <div className="mt-1 text-xs text-white/60">Or upload images on the right</div>
                  </div>
                </button>
              )}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {stream && !activePage && (
              <button onClick={snap} disabled={working}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-glow disabled:opacity-60">
                {working ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />} Capture page
              </button>
            )}
            {activePage && (
              <>
                <div className="flex gap-1 rounded-lg bg-surface p-1">
                  {FILTERS.map((f) => (
                    <button key={f.id} onClick={() => updatePage(activePage.id, { filter: f.id })}
                      className={`rounded-md px-3 py-1 text-xs font-medium ${activePage.filter === f.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                      {f.label}
                    </button>
                  ))}
                </div>
                <button onClick={() => updatePage(activePage.id, { rotation: ((activePage.rotation + 90) % 360) as 0|90|180|270 })}
                  className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-1.5 text-xs hover:bg-accent">
                  <RotateCw className="h-3.5 w-3.5" /> Rotate
                </button>
                <button onClick={() => updatePage(activePage.id, { quad: defaultQuad(activePage.raw) })}
                  className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-1.5 text-xs hover:bg-accent">
                  Reset corners
                </button>
                <button onClick={async () => {
                  const q = detectDocumentQuad(activePage.raw); if (q) updatePage(activePage.id, { quad: q });
                  else toast.message("No document edges found");
                }} className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-1.5 text-xs hover:bg-accent">
                  <Wand2 className="h-3.5 w-3.5" /> Auto-detect
                </button>
                <button onClick={() => setActive(null)}
                  className="ml-auto rounded-md border border-border px-3 py-1.5 text-xs hover:bg-accent">Done editing</button>
              </>
            )}
          </div>
        </div>

        <div className="space-y-3">
          <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-canvas/40 px-3 py-3 text-sm hover:border-primary/40">
            <ImageIcon className="h-4 w-4" /> Upload images
            <input type="file" accept="image/*" multiple className="hidden" onChange={upload} />
          </label>

          <div className="space-y-2 max-h-[28rem] overflow-auto scrollbar-thin pr-1">
            {pages.map((p, i) => (
              <div key={p.id}
                className={`flex items-center gap-2 rounded-lg border p-2 transition ${active === p.id ? "border-primary bg-primary/5" : "border-border bg-surface"}`}>
                <button onClick={() => setActive(p.id)} className="flex flex-1 items-center gap-2 text-left">
                  <img src={p.preview} alt="" className="h-14 w-12 rounded object-cover bg-white" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium">Page {i + 1}</div>
                    <div className="truncate text-[10px] text-muted-foreground capitalize">{p.filter}{p.rotation ? ` · ${p.rotation}°` : ""}</div>
                  </div>
                </button>
                <div className="flex flex-col">
                  <button onClick={() => move(p.id, -1)} className="grid h-5 w-5 place-items-center rounded text-muted-foreground hover:bg-accent"><ChevronUp className="h-3 w-3" /></button>
                  <button onClick={() => move(p.id, 1)} className="grid h-5 w-5 place-items-center rounded text-muted-foreground hover:bg-accent"><ChevronDown className="h-3 w-3" /></button>
                </div>
                <button onClick={() => removePage(p.id)} className="grid h-7 w-7 place-items-center rounded text-muted-foreground hover:bg-accent hover:text-destructive">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {!pages.length && <p className="text-xs text-muted-foreground">No pages yet. Capture or upload to start.</p>}
          </div>
        </div>
      </div>
      <ResultBar
        loading={loading} resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run} primaryLabel="Build PDF"
        disabled={!pages.length}
        onReset={() => { setPages([]); setActive(null); setResult(null); }}
      />
    </div>
  );
}

function rotateCanvas(src: HTMLCanvasElement, deg: number): HTMLCanvasElement {
  const out = document.createElement("canvas");
  const swap = deg % 180 !== 0;
  out.width = swap ? src.height : src.width;
  out.height = swap ? src.width : src.height;
  const ctx = out.getContext("2d")!;
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((deg * Math.PI) / 180);
  ctx.drawImage(src, -src.width / 2, -src.height / 2);
  return out;
}

function CornerEditor({ page, onChange }: { page: Page; onChange: (q: Quad) => void }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  // display the raw image; corners are in raw-canvas coords
  const url = useMemo(() => page.raw.toDataURL("image/jpeg", 0.8), [page.raw]);

  const onDown = (i: number) => (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setDragIdx(i);
  };
  const onMove = (e: React.PointerEvent) => {
    if (dragIdx === null || !wrapRef.current) return;
    const r = wrapRef.current.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * page.raw.width;
    const y = ((e.clientY - r.top) / r.height) * page.raw.height;
    const next = page.quad.slice() as Quad;
    next[dragIdx] = {
      x: Math.max(0, Math.min(page.raw.width, x)),
      y: Math.max(0, Math.min(page.raw.height, y)),
    };
    onChange(next);
  };
  const onUp = () => setDragIdx(null);

  const labels = ["TL", "TR", "BR", "BL"];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div ref={wrapRef} className="relative overflow-hidden rounded-2xl border border-border bg-black/80"
        onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <img src={url} alt="" className="block w-full select-none" draggable={false} />
        <svg viewBox={`0 0 ${page.raw.width} ${page.raw.height}`} preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full">
          <polygon points={page.quad.map((p) => `${p.x},${p.y}`).join(" ")}
            fill="hsl(var(--primary) / 0.15)" stroke="hsl(var(--primary))" strokeWidth={4} />
        </svg>
        {page.quad.map((p, i) => (
          <button key={i} onPointerDown={onDown(i)} title={labels[i]}
            className="absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-primary shadow-lg ring-2 ring-primary/50 cursor-grab active:cursor-grabbing touch-none"
            style={{ left: `${(p.x / page.raw.width) * 100}%`, top: `${(p.y / page.raw.height) * 100}%` }}
          />
        ))}
      </div>
      <div>
        <div className="text-xs font-medium text-muted-foreground mb-2">Live preview</div>
        <div className="overflow-hidden rounded-2xl border border-border bg-white pdf-page-shadow">
          <img src={page.preview} alt="" className="block w-full" />
        </div>
      </div>
    </div>
  );
}