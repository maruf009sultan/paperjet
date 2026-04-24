import { useState } from "react";
import { toast } from "sonner";
import PptxGenJS from "pptxgenjs";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob, pdfToImages, readBytes } from "@/lib/pdf-engine";

export default function PdfToPptTool() {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; blob: Blob } | null>(null);

  const run = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const imgs = await pdfToImages(await readBytes(file), "image/jpeg", 1.5, 0.85);
      const pptx = new PptxGenJS();
      pptx.layout = "LAYOUT_WIDE";
      for (const im of imgs) {
        const slide = pptx.addSlide();
        const dataUrl: string = await new Promise((r) => {
          const reader = new FileReader();
          reader.onload = () => r(reader.result as string);
          reader.readAsDataURL(im.blob);
        });
        slide.addImage({ data: dataUrl, x: 0, y: 0, w: 13.33, h: 7.5, sizing: { type: "contain", w: 13.33, h: 7.5 } });
      }
      const blob = (await pptx.write({ outputType: "blob" })) as Blob;
      setResult({ name: file.name.replace(/\.pdf$/i, "") + ".pptx", blob });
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
        onPrimary={run} primaryLabel="Convert to PPT"
        disabled={!file}
        onReset={() => { setFile(null); setResult(null); }}
      />
    </div>
  );
}