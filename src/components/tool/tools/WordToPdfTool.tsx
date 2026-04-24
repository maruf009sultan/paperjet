import { useState } from "react";
import { toast } from "sonner";
import mammoth from "mammoth";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob } from "@/lib/pdf-engine";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export default function WordToPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  const run = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const { value: text } = await mammoth.extractRawText({ arrayBuffer });
      const doc = await PDFDocument.create();
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const fontSize = 11;
      const lineHeight = 16;
      const margin = 56;
      const pageW = 595.28; const pageH = 841.89;
      let page = doc.addPage([pageW, pageH]);
      let y = pageH - margin;
      const wrap = (line: string) => {
        const words = line.split(/\s+/);
        const lines: string[] = []; let cur = "";
        for (const w of words) {
          const test = cur ? cur + " " + w : w;
          if (font.widthOfTextAtSize(test, fontSize) > pageW - margin * 2) {
            if (cur) lines.push(cur); cur = w;
          } else cur = test;
        }
        if (cur) lines.push(cur);
        return lines.length ? lines : [""];
      };
      for (const raw of text.split("\n")) {
        for (const line of wrap(raw)) {
          if (y < margin) { page = doc.addPage([pageW, pageH]); y = pageH - margin; }
          page.drawText(line, { x: margin, y, size: fontSize, font, color: rgb(0.1, 0.13, 0.18) });
          y -= lineHeight;
        }
      }
      const bytes = await doc.save();
      setResult({ name: file.name.replace(/\.docx?$/i, "") + ".pdf", bytes });
      toast.success("Converted!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      <Dropzone accept=".docx" onFiles={(f) => { setFile(f[0]); setResult(null); }} files={file ? [file] : []} onRemove={() => setFile(null)} />
      <p className="px-6 pb-3 text-xs text-muted-foreground">Text-only conversion — keeps content, basic flow. Images and complex styles are not preserved.</p>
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