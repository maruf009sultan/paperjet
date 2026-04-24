import { useEffect, useState } from "react";
import { toast } from "sonner";
import JSZip from "jszip";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob, expandRanges, extractPages, parseRanges, readBytes, loadPdfLib } from "@/lib/pdf-engine";

export default function SplitTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [ranges, setRanges] = useState("");
  const [mode, setMode] = useState<"ranges" | "every">("ranges");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; data: Blob; mime: string } | null>(null);

  useEffect(() => {
    if (!file) { setPageCount(0); return; }
    (async () => {
      const bytes = await readBytes(file);
      const doc = await loadPdfLib(bytes);
      setPageCount(doc.getPageCount());
      setRanges(`1-${doc.getPageCount()}`);
    })();
  }, [file]);

  const run = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const bytes = await readBytes(file);
      const base = file.name.replace(/\.pdf$/i, "");
      if (mode === "every") {
        const zip = new JSZip();
        for (let n = 1; n <= pageCount; n++) {
          const out = await extractPages(bytes, [n]);
          zip.file(`${base}-page-${n}.pdf`, out);
        }
        const blob = await zip.generateAsync({ type: "blob" });
        setResult({ name: `${base}-pages.zip`, data: blob, mime: "application/zip" });
      } else {
        const parsed = parseRanges(ranges, pageCount);
        const pages = expandRanges(parsed);
        if (!pages.length) throw new Error("Invalid range");
        const out = await extractPages(bytes, pages);
        const blob = new Blob([out as BlobPart], { type: "application/pdf" });
        setResult({ name: `${base}-split.pdf`, data: blob, mime: "application/pdf" });
      }
      toast.success("Done!");
    } catch (e) {
      console.error(e);
      toast.error("Could not split this PDF.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <Dropzone
        accept="application/pdf,.pdf"
        onFiles={(f) => { setFile(f[0]); setResult(null); }}
        files={file ? [file] : []}
        onRemove={() => setFile(null)}
      />
      {file && (
        <div className="mx-6 mb-4 space-y-4 rounded-2xl border border-border bg-canvas/40 p-5">
          <div className="flex gap-2">
            {(["ranges", "every"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                  mode === m ? "bg-primary text-primary-foreground" : "bg-surface text-muted-foreground hover:text-foreground"
                }`}
              >
                {m === "ranges" ? "Custom range" : "Every page → separate PDF"}
              </button>
            ))}
          </div>
          {mode === "ranges" && (
            <div>
              <label className="mb-1 block text-sm font-medium">
                Pages to keep <span className="text-muted-foreground">(of {pageCount})</span>
              </label>
              <input
                value={ranges}
                onChange={(e) => setRanges(e.target.value)}
                placeholder="e.g. 1-3, 5, 8-10"
                className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
            </div>
          )}
        </div>
      )}
      <ResultBar
        loading={loading}
        resultName={result?.name}
        onDownload={() => result && downloadBlob(result.data, result.name, result.mime)}
        onPrimary={run}
        primaryLabel="Split"
        disabled={!file}
        onReset={() => { setFile(null); setResult(null); }}
      />
    </div>
  );
}