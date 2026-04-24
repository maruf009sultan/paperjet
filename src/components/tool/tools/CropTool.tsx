import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { cropPdf, downloadBlob, loadPdfJs, readBytes, renderPageToCanvas } from "@/lib/pdf-engine";

export default function CropTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [rect, setRect] = useState({ x: 0.05, y: 0.05, w: 0.9, h: 0.9 });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!file) return;
    (async () => {
      const b = await readBytes(file);
      setBytes(b);
      const pdf = await loadPdfJs(b);
      const canvas = await renderPageToCanvas(pdf, 1, 1);
      setPreviewUrl(canvas.toDataURL("image/jpeg", 0.85));
    })();
  }, [file]);

  const onPointer = (e: React.PointerEvent) => {
    if (!wrapRef.current) return;
    const r = wrapRef.current.getBoundingClientRect();
    let startX = (e.clientX - r.left) / r.width;
    let startY = (e.clientY - r.top) / r.height;
    const move = (ev: PointerEvent) => {
      const x2 = (ev.clientX - r.left) / r.width;
      const y2 = (ev.clientY - r.top) / r.height;
      const x = Math.max(0, Math.min(startX, x2));
      const y = Math.max(0, Math.min(startY, y2));
      const w = Math.min(1 - x, Math.abs(x2 - startX));
      const h = Math.min(1 - y, Math.abs(y2 - startY));
      setRect({ x, y, w, h });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const run = async () => {
    if (!bytes) return;
    setLoading(true);
    try {
      const out = await cropPdf(bytes, rect);
      setResult({ name: (file?.name.replace(/\.pdf$/i, "") || "doc") + "-cropped.pdf", bytes: out });
      toast.success("Cropped!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      {!file && <Dropzone accept="application/pdf,.pdf" onFiles={(f) => setFile(f[0])} />}
      {file && previewUrl && (
        <div className="p-6">
          <p className="mb-4 text-sm text-muted-foreground">
            Drag on the page below to choose the area to keep. Crop applies to all pages.
          </p>
          <div
            ref={wrapRef}
            onPointerDown={onPointer}
            className="relative mx-auto max-w-md cursor-crosshair overflow-hidden rounded-xl border border-border bg-white pdf-page-shadow"
          >
            <img src={previewUrl} alt="" className="block w-full select-none" draggable={false} />
            <div
              className="pointer-events-none absolute border-2 border-primary bg-primary/10"
              style={{
                left: `${rect.x * 100}%`, top: `${rect.y * 100}%`,
                width: `${rect.w * 100}%`, height: `${rect.h * 100}%`,
              }}
            />
            <div className="pointer-events-none absolute inset-0 bg-black/30" style={{
              clipPath: `polygon(0 0, 100% 0, 100% 100%, 0 100%, 0 ${rect.y*100}%, ${rect.x*100}% ${rect.y*100}%, ${rect.x*100}% ${(rect.y+rect.h)*100}%, ${(rect.x+rect.w)*100}% ${(rect.y+rect.h)*100}%, ${(rect.x+rect.w)*100}% ${rect.y*100}%, 0 ${rect.y*100}%)`
            }} />
          </div>
        </div>
      )}
      <ResultBar
        loading={loading}
        resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run}
        primaryLabel="Crop"
        disabled={!file}
        onReset={() => { setFile(null); setBytes(null); setPreviewUrl(""); setResult(null); }}
      />
    </div>
  );
}