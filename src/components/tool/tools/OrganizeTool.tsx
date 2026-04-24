import { useEffect, useState } from "react";
import { toast } from "sonner";
import { RotateCw, Trash2, GripVertical } from "lucide-react";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { usePageThumbs } from "../PageGrid";
import { downloadBlob, loadPdfLib, readBytes } from "@/lib/pdf-engine";
import { PDFDocument, degrees } from "pdf-lib";

interface PageOp {
  source: number; // 1-based original
  rotation: number;
}

export default function OrganizeTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [ops, setOps] = useState<PageOp[]>([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const { thumbs, loading: thumbing } = usePageThumbs(bytes);
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!file) return;
    readBytes(file).then(async (b) => {
      setBytes(b);
      const doc = await loadPdfLib(b);
      setOps(Array.from({ length: doc.getPageCount() }, (_, i) => ({ source: i + 1, rotation: 0 })));
    });
  }, [file]);

  const move = (from: number, to: number) => {
    if (from === to) return;
    setOps((prev) => {
      const next = [...prev];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  };

  const rotate = (i: number) => setOps((p) => p.map((o, j) => (j === i ? { ...o, rotation: (o.rotation + 90) % 360 } : o)));
  const remove = (i: number) => setOps((p) => p.filter((_, j) => j !== i));

  const run = async () => {
    if (!bytes || !ops.length) return;
    setLoading(true);
    try {
      const src = await PDFDocument.load(bytes);
      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, ops.map((o) => o.source - 1));
      copied.forEach((p, i) => {
        const cur = p.getRotation().angle;
        p.setRotation(degrees((cur + ops[i].rotation) % 360));
        out.addPage(p);
      });
      const data = await out.save();
      setResult({ name: (file?.name.replace(/\.pdf$/i, "") || "doc") + "-organized.pdf", bytes: data });
      toast.success("Saved!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  const thumbBy = new Map(thumbs.map((t) => [t.index, t]));

  return (
    <div>
      {!file && <Dropzone accept="application/pdf,.pdf" onFiles={(f) => setFile(f[0])} />}
      {file && (
        <div className="p-6">
          {thumbing && <div className="py-12 text-center text-sm text-muted-foreground">Rendering pages…</div>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {ops.map((op, i) => {
              const t = thumbBy.get(op.source);
              return (
                <div
                  key={i}
                  draggable
                  onDragStart={() => setDragIdx(i)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => { if (dragIdx !== null) move(dragIdx, i); setDragIdx(null); }}
                  className={`group relative overflow-hidden rounded-xl border-2 bg-white transition-all ${
                    dragIdx === i ? "border-primary opacity-50" : "border-border hover:border-primary/40"
                  }`}
                >
                  {t && (
                    <img
                      src={t.dataUrl}
                      alt=""
                      className="block h-full w-full transition-transform"
                      style={{ transform: `rotate(${op.rotation}deg)` }}
                    />
                  )}
                  <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/60 to-transparent px-2 py-1.5 text-xs text-white">
                    <span className="flex items-center gap-1"><GripVertical className="h-3 w-3" /> {i + 1}</span>
                    <span className="opacity-70">src {op.source}</span>
                  </div>
                  <div className="absolute inset-x-0 bottom-0 flex justify-center gap-1 bg-gradient-to-t from-black/70 to-transparent px-2 py-2 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      onClick={() => rotate(i)}
                      className="grid h-7 w-7 place-items-center rounded-md bg-white/20 text-white backdrop-blur hover:bg-white/30"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => remove(i)}
                      className="grid h-7 w-7 place-items-center rounded-md bg-white/20 text-white backdrop-blur hover:bg-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <ResultBar
        loading={loading}
        resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run}
        primaryLabel="Save changes"
        disabled={!ops.length}
        onReset={() => { setFile(null); setBytes(null); setOps([]); setResult(null); }}
      />
    </div>
  );
}