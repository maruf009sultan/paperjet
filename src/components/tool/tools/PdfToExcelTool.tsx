import { useState } from "react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob, extractLayoutPerPage, detectTables, readBytes } from "@/lib/pdf-engine";

export default function PdfToExcelTool() {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; blob: Blob } | null>(null);
  const [stats, setStats] = useState<{ tables: number; pages: number } | null>(null);

  const run = async () => {
    if (!file) return;
    setLoading(true); setStats(null);
    try {
      const layouts = await extractLayoutPerPage(await readBytes(file));
      const wb = XLSX.utils.book_new();
      let tableCount = 0;
      layouts.forEach((layout, i) => {
        const tables = detectTables(layout);
        if (tables.length) {
          tables.forEach((grid, ti) => {
            tableCount++;
            const ws = XLSX.utils.aoa_to_sheet(grid);
            // Auto column widths
            const colWidths = grid[0].map((_, c) => ({
              wch: Math.min(60, Math.max(8, ...grid.map((r) => (r[c] || "").length + 2))),
            }));
            (ws as any)["!cols"] = colWidths;
            XLSX.utils.book_append_sheet(
              wb, ws,
              tables.length > 1 ? `P${i + 1}-T${ti + 1}` : `Page ${i + 1}`,
            );
          });
        } else {
          // Fallback: positional rows split into cells by big horizontal gaps
          const rows = layout.rows.map((row) => {
            const cells: string[] = [];
            let cur = row[0]?.str ?? "";
            for (let k = 1; k < row.length; k++) {
              const gap = row[k].x - (row[k - 1].x + row[k - 1].width);
              if (gap > row[k].fontSize * 1.2) { cells.push(cur); cur = row[k].str; }
              else cur += " " + row[k].str;
            }
            if (cur) cells.push(cur);
            return cells;
          });
          const ws = XLSX.utils.aoa_to_sheet(rows);
          XLSX.utils.book_append_sheet(wb, ws, `Page ${i + 1}`);
        }
      });
      const out = XLSX.write(wb, { bookType: "xlsx", type: "array" });
      const blob = new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      setResult({ name: file.name.replace(/\.pdf$/i, "") + ".xlsx", blob });
      setStats({ tables: tableCount, pages: layouts.length });
      toast.success(tableCount ? `Found ${tableCount} table${tableCount > 1 ? "s" : ""}!` : "Converted!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      <Dropzone accept="application/pdf,.pdf" onFiles={(f) => { setFile(f[0]); setResult(null); }} files={file ? [file] : []} onRemove={() => setFile(null)} />
      <p className="px-6 pb-3 text-xs text-muted-foreground">
        Detects tabular regions by clustering text positions into columns and rows. Each detected table becomes its own sheet.
        {stats && ` Found ${stats.tables} table(s) across ${stats.pages} page(s).`}
      </p>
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