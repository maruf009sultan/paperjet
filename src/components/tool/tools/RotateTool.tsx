import { useEffect, useState } from "react";
import { toast } from "sonner";
import { RotateCw, RotateCcw } from "lucide-react";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { usePageThumbs } from "../PageGrid";
import { downloadBlob, readBytes, loadPdfLib } from "@/lib/pdf-engine";
import { PDFDocument, degrees } from "pdf-lib";

export default function RotateTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [rotations, setRotations] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const { thumbs, loading: thumbing } = usePageThumbs(bytes);

  useEffect(() => {
    if (!file) {
      setBytes(null);
      setRotations({});
      return;
    }
    (async () => {
      const b = await readBytes(file);
      setBytes(b);
      const doc = await loadPdfLib(b);
      const init: Record<number, number> = {};
      for (let i = 1; i <= doc.getPageCount(); i++) init[i] = 0;
      setRotations(init);
    })();
  }, [file]);

  const rotateOne = (n: number, delta: 90 | -90) =>
    setRotations((prev) => ({ ...prev, [n]: ((prev[n] || 0) + delta + 360) % 360 }));

  const rotateAll = (delta: 90 | -90) =>
    setRotations((prev) => {
      const next: Record<number, number> = {};
      for (const k of Object.keys(prev))
        next[Number(k)] = ((prev[Number(k)] + delta + 360) % 360) as number;
      return next;
    });

  const resetAll = () => setRotations((prev) => Object.fromEntries(Object.keys(prev).map((k) => [k, 0])));

  const totalChanges = Object.values(rotations).filter((r) => r !== 0).length;

  const run = async () => {
    if (!file || !bytes) return;
    setLoading(true);
    try {
      const doc = await PDFDocument.load(bytes);
      const pages = doc.getPages();
      pages.forEach((p, i) => {
        const r = rotations[i + 1] || 0;
        if (!r) return;
        const cur = p.getRotation().angle;
        p.setRotation(degrees((cur + r) % 360));
      });
      const out = await doc.save();
      setResult({
        name: file.name.replace(/\.pdf$/i, "") + "-rotated.pdf",
        bytes: out,
      });
      toast.success(`Rotated ${totalChanges} page${totalChanges === 1 ? "" : "s"}`);
    } catch (e) {
      console.error(e);
      toast.error("Failed to rotate.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {!file && (
        <Dropzone accept="application/pdf,.pdf" onFiles={(f) => setFile(f[0])} />
      )}
      {file && (
        <div className="space-y-5 p-6">
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-canvas/40 p-4">
            <span className="text-sm font-medium">Bulk:</span>
            <button
              onClick={() => rotateAll(-90)}
              className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent"
            >
              <RotateCcw className="h-3.5 w-3.5" /> All −90°
            </button>
            <button
              onClick={() => rotateAll(90)}
              className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent"
            >
              <RotateCw className="h-3.5 w-3.5" /> All +90°
            </button>
            <button
              onClick={resetAll}
              className="rounded-full bg-surface px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
            >
              Reset
            </button>
            <span className="ml-auto text-xs text-muted-foreground">
              {totalChanges} of {thumbs.length} pages rotated
            </span>
          </div>

          {thumbing ? (
            <div className="py-12 text-center text-sm text-muted-foreground">Rendering pages…</div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {thumbs.map((t) => {
                const r = rotations[t.index] || 0;
                return (
                  <div
                    key={t.index}
                    className={`group relative overflow-hidden rounded-xl border-2 bg-white transition-all ${
                      r ? "border-primary" : "border-border"
                    }`}
                  >
                    <div className="grid place-items-center" style={{ aspectRatio: "1 / 1.4" }}>
                      <img
                        src={t.dataUrl}
                        alt={`Page ${t.index}`}
                        className="block max-h-full max-w-full transition-transform duration-200"
                        style={{ transform: `rotate(${r}deg)` }}
                      />
                    </div>
                    <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/60 to-transparent px-2 py-1 text-[11px] font-semibold text-white">
                      <span>Page {t.index}</span>
                      {r ? <span>{r}°</span> : null}
                    </div>
                    <div className="absolute inset-x-0 bottom-0 flex justify-center gap-1 bg-gradient-to-t from-black/70 to-transparent px-2 py-2 opacity-0 transition-opacity group-hover:opacity-100">
                      <button
                        onClick={() => rotateOne(t.index, -90)}
                        className="grid h-7 w-7 place-items-center rounded-md bg-white/20 text-white backdrop-blur hover:bg-white/30"
                        title="Rotate left"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => rotateOne(t.index, 90)}
                        className="grid h-7 w-7 place-items-center rounded-md bg-white/20 text-white backdrop-blur hover:bg-white/30"
                        title="Rotate right"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      <ResultBar
        loading={loading}
        resultName={result?.name}
        onDownload={() =>
          result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")
        }
        onPrimary={run}
        primaryLabel="Apply rotation"
        disabled={!file || !totalChanges}
        onReset={() => {
          setFile(null);
          setBytes(null);
          setResult(null);
          setRotations({});
        }}
      />
    </div>
  );
}