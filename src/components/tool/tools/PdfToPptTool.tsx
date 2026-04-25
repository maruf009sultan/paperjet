import { useState } from "react";
import { toast } from "sonner";
import PptxGenJS from "pptxgenjs";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob, extractLayoutPerPage, pdfToImages, readBytes } from "@/lib/pdf-engine";

type Mode = "editable" | "image";

export default function PdfToPptTool() {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<Mode>("editable");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; blob: Blob } | null>(null);

  const run = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const bytes = await readBytes(file);
      const pptx = new PptxGenJS();
      pptx.layout = "LAYOUT_WIDE"; // 13.33 × 7.5 inches
      const SLIDE_W = 13.33, SLIDE_H = 7.5;

      if (mode === "editable") {
        // Render page background as a faint image for visual fidelity, then place editable text boxes on top.
        const layouts = await extractLayoutPerPage(bytes);
        const imgs = await pdfToImages(bytes, "image/jpeg", 1.2, 0.7);
        for (let i = 0; i < layouts.length; i++) {
          const layout = layouts[i];
          const slide = pptx.addSlide();
          const im = imgs[i];
          if (im) {
            const dataUrl: string = await new Promise((r) => {
              const fr = new FileReader();
              fr.onload = () => r(fr.result as string);
              fr.readAsDataURL(im.blob);
            });
            slide.background = { data: dataUrl } as any;
          }
          const sx = SLIDE_W / layout.width;
          const sy = SLIDE_H / layout.height;
          // PDF y is from bottom; PPT y from top. Convert per item.
          for (const it of layout.items) {
            const x = it.x * sx;
            const yTop = (layout.height - it.y - it.height) * sy;
            const w = Math.max(0.4, (it.width || it.fontSize * it.str.length * 0.55) * sx);
            const h = Math.max(0.18, it.height * sy * 1.2);
            slide.addText(it.str, {
              x, y: yTop, w, h,
              fontSize: Math.max(6, it.fontSize * sy * 72),
              bold: it.bold, italic: it.italic,
              color: "111111",
              fill: { color: "FFFFFF", transparency: 100 } as any,
              margin: 0,
              valign: "top",
              fontFace: "Calibri",
            });
          }
        }
      } else {
        const imgs = await pdfToImages(bytes, "image/jpeg", 1.5, 0.85);
        for (const im of imgs) {
          const slide = pptx.addSlide();
          const dataUrl: string = await new Promise((r) => {
            const fr = new FileReader();
            fr.onload = () => r(fr.result as string);
            fr.readAsDataURL(im.blob);
          });
          slide.addImage({ data: dataUrl, x: 0, y: 0, w: SLIDE_W, h: SLIDE_H, sizing: { type: "contain", w: SLIDE_W, h: SLIDE_H } });
        }
      }

      const blob = (await pptx.write({ outputType: "blob" })) as Blob;
      setResult({ name: file.name.replace(/\.pdf$/i, "") + ".pptx", blob });
      toast.success(mode === "editable" ? "Converted with editable text!" : "Converted!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      <Dropzone accept="application/pdf,.pdf" onFiles={(f) => { setFile(f[0]); setResult(null); }} files={file ? [file] : []} onRemove={() => setFile(null)} />
      {file && (
        <div className="mx-6 mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-canvas/40 p-4">
          <span className="text-sm font-medium">Mode</span>
          <div className="flex gap-1 rounded-lg bg-surface p-1">
            {([
              { id: "editable", label: "Editable text" },
              { id: "image", label: "Image only" },
            ] as { id: Mode; label: string }[]).map((m) => (
              <button key={m.id} onClick={() => setMode(m.id)}
                className={`rounded-md px-3 py-1 text-xs font-medium ${mode === m.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                {m.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-muted-foreground">
            {mode === "editable" ? "Each text run becomes an editable box, layered over a page background." : "Each page becomes one image — no text editing."}
          </span>
        </div>
      )}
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