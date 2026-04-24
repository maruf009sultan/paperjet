import { useState } from "react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob, extractTextPerPage, readBytes } from "@/lib/pdf-engine";

export default function PdfToExcelTool() {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; blob: Blob } | null>(null);

  const run = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const pages = await extractTextPerPage(await readBytes(file));
      const wb = XLSX.utils.book_new();
      pages.forEach((p, i) => {
        const rows = p.split("\n").map((line) => line.split(/\s{2,}|\t/));
        const ws = XLSX.utils.aoa_to_sheet(rows);
        XLSX.utils.book_append_sheet(wb, ws, `Page ${i + 1}`);
      });
      const out = XLSX.write(wb, { bookType: "xlsx", type: "array" });
      const blob = new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      setResult({ name: file.name.replace(/\.pdf$/i, "") + ".xlsx", blob });
      toast.success("Converted!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      <Dropzone accept="application/pdf,.pdf" onFiles={(f) => { setFile(f[0]); setResult(null); }} files={file ? [file] : []} onRemove={() => setFile(null)} />
      <p className="px-6 pb-3 text-xs text-muted-foreground">Splits each page into a sheet, using whitespace heuristics to detect columns.</p>
      <ResultBar
        loading={loading} resultName={result?.name}
        onDownload={() => result && downloadBlob(result.blob, result.name, result.blob.type)}
        onPrimary={run} primaryLabel="Convert to Excel"
        disabled={!file}
        onReset={() => { setFile(null); setResult(null); }}
      />
    </div>
  );
}