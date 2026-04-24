import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob, loadPdfJs, readBytes, redactPdf, renderPageToCanvas } from "@/lib/pdf-engine";

interface Box { x: number; y: number; w: number; h: number }

export default function RedactTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [pages, setPages] = useState<{ url: string }[]>([]);
  const [boxes, setBoxes] = useState<Record<number, Box[]>>({});
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  useEffect(() => {
    if (!file) return;
    (async () => {
      const b = await readBytes(file);
      setBytes(b);
      const pdf = await loadPdfJs(b);
      const out: { url: string }[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const c = await renderPageToCanvas(pdf, i, 1);
        out.push({ url: c.toDataURL("image/jpeg", 0.85) });
      }
      setPages(out);
    })();
  }, [file]);

  const drawBox = (pageIdx: number, e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    const r = target.getBoundingClientRect();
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
      setBoxes((p) => ({ ...p, [pageIdx]: [...(p[pageIdx] || []).slice(0, -1), final!] }));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (!final || final.w < 0.01 || final.h < 0.01)
        setBoxes((p) => ({ ...p, [pageIdx]: (p[pageIdx] || []).slice(0, -1) }));
    };
    setBoxes((p) => ({ ...p, [pageIdx]: [...(p[pageIdx] || []), { x: sx, y: sy, w: 0, h: 0 }] }));
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const run = async () => {
    if (!bytes) return;
    const flat = Object.entries(boxes).flatMap(([page, list]) =>
      list.map((b) => ({ page: Number(page) + 1, ...b })),
    );
    if (!flat.length) { toast.error("Drag to draw redaction boxes."); return; }
    setLoading(true);
    try {
      const out = await redactPdf(bytes, flat);
      setResult({ name: (file?.name.replace(/\.pdf$/i, "") || "doc") + "-redacted.pdf", bytes: out });
      toast.success("Redacted!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      {!file && <Dropzone accept="application/pdf,.pdf" onFiles={(f) => setFile(f[0])} />}
      {file && (
        <div className="space-y-6 p-6">
          <p className="text-sm text-muted-foreground">Drag on each page to draw black boxes over content you want to permanently remove.</p>
          {pages.map((p, i) => (
            <div key={i} className="mx-auto max-w-md">
              <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                <span>Page {i + 1}</span>
                {boxes[i]?.length ? (
                  <button onClick={() => setBoxes((b) => ({ ...b, [i]: [] }))} className="inline-flex items-center gap-1 hover:text-destructive">
                    <Trash2 className="h-3 w-3" /> Clear
                  </button>
                ) : null}
              </div>
              <div
                className="relative overflow-hidden rounded-xl border border-border bg-white pdf-page-shadow cursor-crosshair select-none"
                onPointerDown={(e) => drawBox(i, e)}
              >
                <img src={p.url} alt="" className="block w-full" draggable={false} />
                {(boxes[i] || []).map((b, j) => (
                  <div
                    key={j}
                    className="absolute bg-black"
                    style={{ left: `${b.x*100}%`, top: `${b.y*100}%`, width: `${b.w*100}%`, height: `${b.h*100}%` }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      <ResultBar
        loading={loading}
        resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run}
        primaryLabel="Apply redactions"
        disabled={!file}
        onReset={() => { setFile(null); setBytes(null); setPages([]); setBoxes({}); setResult(null); }}
      />
    </div>
  );
}