import { useState } from "react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob } from "@/lib/pdf-engine";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export default function ExcelToPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  const run = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const doc = await PDFDocument.create();
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const bold = await doc.embedFont(StandardFonts.HelveticaBold);
      for (const name of wb.SheetNames) {
        const ws = wb.Sheets[name];
        const rows: string[][] = XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: false }) as any;
        const cols = Math.max(1, ...rows.map((r) => r.length));
        const pageH = 595.28; const pageW = Math.min(2000, Math.max(841.89, 100 * cols));
        let page = doc.addPage([pageW, pageH]);
        page.drawText(`Sheet: ${name}`, { x: 28, y: pageH - 28, size: 12, font: bold, color: rgb(0, 0, 0) });
        const colW = (pageW - 56) / cols;
        let y = pageH - 56;
        for (const row of rows) {
          if (y < 28) { page = doc.addPage([pageW, pageH]); y = pageH - 28; }
          row.forEach((cell, i) => {
            const v = String(cell ?? "");
            page.drawText(v.slice(0, 40), { x: 28 + i * colW, y, size: 9, font, color: rgb(0.1, 0.1, 0.1) });
          });
          y -= 14;
        }
      }
      const bytes = await doc.save();
      setResult({ name: file.name.replace(/\.(xlsx?|csv)$/i, "") + ".pdf", bytes });
      toast.success("Converted!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      <Dropzone accept=".xlsx,.xls,.csv" onFiles={(f) => { setFile(f[0]); setResult(null); }} files={file ? [file] : []} onRemove={() => setFile(null)} />
      <ResultBar
        loading={loading} resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run} primaryLabel="Convert to PDF"
        disabled={!file}
        onReset={() => { setFile(null); setResult(null); }}
      />
    </div>
  );
}