import { useState } from "react";
import { toast } from "sonner";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob, imagesToPdf } from "@/lib/pdf-engine";

export default function ImagesToPdfTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [pageSize, setPageSize] = useState<"fit" | "a4" | "letter">("fit");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  const run = async () => {
    if (!files.length) return;
    setLoading(true);
    try {
      const out = await imagesToPdf(files, { pageSize, margin: pageSize === "fit" ? 0 : 24 });
      setResult({ name: "images.pdf", bytes: out });
      toast.success("PDF created!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      <Dropzone
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        multiple
        onFiles={(f) => setFiles((prev) => [...prev, ...f])}
        files={files}
        onRemove={(i) => setFiles(files.filter((_, j) => j !== i))}
      />
      {files.length > 0 && (
        <div className="mx-6 mb-4 rounded-2xl border border-border bg-canvas/40 p-5">
          <div className="mb-2 text-sm font-medium">Page size</div>
          <div className="flex gap-2">
            {(["fit", "a4", "letter"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setPageSize(s)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold uppercase ${
                  pageSize === s ? "bg-primary text-primary-foreground" : "bg-surface text-muted-foreground hover:text-foreground"
                }`}
              >{s === "fit" ? "Fit image" : s}</button>
            ))}
          </div>
        </div>
      )}
      <ResultBar
        loading={loading} resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run} primaryLabel="Create PDF"
        disabled={!files.length}
        onReset={() => { setFiles([]); setResult(null); }}
      />
    </div>
  );
}