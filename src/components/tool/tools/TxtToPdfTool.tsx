import { useState } from "react";
import { toast } from "sonner";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob } from "@/lib/pdf-engine";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export default function TxtToPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  const run = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const text = await file.text();
      const doc = await PDFDocument.create();
      const font = await doc.embedFont(StandardFonts.Courier);
      const size = 10.5; const margin = 56;
      const pageW = 595.28; const pageH = 841.89;
      let page = doc.addPage([pageW, pageH]);
      let y = pageH - margin;
      const wrap = (line: string) => {
        const max = pageW - margin * 2;
        const lines: string[] = []; let cur = "";
        for (const ch of line) {
          if (font.widthOfTextAtSize(cur + ch, size) > max) { lines.push(cur); cur = ch; } else cur += ch;
        }
        if (cur) lines.push(cur);
        return lines.length ? lines : [""];
      };
      for (const raw of text.split(/\r?\n/)) {
        for (const line of wrap(raw)) {
          if (y < margin) { page = doc.addPage([pageW, pageH]); y = pageH - margin; }
          page.drawText(line, { x: margin, y, size, font, color: rgb(0.1, 0.13, 0.18) });
          y -= 14;
        }
      }
      const bytes = await doc.save();
      setResult({ name: file.name.replace(/\.txt$/i, "") + ".pdf", bytes });
      toast.success("Converted!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      <Dropzone accept=".txt,text/plain" onFiles={(f) => { setFile(f[0]); setResult(null); }} files={file ? [file] : []} onRemove={() => setFile(null)} />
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