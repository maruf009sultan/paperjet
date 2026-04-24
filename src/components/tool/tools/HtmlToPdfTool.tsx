import { useState } from "react";
import { toast } from "sonner";
import { ResultBar } from "../ResultBar";
import { downloadBlob } from "@/lib/pdf-engine";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

function htmlToText(html: string) {
  const tmp = document.createElement("div");
  tmp.innerHTML = html;
  return tmp.innerText.replace(/\n{3,}/g, "\n\n");
}

export default function HtmlToPdfTool() {
  const [html, setHtml] = useState("<h1>Hello</h1><p>Paste any HTML here…</p>");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  const run = async () => {
    setLoading(true);
    try {
      const text = htmlToText(html);
      const doc = await PDFDocument.create();
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const size = 11; const margin = 56;
      const pageW = 595.28; const pageH = 841.89;
      let page = doc.addPage([pageW, pageH]);
      let y = pageH - margin;
      const wrap = (line: string) => {
        const words = line.split(/\s+/); const lines: string[] = []; let cur = "";
        for (const w of words) {
          const t = cur ? cur + " " + w : w;
          if (font.widthOfTextAtSize(t, size) > pageW - margin * 2) { if (cur) lines.push(cur); cur = w; } else cur = t;
        }
        if (cur) lines.push(cur);
        return lines.length ? lines : [""];
      };
      for (const raw of text.split("\n")) {
        for (const line of wrap(raw)) {
          if (y < margin) { page = doc.addPage([pageW, pageH]); y = pageH - margin; }
          page.drawText(line, { x: margin, y, size, font, color: rgb(0.1, 0.13, 0.18) });
          y -= 16;
        }
      }
      const bytes = await doc.save();
      setResult({ name: "page.pdf", bytes });
      toast.success("Converted!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      <div className="p-6">
        <label className="mb-2 block text-sm font-medium">HTML source</label>
        <textarea
          value={html}
          onChange={(e) => { setHtml(e.target.value); setResult(null); }}
          rows={12}
          className="w-full rounded-xl border border-input bg-surface p-3 font-mono text-xs focus:border-primary focus:outline-none"
        />
      </div>
      <ResultBar
        loading={loading} resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run} primaryLabel="Convert to PDF"
        disabled={!html.trim()}
      />
    </div>
  );
}