import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Eraser, Search, Square, Trash2, ShieldAlert } from "lucide-react";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob, loadPdfJs, readBytes, redactPdf, renderPageToCanvas } from "@/lib/pdf-engine";

interface Box { x: number; y: number; w: number; h: number; }
type Mode = "draw" | "erase";

export default function RedactTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [pages, setPages] = useState<{ url: string; w: number; h: number }[]>([]);
  const [boxes, setBoxes] = useState<Record<number, Box[]>>({});
  const [active, setActive] = useState(0);
  const [mode, setMode] = useState<Mode>("draw");
  const [color, setColor] = useState("#000000");
  const [search, setSearch] = useState("");
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  useEffect(() => {
    if (!file) return;
    (async () => {
      const b = await readBytes(file); setBytes(b);
      const pdf = await loadPdfJs(b);
      const out: { url: string; w: number; h: number }[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const c = await renderPageToCanvas(pdf, i, 1.4);
        out.push({ url: c.toDataURL("image/jpeg", 0.85), w: c.width, h: c.height });
      }
      setPages(out); setActive(0);
    })();
  }, [file]);

  const totalBoxes = useMemo(() => Object.values(boxes).reduce((s, l) => s + l.length, 0), [boxes]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    const r = target.getBoundingClientRect();
    if (mode === "erase") {
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      const list = boxes[active] || [];
      const idx = list.findIndex((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h);
      if (idx >= 0) setBoxes((p) => ({ ...p, [active]: list.filter((_, i) => i !== idx) }));
      return;
    }
    const sx = (e.clientX - r.left) / r.width;
    const sy = (e.clientY - r.top) / r.height;
    let final: Box | null = null;
    const move = (ev: PointerEvent) => {
      const x2 = (ev.clientX - r.left) / r.width;
      const y2 = (ev.clientY - r.top) / r.height;
      const x = Math.max(0, Math.min(sx, x2));
      const y = Math.max(0, Math.min(sy, y2));
      const w = Math.min(1 - x, Math.abs(x2 - sx));
      const h = Math.min(1 - y, Math.abs(y2 - sy));
      final = { x, y, w, h };
      setBoxes((p) => ({ ...p, [active]: [...(p[active] || []).slice(0, -1), final!] }));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (!final || final.w < 0.005 || final.h < 0.005)
        setBoxes((p) => ({ ...p, [active]: (p[active] || []).slice(0, -1) }));
    };
    setBoxes((p) => ({ ...p, [active]: [...(p[active] || []), { x: sx, y: sy, w: 0, h: 0 }] }));
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const findAndRedact = async () => {
    if (!bytes || !search.trim()) { toast.error("Enter a phrase to find."); return; }
    setSearching(true);
    try {
      const pdf = await loadPdfJs(bytes);
      const found: Record<number, Box[]> = {};
      const needle = search.toLowerCase();
      let total = 0;
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const vp = page.getViewport({ scale: 1 });
        const tc = await page.getTextContent();
        const list: Box[] = [];
        for (const item of tc.items as any[]) {
          const str = String(item.str || "");
          if (!str || !str.toLowerCase().includes(needle)) continue;
          const tr = item.transform as number[]; if (!tr) continue;
          const fontSize = Math.hypot(tr[2], tr[3]) || Math.abs(tr[3]) || 10;
          const itemX = tr[4]; const itemY = tr[5];
          const itemW = item.width || str.length * fontSize * 0.5;
          // approximate sub-string position
          const lower = str.toLowerCase();
          let from = 0;
          while ((from = lower.indexOf(needle, from)) !== -1) {
            const charW = itemW / Math.max(1, str.length);
            const subX = itemX + from * charW;
            const subW = needle.length * charW;
            list.push({
              x: subX / vp.width,
              y: 1 - (itemY + fontSize) / vp.height,
              w: Math.min(1, subW / vp.width),
              h: Math.min(1, (fontSize * 1.2) / vp.height),
            });
            total++;
            from += needle.length;
          }
        }
        if (list.length) found[i - 1] = list;
      }
      if (!total) { toast.message(`"${search}" not found.`); return; }
      setBoxes((prev) => {
        const next = { ...prev };
        for (const k of Object.keys(found)) {
          const idx = Number(k);
          next[idx] = [...(next[idx] || []), ...found[idx]];
        }
        return next;
      });
      toast.success(`Marked ${total} match${total > 1 ? "es" : ""} across ${Object.keys(found).length} page(s)`);
    } catch (e) { console.error(e); toast.error("Search failed."); }
    finally { setSearching(false); }
  };

  const clearAll = () => setBoxes({});
  const clearPage = () => setBoxes((b) => ({ ...b, [active]: [] }));

  const run = async () => {
    if (!bytes) return;
    if (!totalBoxes) { toast.error("Draw or find content to redact first."); return; }
    setLoading(true);
    try {
      const flat = Object.entries(boxes).flatMap(([page, list]) =>
        list.map((b) => ({ page: Number(page) + 1, ...b })),
      );
      const out = await redactPdf(bytes, flat);
      setResult({ name: (file?.name.replace(/\.pdf$/i, "") || "doc") + "-redacted.pdf", bytes: out });
      toast.success(`Redacted ${flat.length} region${flat.length > 1 ? "s" : ""}!`);
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      {!file && <Dropzone accept="application/pdf,.pdf" onFiles={(f) => setFile(f[0])} />}
      {file && pages.length > 0 && (
        <div className="grid gap-6 p-6 lg:grid-cols-[220px_1fr_280px]">
          {/* Page nav */}
          <div className="space-y-2 max-h-[36rem] overflow-auto pr-1 scrollbar-thin">
            {pages.map((p, i) => (
              <button key={i} onClick={() => setActive(i)}
                className={`relative block w-full overflow-hidden rounded-lg border-2 transition ${active === i ? "border-primary" : "border-border hover:border-muted-foreground"}`}>
                <img src={p.url} alt="" className="block w-full" />
                <span className="absolute bottom-1 right-1 rounded bg-background/80 px-1 text-[9px] font-bold">{i + 1}</span>
                {boxes[i]?.length ? (
                  <span className="absolute left-1 top-1 rounded bg-destructive px-1 text-[9px] font-bold text-destructive-foreground">{boxes[i].length}</span>
                ) : null}
              </button>
            ))}
          </div>

          {/* Canvas */}
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <div className="flex gap-1 rounded-lg bg-surface p-1">
                <button onClick={() => setMode("draw")}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${mode === "draw" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>
                  <Square className="h-3 w-3" /> Draw
                </button>
                <button onClick={() => setMode("erase")}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${mode === "erase" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>
                  <Eraser className="h-3 w-3" /> Erase
                </button>
              </div>
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} title="Box color"
                className="h-7 w-9 cursor-pointer rounded border border-input bg-surface" />
              <span className="text-xs text-muted-foreground">Page {active + 1} of {pages.length} · {totalBoxes} total boxes</span>
              <div className="ml-auto flex gap-1">
                <button onClick={clearPage} className="rounded-md border border-border px-2 py-1 text-[10px] hover:bg-accent">Clear page</button>
                <button onClick={clearAll} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[10px] hover:bg-destructive/10 hover:text-destructive">
                  <Trash2 className="h-2.5 w-2.5" /> Clear all
                </button>
              </div>
            </div>

            <div onPointerDown={onPointerDown}
              className={`relative mx-auto max-w-2xl select-none overflow-hidden rounded-xl border border-border bg-white pdf-page-shadow touch-none ${mode === "draw" ? "cursor-crosshair" : "cursor-pointer"}`}>
              <img src={pages[active].url} alt="" className="block w-full" draggable={false} />
              {(boxes[active] || []).map((b, j) => (
                <div key={j} className="absolute"
                  style={{ left: `${b.x*100}%`, top: `${b.y*100}%`, width: `${b.w*100}%`, height: `${b.h*100}%`, backgroundColor: color }} />
              ))}
            </div>
          </div>

          {/* Side controls */}
          <div className="space-y-4">
            <div>
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Search className="h-3 w-3" /> Find & redact text
              </div>
              <div className="flex gap-2">
                <input value={search} onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && findAndRedact()}
                  placeholder="e.g. john@acme.com"
                  className="flex-1 rounded-lg border border-input bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none" />
                <button onClick={findAndRedact} disabled={searching || !search.trim()}
                  className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50">
                  {searching ? "..." : "Find"}
                </button>
              </div>
              <p className="mt-1.5 text-[10px] text-muted-foreground">Marks every occurrence across all pages. Combine with manual draws.</p>
            </div>

            <div className="rounded-xl border border-border bg-canvas/40 p-3 text-xs">
              <div className="mb-1 flex items-center gap-1.5 font-semibold">
                <ShieldAlert className="h-3.5 w-3.5 text-primary" /> Permanent removal
              </div>
              <p className="text-muted-foreground">Each redacted page is re-rasterised. The hidden text is not just covered — it's erased from the file.</p>
            </div>
          </div>
        </div>
      )}
      <ResultBar
        loading={loading} resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run} primaryLabel="Apply redactions" disabled={!file || !totalBoxes}
        onReset={() => { setFile(null); setBytes(null); setPages([]); setBoxes({}); setResult(null); }}
      />
    </div>
  );
}
