import { useEffect, useState } from "react";
import { toast } from "sonner";
import { RotateCw } from "lucide-react";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob, expandRanges, parseRanges, readBytes, rotatePages, loadPdfLib } from "@/lib/pdf-engine";

export default function RotateTool() {
  const [file, setFile] = useState<File | null>(null);
  const [angle, setAngle] = useState<90 | 180 | 270>(90);
  const [scope, setScope] = useState<"all" | "ranges">("all");
  const [ranges, setRanges] = useState("");
  const [pageCount, setPageCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  useEffect(() => {
    if (!file) return;
    (async () => {
      const doc = await loadPdfLib(await readBytes(file));
      setPageCount(doc.getPageCount());
      setRanges(`1-${doc.getPageCount()}`);
    })();
  }, [file]);

  const run = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const bytes = await readBytes(file);
      const pages = scope === "all" ? undefined : expandRanges(parseRanges(ranges, pageCount));
      const out = await rotatePages(bytes, angle, pages);
      setResult({ name: file.name.replace(/\.pdf$/i, "") + "-rotated.pdf", bytes: out });
      toast.success("Rotated!");
    } catch (e) { console.error(e); toast.error("Failed to rotate."); }
    finally { setLoading(false); }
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
        <div className="mx-6 mb-4 space-y-5 rounded-2xl border border-border bg-canvas/40 p-5">
          <div>
            <div className="mb-2 text-sm font-medium">Rotation</div>
            <div className="flex gap-2">
              {[90, 180, 270].map((a) => (
                <button
                  key={a}
                  onClick={() => setAngle(a as 90 | 180 | 270)}
                  className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold ${
                    angle === a ? "bg-primary text-primary-foreground" : "bg-surface text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <RotateCw className="h-3.5 w-3.5" style={{ transform: `rotate(${a / 4}deg)` }} />
                  {a}°
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 text-sm font-medium">Apply to</div>
            <div className="flex gap-2">
              {(["all", "ranges"] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setScope(s)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
                    scope === s ? "bg-primary text-primary-foreground" : "bg-surface text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {s === "all" ? "All pages" : "Specific pages"}
                </button>
              ))}
            </div>
            {scope === "ranges" && (
              <input
                value={ranges}
                onChange={(e) => setRanges(e.target.value)}
                placeholder="e.g. 1-3, 5"
                className="mt-3 w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
            )}
          </div>
        </div>
      )}
      <ResultBar
        loading={loading}
        resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run}
        primaryLabel="Rotate"
        disabled={!file}
        onReset={() => { setFile(null); setResult(null); }}
      />
    </div>
  );
}