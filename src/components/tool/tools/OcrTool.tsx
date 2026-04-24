import { useState } from "react";
import { toast } from "sonner";
import Tesseract from "tesseract.js";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob, pdfToImages, readBytes } from "@/lib/pdf-engine";

export default function OcrTool() {
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [progress, setProgress] = useState(0);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; blob: Blob } | null>(null);

  const run = async () => {
    if (!file) return;
    setLoading(true); setProgress(0); setText("");
    try {
      const images: { url: string }[] = [];
      if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
        const imgs = await pdfToImages(await readBytes(file), "image/jpeg", 2, 0.92);
        for (const im of imgs) images.push({ url: URL.createObjectURL(im.blob) });
      } else {
        images.push({ url: URL.createObjectURL(file) });
      }
      const all: string[] = [];
      for (let i = 0; i < images.length; i++) {
        const { data } = await Tesseract.recognize(images[i].url, "eng", {
          logger: (m) => {
            if (m.status === "recognizing text")
              setProgress((i + m.progress) / images.length);
          },
        });
        all.push(`--- Page ${i + 1} ---\n${data.text}`);
        URL.revokeObjectURL(images[i].url);
      }
      const joined = all.join("\n\n");
      setText(joined);
      setResult({
        name: file.name.replace(/\.[^.]+$/, "") + "-ocr.txt",
        blob: new Blob([joined], { type: "text/plain" }),
      });
      toast.success("OCR complete!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); setProgress(0); }
  };

  return (
    <div>
      <Dropzone
        accept="application/pdf,.pdf,image/*"
        onFiles={(f) => { setFile(f[0]); setResult(null); setText(""); }}
        files={file ? [file] : []}
        onRemove={() => setFile(null)}
      />
      {text && (
        <pre className="mx-6 mb-4 max-h-80 overflow-auto rounded-2xl border border-border bg-canvas/40 p-4 text-xs whitespace-pre-wrap scrollbar-thin">
{text.slice(0, 5000)}{text.length > 5000 ? "\n…" : ""}
        </pre>
      )}
      <ResultBar
        loading={loading} progress={progress} resultName={result?.name}
        onDownload={() => result && downloadBlob(result.blob, result.name, "text/plain")}
        onPrimary={run} primaryLabel="Run OCR"
        disabled={!file}
        onReset={() => { setFile(null); setText(""); setResult(null); }}
      />
    </div>
  );
}