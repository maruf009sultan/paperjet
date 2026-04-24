import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Type } from "lucide-react";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob, loadPdfJs, readBytes, renderPageToCanvas } from "@/lib/pdf-engine";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

interface Placement { page: number; x: number; y: number; text: string; size: number }

export default function FormFillerTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [previews, setPreviews] = useState<string[]>([]);
  const [items, setItems] = useState<Placement[]>([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  useEffect(() => {
    if (!file) return;
    (async () => {
      const b = await readBytes(file);
      setBytes(b);
      const pdf = await loadPdfJs(b);
      const out: string[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const c = await renderPageToCanvas(pdf, i, 1);
        out.push(c.toDataURL("image/jpeg", 0.85));
      }
      setPreviews(out);
    })();
  }, [file]);

  const addText = (page: number, e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    setItems((p) => [...p, { page, x, y, text: "", size: 14 }]);
  };

  const update = (i: number, patch: Partial<Placement>) =>
    setItems((p) => p.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const remove = (i: number) => setItems((p) => p.filter((_, j) => j !== i));

  const run = async () => {
    if (!bytes) return;
    setLoading(true);
    try {
      const doc = await PDFDocument.load(bytes);
      const font = await doc.embedFont(StandardFonts.Helvetica);
      for (const it of items) {
        if (!it.text) continue;
        const page = doc.getPages()[it.page];
        if (!page) continue;
        const { width, height } = page.getSize();
        page.drawText(it.text, {
          x: it.x * width,
          y: height - it.y * height - it.size,
          size: it.size,
          font,
          color: rgb(0.06, 0.09, 0.16),
        });
      }
      const out = await doc.save();
      setResult({ name: (file?.name.replace(/\.pdf$/i, "") || "doc") + "-filled.pdf", bytes: out });
      toast.success("Form filled!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      {!file && <Dropzone accept="application/pdf,.pdf" onFiles={(f) => setFile(f[0])} />}
      {file && (
        <div className="p-6">
          <p className="mb-4 inline-flex items-center gap-2 text-sm text-muted-foreground">
            <Type className="h-4 w-4" /> Click anywhere on a page to add a text field.
          </p>
          <div className="space-y-5">
            {previews.map((url, i) => (
              <div key={i} className="mx-auto max-w-md">
                <div className="mb-1 text-xs text-muted-foreground">Page {i + 1}</div>
                <div
                  onClick={(e) => addText(i, e)}
                  className="relative cursor-text overflow-hidden rounded-xl border border-border bg-white pdf-page-shadow"
                >
                  <img src={url} alt="" className="block w-full" draggable={false} />
                  {items.map((it, j) => it.page === i && (
                    <input
                      key={j}
                      autoFocus={j === items.length - 1}
                      value={it.text}
                      onChange={(e) => update(j, { text: e.target.value })}
                      onClick={(e) => e.stopPropagation()}
                      onBlur={() => !it.text && remove(j)}
                      className="absolute border border-primary bg-white/90 px-1 outline-none"
                      style={{
                        left: `${it.x * 100}%`, top: `${it.y * 100}%`,
                        fontSize: it.size, minWidth: 80,
                      }}
                      placeholder="Type…"
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      <ResultBar
        loading={loading}
        resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run}
        primaryLabel="Save filled PDF"
        disabled={!file || !items.length}
        onReset={() => { setFile(null); setBytes(null); setPreviews([]); setItems([]); setResult(null); }}
      />
    </div>
  );
}