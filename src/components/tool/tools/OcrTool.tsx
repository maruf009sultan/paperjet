import { useState } from "react";
import { toast } from "sonner";
import Tesseract from "tesseract.js";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob, pdfToImages, readBytes } from "@/lib/pdf-engine";

type Mode = "searchable" | "text";

interface OcrPage {
  blob: Blob;
  width: number;
  height: number;
  text: string;
  words: { text: string; bbox: { x0: number; y0: number; x1: number; y1: number } }[];
}

export default function OcrTool() {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<Mode>("searchable");
  const [lang, setLang] = useState("eng");
  const [text, setText] = useState("");
  const [progress, setProgress] = useState(0);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; blob: BlobPart; mime: string } | null>(null);

  const run = async () => {
    if (!file) return;
    setLoading(true); setProgress(0); setText("");
    try {
      // 1. Rasterize source into pages with dimensions
      const sources: { blob: Blob; width: number; height: number }[] = [];
      if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
        const imgs = await pdfToImages(await readBytes(file), "image/jpeg", 2, 0.92);
        for (const im of imgs) sources.push({ blob: im.blob, width: im.width, height: im.height });
      } else {
        const url = URL.createObjectURL(file);
        const dims = await new Promise<{ w: number; h: number }>((res, rej) => {
          const im = new Image();
          im.onload = () => res({ w: im.naturalWidth, h: im.naturalHeight });
          im.onerror = rej;
          im.src = url;
        });
        sources.push({ blob: file, width: dims.w, height: dims.h });
        URL.revokeObjectURL(url);
      }

      // 2. OCR each page (request word boxes by using the default block output)
      const pages: OcrPage[] = [];
      for (let i = 0; i < sources.length; i++) {
        const { data } = await Tesseract.recognize(sources[i].blob, lang, {
          logger: (m) => {
            if (m.status === "recognizing text")
              setProgress((i + m.progress) / sources.length);
          },
        });
        const words = ((data as any).words || []).map((w: any) => ({
          text: String(w.text || ""),
          bbox: w.bbox,
        }));
        pages.push({
          blob: sources[i].blob,
          width: sources[i].width,
          height: sources[i].height,
          text: data.text,
          words,
        });
      }

      const joined = pages.map((p, i) => `--- Page ${i + 1} ---\n${p.text}`).join("\n\n");
      setText(joined);

      if (mode === "text") {
        const blob = new Blob([joined], { type: "text/plain" });
        setResult({
          name: file.name.replace(/\.[^.]+$/, "") + "-ocr.txt",
          blob, mime: "text/plain",
        });
      } else {
        // 3. Build a searchable PDF: page-sized image + invisible text overlay sized to each word's bbox
        const out = await PDFDocument.create();
        const font = await out.embedFont(StandardFonts.Helvetica);
        for (const p of pages) {
          const u = new Uint8Array(await p.blob.arrayBuffer());
          const img = await out.embedJpg(u);
          // 1pt = 1/72in. Use image pixel size mapped at 144 dpi (since we rendered at scale 2).
          const dpi = 144;
          const pageW = (p.width / dpi) * 72;
          const pageH = (p.height / dpi) * 72;
          const page = out.addPage([pageW, pageH]);
          page.drawImage(img, { x: 0, y: 0, width: pageW, height: pageH });

          // Scale tesseract bboxes (in image px) → PDF user units
          const sx = pageW / p.width;
          const sy = pageH / p.height;
          for (const w of p.words) {
            if (!w.text.trim() || !w.bbox) continue;
            const wPdf = (w.bbox.x1 - w.bbox.x0) * sx;
            const hPdf = (w.bbox.y1 - w.bbox.y0) * sy;
            if (hPdf <= 0 || wPdf <= 0) continue;
            // invisible text: rendering mode 3 via opacity 0; size to fit the box width
            const textWidthAtSize1 = font.widthOfTextAtSize(w.text, 1);
            const fontSize = textWidthAtSize1 > 0
              ? Math.min(hPdf, wPdf / textWidthAtSize1)
              : hPdf;
            const x = w.bbox.x0 * sx;
            // pdf origin bottom-left; tesseract y is from top
            const y = pageH - w.bbox.y1 * sy;
            page.drawText(w.text, {
              x, y, size: fontSize, font,
              color: rgb(0, 0, 0),
              opacity: 0,
            });
          }
        }
        const bytes = await out.save();
        setResult({
          name: file.name.replace(/\.[^.]+$/, "") + "-searchable.pdf",
          blob: bytes as BlobPart,
          mime: "application/pdf",
        });
      }
      toast.success("OCR complete!");
    } catch (e) { console.error(e); toast.error("OCR failed."); }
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
      <div className="mx-6 mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-muted-foreground">Output</span>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as Mode)}
            className="rounded-xl border border-border bg-card px-3 py-2 text-sm"
          >
            <option value="searchable">Searchable PDF (image + invisible text layer)</option>
            <option value="text">Plain text (.txt)</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-muted-foreground">Language</span>
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            className="rounded-xl border border-border bg-card px-3 py-2 text-sm"
          >
            <option value="eng">English</option>
            <option value="spa">Spanish</option>
            <option value="fra">French</option>
            <option value="deu">German</option>
            <option value="ita">Italian</option>
            <option value="por">Portuguese</option>
            <option value="rus">Russian</option>
            <option value="chi_sim">Chinese (Simplified)</option>
            <option value="jpn">Japanese</option>
            <option value="kor">Korean</option>
            <option value="ara">Arabic</option>
            <option value="hin">Hindi</option>
          </select>
        </label>
      </div>
      {text && (
        <pre className="mx-6 mb-4 max-h-80 overflow-auto rounded-2xl border border-border bg-canvas/40 p-4 text-xs whitespace-pre-wrap scrollbar-thin">
{text.slice(0, 5000)}{text.length > 5000 ? "\n…" : ""}
        </pre>
      )}
      <ResultBar
        loading={loading} progress={progress} resultName={result?.name}
        onDownload={() => result && downloadBlob(result.blob, result.name, result.mime)}
        onPrimary={run} primaryLabel="Run OCR"
        disabled={!file}
        onReset={() => { setFile(null); setText(""); setResult(null); }}
      />
    </div>
  );
}