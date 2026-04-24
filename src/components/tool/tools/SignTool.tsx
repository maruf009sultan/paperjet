import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { SignaturePad } from "../SignaturePad";
import { downloadBlob, loadPdfJs, readBytes, renderPageToCanvas } from "@/lib/pdf-engine";
import { PDFDocument } from "pdf-lib";

interface Placement { page: number; x: number; y: number; w: number }

export default function SignTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [previews, setPreviews] = useState<string[]>([]);
  const [sig, setSig] = useState<string | null>(null);
  const [placements, setPlacements] = useState<Placement[]>([]);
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

  const click = (page: number, e: React.MouseEvent<HTMLDivElement>) => {
    if (!sig) { toast.error("Draw your signature first."); return; }
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    setPlacements((p) => [...p, { page, x, y, w: 0.25 }]);
  };

  const run = async () => {
    if (!bytes || !sig || !placements.length) { toast.error("Place at least one signature."); return; }
    setLoading(true);
    try {
      const doc = await PDFDocument.load(bytes);
      const data = sig.split(",")[1];
      const u = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      const png = await doc.embedPng(u);
      for (const p of placements) {
        const page = doc.getPages()[p.page];
        if (!page) continue;
        const { width, height } = page.getSize();
        const w = p.w * width;
        const h = (png.height / png.width) * w;
        page.drawImage(png, { x: p.x * width, y: height - p.y * height - h, width: w, height: h });
      }
      const out = await doc.save();
      setResult({ name: (file?.name.replace(/\.pdf$/i, "") || "doc") + "-signed.pdf", bytes: out });
      toast.success("Signed!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      {!file && <Dropzone accept="application/pdf,.pdf" onFiles={(f) => setFile(f[0])} />}
      {file && (
        <div className="grid gap-6 p-6 lg:grid-cols-[280px_1fr]">
          <div className="space-y-3">
            <h3 className="font-display text-sm font-semibold">Your signature</h3>
            <SignaturePad onChange={setSig} />
            <p className="text-xs text-muted-foreground">Then click anywhere on a page to drop it.</p>
            {placements.length > 0 && (
              <button
                onClick={() => setPlacements([])}
                className="text-xs text-primary hover:underline"
              >Clear placements ({placements.length})</button>
            )}
          </div>
          <div className="space-y-5">
            {previews.map((url, i) => (
              <div
                key={i}
                onClick={(e) => click(i, e)}
                className={`relative mx-auto max-w-md overflow-hidden rounded-xl border border-border bg-white pdf-page-shadow ${sig ? "cursor-copy" : ""}`}
              >
                <img src={url} alt="" className="block w-full" draggable={false} />
                {placements.filter((p) => p.page === i).map((p, j) => (
                  <img key={j} src={sig!} alt=""
                    className="pointer-events-none absolute"
                    style={{ left: `${p.x*100}%`, top: `${p.y*100}%`, width: `${p.w*100}%` }}
                  />
                ))}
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
        primaryLabel="Sign & save"
        disabled={!file || !sig || !placements.length}
        onReset={() => { setFile(null); setBytes(null); setPreviews([]); setPlacements([]); setSig(null); setResult(null); }}
      />
    </div>
  );
}