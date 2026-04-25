import { useState } from "react";
import { toast } from "sonner";
import mammoth from "mammoth";
import html2canvas from "html2canvas";
import { PDFDocument } from "pdf-lib";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob } from "@/lib/pdf-engine";

type PageSize = "a4" | "letter";
const SIZES: Record<PageSize, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

/** Render an HTML string offscreen, then slice the long canvas into PDF pages. */
async function renderHtmlToPdf(html: string, pageSize: PageSize): Promise<Uint8Array> {
  const [pw, ph] = SIZES[pageSize];
  const cssWidth = 794; // ~A4 at 96dpi
  const cssHeight = pageSize === "a4" ? 1123 : 1056;

  const wrapper = document.createElement("div");
  wrapper.style.cssText = `position:fixed;left:-99999px;top:0;width:${cssWidth}px;background:#fff;`;
  const inner = document.createElement("div");
  inner.style.cssText = `width:${cssWidth - 96}px;padding:48px;font-family:Georgia, "Times New Roman", serif;font-size:14px;line-height:1.55;color:#111;background:#fff;`;
  inner.innerHTML = `
    <style>
      h1{font-size:28px;margin:24px 0 12px;font-weight:700;line-height:1.2}
      h2{font-size:22px;margin:20px 0 10px;font-weight:700}
      h3{font-size:18px;margin:18px 0 8px;font-weight:700}
      p{margin:0 0 12px}
      ul,ol{margin:0 0 12px 24px}
      li{margin:4px 0}
      table{border-collapse:collapse;margin:12px 0;width:100%}
      td,th{border:1px solid #888;padding:6px 8px;font-size:13px;vertical-align:top}
      th{background:#f3f4f6;font-weight:700}
      img{max-width:100%;height:auto}
      strong{font-weight:700}
      em{font-style:italic}
      a{color:#0a66c2;text-decoration:underline}
      blockquote{border-left:3px solid #cbd5e1;padding-left:12px;color:#475569;margin:12px 0}
      pre,code{font-family:ui-monospace,monospace;background:#f1f5f9;padding:2px 4px;border-radius:3px;font-size:12px}
    </style>
    ${html}
  `;
  wrapper.appendChild(inner);
  document.body.appendChild(wrapper);

  try {
    const canvas = await html2canvas(inner, { scale: 2, backgroundColor: "#ffffff", useCORS: true, logging: false });
    const out = await PDFDocument.create();
    const sliceCssH = cssHeight - 96;
    const sliceCanvasH = Math.floor(sliceCssH * 2);
    let yOffset = 0;
    while (yOffset < canvas.height) {
      const h = Math.min(sliceCanvasH, canvas.height - yOffset);
      const slice = document.createElement("canvas");
      slice.width = canvas.width;
      slice.height = h;
      const ctx = slice.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, slice.width, slice.height);
      ctx.drawImage(canvas, 0, yOffset, canvas.width, h, 0, 0, canvas.width, h);
      const dataUrl = slice.toDataURL("image/jpeg", 0.92);
      const jpgBytes = Uint8Array.from(atob(dataUrl.split(",")[1]), (c) => c.charCodeAt(0));
      const img = await out.embedJpg(jpgBytes);
      const page = out.addPage([pw, ph]);
      const margin = 36;
      const drawW = pw - margin * 2;
      const drawH = (h / canvas.width) * drawW;
      page.drawImage(img, { x: margin, y: ph - margin - drawH, width: drawW, height: drawH });
      yOffset += h;
    }
    return out.save();
  } finally {
    document.body.removeChild(wrapper);
  }
}

export default function WordToPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [pageSize, setPageSize] = useState<PageSize>("a4");
  const [preview, setPreview] = useState<string>("");
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  const onFile = async (f?: File) => {
    setResult(null);
    if (!f) { setFile(null); setPreview(""); return; }
    setFile(f);
    try {
      const ab = await f.arrayBuffer();
      const { value } = await mammoth.convertToHtml({ arrayBuffer: ab });
      setPreview(value);
    } catch (e) {
      console.error(e);
      toast.error("Couldn't read this .docx file.");
    }
  };

  const run = async () => {
    if (!file || !preview) return;
    setLoading(true);
    try {
      const bytes = await renderHtmlToPdf(preview, pageSize);
      setResult({ name: file.name.replace(/\.docx?$/i, "") + ".pdf", bytes });
      toast.success("Converted with formatting preserved.");
    } catch (e) { console.error(e); toast.error("Conversion failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      <Dropzone accept=".docx" onFiles={(f) => onFile(f[0])} files={file ? [file] : []} onRemove={() => onFile(undefined)} />

      {file && (
        <div className="mx-6 mb-4 space-y-3">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-canvas/40 p-4">
            <span className="text-sm font-medium">Page size</span>
            <div className="flex gap-1 rounded-lg bg-surface p-1">
              {(["a4", "letter"] as PageSize[]).map((s) => (
                <button
                  key={s}
                  onClick={() => setPageSize(s)}
                  className={`rounded-md px-3 py-1 text-xs font-medium ${pageSize === s ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                >{s.toUpperCase()}</button>
              ))}
            </div>
            <span className="text-xs text-muted-foreground">Renders headings, bold, italic, lists, tables, links and images.</span>
          </div>
          {preview && (
            <div className="rounded-2xl border border-border bg-white p-6 max-h-[420px] overflow-auto text-sm text-zinc-900 prose-sm" style={{fontFamily:'Georgia, "Times New Roman", serif'}}>
              <div dangerouslySetInnerHTML={{ __html: preview }} />
            </div>
          )}
        </div>
      )}

      <ResultBar
        loading={loading} resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run} primaryLabel="Convert to PDF"
        disabled={!file || !preview}
        onReset={() => { setFile(null); setPreview(""); setResult(null); }}
      />
    </div>
  );
}