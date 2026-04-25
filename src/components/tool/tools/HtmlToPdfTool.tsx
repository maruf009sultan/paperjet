import { useState } from "react";
import { toast } from "sonner";
import html2canvas from "html2canvas";
import { PDFDocument } from "pdf-lib";
import { ResultBar } from "../ResultBar";
import { downloadBlob } from "@/lib/pdf-engine";
import { Code2, Eye, Globe } from "lucide-react";

const SAMPLE = `<h1>Quarterly report</h1>
<p>This is <strong>real HTML</strong> rendered with full CSS — headings, <em>italics</em>, lists, images, tables, the lot.</p>
<ul>
  <li>Revenue grew 24%</li>
  <li>New users: 12,400</li>
  <li>Churn down to 2.1%</li>
</ul>
<table border="1" cellpadding="6" style="border-collapse:collapse;width:100%;margin-top:12px">
  <thead style="background:#f1f5f9"><tr><th>Q</th><th>Revenue</th><th>Growth</th></tr></thead>
  <tbody>
    <tr><td>Q1</td><td>$1.2M</td><td>+12%</td></tr>
    <tr><td>Q2</td><td>$1.5M</td><td>+24%</td></tr>
  </tbody>
</table>`;

type Mode = "html" | "url";

export default function HtmlToPdfTool() {
  const [mode, setMode] = useState<Mode>("html");
  const [html, setHtml] = useState(SAMPLE);
  const [url, setUrl] = useState("");
  const [pageSize, setPageSize] = useState<"a4" | "letter">("a4");
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("portrait");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  const sizes: Record<string, [number, number]> = {
    a4: [595.28, 841.89],
    letter: [612, 792],
  };

  const run = async () => {
    setLoading(true);
    try {
      let source = html;
      if (mode === "url") {
        if (!url.trim()) { toast.error("Enter a URL."); setLoading(false); return; }
        try {
          const res = await fetch(url, { mode: "cors" });
          source = await res.text();
        } catch {
          toast.error("Can't fetch this URL (CORS). Paste the HTML directly instead.");
          setLoading(false);
          return;
        }
      }

      // Render the HTML inside a hidden iframe-sized container so html2canvas can rasterise it.
      const host = document.createElement("div");
      host.style.cssText = "position:fixed;left:-99999px;top:0;width:794px;background:#fff;padding:32px;box-sizing:border-box;font-family:Inter,system-ui,sans-serif;color:#0f172a;line-height:1.55;";
      host.innerHTML = source;
      document.body.appendChild(host);
      // Allow images to load
      await Promise.all(
        Array.from(host.querySelectorAll("img")).map(
          (img) => img.complete ? Promise.resolve() :
            new Promise<void>((r) => { img.onload = img.onerror = () => r(); }),
        ),
      );
      const canvas = await html2canvas(host, { scale: 2, useCORS: true, backgroundColor: "#ffffff", logging: false });
      document.body.removeChild(host);

      const [pw, ph] = orientation === "landscape" ? [sizes[pageSize][1], sizes[pageSize][0]] : sizes[pageSize];
      const margin = 24;
      const innerW = pw - margin * 2;
      const pxPerPt = canvas.width / innerW;
      const innerH = ph - margin * 2;
      const sliceHeightPx = Math.floor(innerH * pxPerPt);

      const doc = await PDFDocument.create();
      let yOffset = 0;
      while (yOffset < canvas.height) {
        const sliceH = Math.min(sliceHeightPx, canvas.height - yOffset);
        const slice = document.createElement("canvas");
        slice.width = canvas.width;
        slice.height = sliceH;
        const ctx = slice.getContext("2d")!;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, slice.width, slice.height);
        ctx.drawImage(canvas, 0, yOffset, canvas.width, sliceH, 0, 0, canvas.width, sliceH);
        const dataUrl = slice.toDataURL("image/jpeg", 0.92);
        const u = Uint8Array.from(atob(dataUrl.split(",")[1]), (c) => c.charCodeAt(0));
        const img = await doc.embedJpg(u);
        const page = doc.addPage([pw, ph]);
        const drawW = innerW;
        const drawH = sliceH / pxPerPt;
        page.drawImage(img, { x: margin, y: ph - margin - drawH, width: drawW, height: drawH });
        yOffset += sliceH;
      }

      const bytes = await doc.save();
      setResult({ name: "page.pdf", bytes });
      toast.success("Converted!");
    } catch (e) {
      console.error(e); toast.error("Failed to render. Check your HTML.");
    } finally { setLoading(false); }
  };

  return (
    <div>
      <div className="p-6 space-y-4">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setMode("html")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${mode === "html" ? "bg-gradient-primary text-primary-foreground" : "bg-surface border border-border text-muted-foreground hover:text-foreground"}`}
          ><Code2 className="h-3.5 w-3.5" /> Paste HTML</button>
          <button
            onClick={() => setMode("url")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${mode === "url" ? "bg-gradient-primary text-primary-foreground" : "bg-surface border border-border text-muted-foreground hover:text-foreground"}`}
          ><Globe className="h-3.5 w-3.5" /> From URL</button>
        </div>

        {mode === "html" ? (
          <div className="grid gap-3 lg:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-medium">HTML source</label>
              <textarea
                value={html}
                onChange={(e) => { setHtml(e.target.value); setResult(null); }}
                rows={14}
                className="w-full rounded-xl border border-input bg-surface p-3 font-mono text-xs focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-2 flex items-center gap-1.5 text-sm font-medium"><Eye className="h-4 w-4" /> Live preview</label>
              <div
                className="h-[336px] overflow-auto rounded-xl border border-border bg-white p-4 text-sm text-[#0f172a]"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            </div>
          </div>
        ) : (
          <div>
            <label className="mb-2 block text-sm font-medium">URL</label>
            <input
              type="url" value={url} placeholder="https://example.com/article"
              onChange={(e) => setUrl(e.target.value)}
              className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
            <p className="mt-2 text-xs text-muted-foreground">Only works for sites that allow CORS. For everything else, copy the page HTML and paste it.</p>
          </div>
        )}

        <div className="flex flex-wrap gap-3 text-sm">
          <label className="flex items-center gap-2">
            <span className="text-muted-foreground">Page size</span>
            <select value={pageSize} onChange={(e) => setPageSize(e.target.value as any)} className="rounded-lg border border-input bg-surface px-2 py-1.5">
              <option value="a4">A4</option><option value="letter">Letter</option>
            </select>
          </label>
          <label className="flex items-center gap-2">
            <span className="text-muted-foreground">Orientation</span>
            <select value={orientation} onChange={(e) => setOrientation(e.target.value as any)} className="rounded-lg border border-input bg-surface px-2 py-1.5">
              <option value="portrait">Portrait</option><option value="landscape">Landscape</option>
            </select>
          </label>
        </div>
      </div>
      <ResultBar
        loading={loading} resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run} primaryLabel="Convert to PDF"
        disabled={mode === "html" ? !html.trim() : !url.trim()}
      />
    </div>
  );
}