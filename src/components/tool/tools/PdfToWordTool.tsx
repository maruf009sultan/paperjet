import { useState } from "react";
import { toast } from "sonner";
import {
  Document, Packer, Paragraph, TextRun, PageBreak, AlignmentType,
  HeadingLevel, Table, TableRow, TableCell, WidthType, BorderStyle,
} from "docx";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import {
  downloadBlob, extractLayoutPerPage, detectTables, readBytes,
  type PositionedItem,
} from "@/lib/pdf-engine";

/** Build a docx paragraph from a row of positioned items, preserving size/bold/italic + alignment + indent. */
function rowToParagraph(row: PositionedItem[], pageWidth: number): Paragraph {
  // alignment heuristic from row center
  const left = row[0].x;
  const right = row[row.length - 1].x + row[row.length - 1].width;
  const center = (left + right) / 2;
  const pageCenter = pageWidth / 2;
  const tol = pageWidth * 0.06;
  let alignment: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.LEFT;
  if (Math.abs(center - pageCenter) < tol && left > pageWidth * 0.18) alignment = AlignmentType.CENTER;
  else if (right > pageWidth * 0.92 && left > pageWidth * 0.4) alignment = AlignmentType.RIGHT;

  // Detect heading by largest font in row vs. document mean (caller scales)
  const maxSize = Math.max(...row.map((i) => i.fontSize));
  const isHeading = maxSize >= 16;

  const runs: TextRun[] = [];
  for (let i = 0; i < row.length; i++) {
    const it = row[i];
    const next = row[i + 1];
    let text = it.str;
    if (next) {
      const gap = next.x - (it.x + it.width);
      // big gap → tab; small gap → space if missing
      if (gap > it.fontSize * 0.8) text += "\t";
      else if (!text.endsWith(" ")) text += " ";
    }
    runs.push(new TextRun({
      text,
      bold: it.bold || isHeading,
      italics: it.italic,
      size: Math.round(it.fontSize * 2), // docx uses half-points
    }));
  }

  // left indent in twips (1 inch = 1440 twips, PDF unit ≈ 1/72")
  const indent = alignment === AlignmentType.LEFT && left > pageWidth * 0.08
    ? { left: Math.round(left * 20) }
    : undefined;

  return new Paragraph({
    children: runs,
    alignment,
    indent,
    heading: isHeading ? HeadingLevel.HEADING_2 : undefined,
    spacing: { after: 80 },
  });
}

function tableToDocx(grid: string[][]): Table {
  const cols = grid[0].length;
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: grid.map((row, ri) => new TableRow({
      children: row.map((cell) => new TableCell({
        width: { size: 100 / cols, type: WidthType.PERCENTAGE },
        children: [new Paragraph({
          children: [new TextRun({ text: cell, bold: ri === 0, size: 20 })],
        })],
      })),
    })),
  });
}

export default function PdfToWordTool() {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; blob: Blob } | null>(null);

  const run = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const layouts = await extractLayoutPerPage(await readBytes(file));
      const children: (Paragraph | Table)[] = [];

      layouts.forEach((layout, pageIdx) => {
        const tables = detectTables(layout);
        // Mark which row indexes belong to a table so we don't double-emit
        const tableRowSet = new Set<number>();
        // rebuild map: which row index produced each table block
        // (re-run detection logic loosely by matching row tuples is overkill;
        // instead emit non-tabular rows then append tables — order is approximate)

        // Heuristic: if a row has 2+ big gaps it's tabular -> skip emitting paragraph
        for (let i = 0; i < layout.rows.length; i++) {
          const r = layout.rows[i];
          if (r.length >= 2) {
            let big = 0;
            for (let k = 1; k < r.length; k++) {
              const gap = r[k].x - (r[k - 1].x + r[k - 1].width);
              if (gap > r[k].fontSize * 1.5) big++;
            }
            if (big >= 1) tableRowSet.add(i);
          }
        }

        for (let i = 0; i < layout.rows.length; i++) {
          if (tableRowSet.has(i)) continue;
          children.push(rowToParagraph(layout.rows[i], layout.width));
        }
        for (const t of tables) {
          if (t.length && t[0].length) {
            children.push(tableToDocx(t));
            children.push(new Paragraph({ text: "", spacing: { after: 120 } }));
          }
        }

        if (pageIdx < layouts.length - 1) {
          children.push(new Paragraph({
            children: [new PageBreak()],
            border: { bottom: { color: "auto", space: 1, value: BorderStyle.NONE, size: 0 } },
          }));
        }
      });

      const doc = new Document({ sections: [{ children }] });
      const blob = await Packer.toBlob(doc);
      setResult({ name: file.name.replace(/\.pdf$/i, "") + ".docx", blob });
      toast.success("Converted with layout!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      <Dropzone accept="application/pdf,.pdf" onFiles={(f) => { setFile(f[0]); setResult(null); }} files={file ? [file] : []} onRemove={() => setFile(null)} />
      <p className="px-6 pb-3 text-xs text-muted-foreground">
        Reconstructs paragraphs, headings, alignment, font sizes, bold/italic, indents and tables from the PDF's text layer. Scanned PDFs need OCR first.
      </p>
      <ResultBar
        loading={loading} resultName={result?.name}
        onDownload={() => result && downloadBlob(result.blob, result.name, result.blob.type)}
        onPrimary={run} primaryLabel="Convert to Word"
        disabled={!file}
        onReset={() => { setFile(null); setResult(null); }}
      />
    </div>
  );
}