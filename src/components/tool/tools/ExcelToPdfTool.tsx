import { useEffect, useState } from "react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import html2canvas from "html2canvas";
import { PDFDocument } from "pdf-lib";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob } from "@/lib/pdf-engine";

type Orientation = "portrait" | "landscape";
const A4: Record<Orientation, [number, number]> = {
  portrait: [595.28, 841.89],
  landscape: [841.89, 595.28],
};

function sheetToStyledHtml(wb: XLSX.WorkBook, sheetName: string): string {
  const ws = wb.Sheets[sheetName];
  // Use xlsx's built-in HTML renderer — it honours merges, formatted values, and basic borders.
  const raw = XLSX.utils.sheet_to_html(ws, { id: "tbl", editable: false });
  // Extract just the <table>…</table> body
  const m = raw.match(/<table[\s\S]*?<\/table>/i);
  return m ? m[0] : raw;
}

async function renderSheetToCanvas(html: string, title: string) {
  const wrap = document.createElement("div");
  wrap.style.cssText = "position:fixed;left:-99999px;top:0;background:#fff;padding:24px;font-family:Arial,Helvetica,sans-serif;color:#111";
  wrap.innerHTML = `
    <style>
      .xlsx-title{font:600 18px/1.3 Arial;margin:0 0 12px;color:#0f172a}
      table{border-collapse:collapse;font:12px/1.35 Arial;color:#111;background:#fff}
      td,th{border:1px solid #94a3b8;padding:4px 8px;vertical-align:top;white-space:nowrap}
      tr:first-child td, tr:first-child th{background:#eef2f7;font-weight:700}
    </style>
    <div class="xlsx-title">${title}</div>${html}
  `;
  document.body.appendChild(wrap);
  try {
    const canvas = await html2canvas(wrap, { scale: 2, backgroundColor: "#ffffff", logging: false });
    return canvas;
  } finally { document.body.removeChild(wrap); }
}

export default function ExcelToPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [wb, setWb] = useState<XLSX.WorkBook | null>(null);
  const [orientation, setOrientation] = useState<Orientation>("landscape");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  useEffect(() => { (async () => {
    if (!file) { setWb(null); return; }
    try {
      const ab = await file.arrayBuffer();
      setWb(XLSX.read(ab, { type: "array", cellStyles: true }));
    } catch (e) { console.error(e); toast.error("Couldn't read this spreadsheet."); }
  })(); }, [file]);

  const run = async () => {
    if (!file || !wb) return;
    setLoading(true);
    try {
      const [pw, ph] = A4[orientation];
      const doc = await PDFDocument.create();
      for (const name of wb.SheetNames) {
        const html = sheetToStyledHtml(wb, name);
        if (!html) continue;
        const canvas = await renderSheetToCanvas(html, name);
        const margin = 24;
        const drawW = pw - margin * 2;
        const sliceCanvasH = Math.floor(((ph - margin * 2) * canvas.width) / drawW);
        let y = 0;
        while (y < canvas.height) {
          const h = Math.min(sliceCanvasH, canvas.height - y);
          const slice = document.createElement("canvas");
          slice.width = canvas.width; slice.height = h;
          const ctx = slice.getContext("2d")!;
          ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, slice.width, slice.height);
          ctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
          const dataUrl = slice.toDataURL("image/jpeg", 0.92);
          const u = Uint8Array.from(atob(dataUrl.split(",")[1]), (c) => c.charCodeAt(0));
          const img = await doc.embedJpg(u);
          const page = doc.addPage([pw, ph]);
          const drawH = (h / canvas.width) * drawW;
          page.drawImage(img, { x: margin, y: ph - margin - drawH, width: drawW, height: drawH });
          y += h;
        }
      }
      const bytes = await doc.save();
      setResult({ name: file.name.replace(/\.(xlsx?|csv)$/i, "") + ".pdf", bytes });
      toast.success("Converted with grid styling.");
    } catch (e) { console.error(e); toast.error("Conversion failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      <Dropzone accept=".xlsx,.xls,.csv" onFiles={(f) => { setFile(f[0]); setResult(null); }} files={file ? [file] : []} onRemove={() => setFile(null)} />
      {file && (
        <div className="mx-6 mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-canvas/40 p-4">
          <span className="text-sm font-medium">Orientation</span>
          <div className="flex gap-1 rounded-lg bg-surface p-1">
            {(["portrait", "landscape"] as Orientation[]).map((o) => (
              <button key={o} onClick={() => setOrientation(o)}
                className={`rounded-md px-3 py-1 text-xs font-medium ${orientation === o ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                {o[0].toUpperCase() + o.slice(1)}
              </button>
            ))}
          </div>
          {wb && <span className="text-xs text-muted-foreground">{wb.SheetNames.length} sheet{wb.SheetNames.length > 1 ? "s" : ""} · cells, borders &amp; merges preserved</span>}
        </div>
      )}
      <ResultBar
        loading={loading} resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run} primaryLabel="Convert to PDF"
        disabled={!file || !wb}
        onReset={() => { setFile(null); setWb(null); setResult(null); }}
      />
    </div>
  );
}