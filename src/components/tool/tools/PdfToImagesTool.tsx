import { useState } from "react";
import { toast } from "sonner";
import JSZip from "jszip";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob, pdfToImages, readBytes } from "@/lib/pdf-engine";

export default function PdfToImagesTool({ format }: { format: "image/jpeg" | "image/png" }) {
  const ext = format === "image/jpeg" ? "jpg" : "png";
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; blob: Blob } | null>(null);

  const run = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const imgs = await pdfToImages(await readBytes(file), format, 2, 0.92);
      const base = file.name.replace(/\.pdf$/i, "");
      if (imgs.length === 1) {
        setResult({ name: `${base}.${ext}`, blob: imgs[0].blob });
      } else {
        const zip = new JSZip();
        imgs.forEach((im) => zip.file(`${base}-page-${String(im.index).padStart(3, "0")}.${ext}`, im.blob));
        const blob = await zip.generateAsync({ type: "blob" });
        setResult({ name: `${base}-pages.zip`, blob });
      }
      toast.success("Converted!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      <Dropzone accept="application/pdf,.pdf" onFiles={(f) => { setFile(f[0]); setResult(null); }} files={file ? [file] : []} onRemove={() => setFile(null)} />
      <ResultBar
        loading={loading} resultName={result?.name}
        onDownload={() => result && downloadBlob(result.blob, result.name, result.blob.type)}
        onPrimary={run} primaryLabel={`Convert to ${ext.toUpperCase()}`}
        disabled={!file}
        onReset={() => { setFile(null); setResult(null); }}
      />
    </div>
  );
}