import { useState } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob, mergePdfs } from "@/lib/pdf-engine";

export default function MergeTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  const move = (i: number, dir: -1 | 1) => {
    const next = [...files];
    const j = i + dir;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setFiles(next);
  };

  const run = async () => {
    if (files.length < 2) {
      toast.error("Add at least 2 PDFs to merge.");
      return;
    }
    setLoading(true);
    try {
      const bytes = await mergePdfs(files);
      setResult({ name: `merged-${files.length}-files.pdf`, bytes });
      toast.success("Merged!");
    } catch (e) {
      console.error(e);
      toast.error("Could not merge these PDFs.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <Dropzone
        accept="application/pdf,.pdf"
        multiple
        onFiles={(f) => {
          setFiles((prev) => [...prev, ...f]);
          setResult(null);
        }}
      />
      {files.length > 0 && (
        <ul className="mx-6 mb-4 space-y-2">
          {files.map((f, i) => (
            <li
              key={i}
              className="flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-2.5"
            >
              <span className="grid h-7 w-7 place-items-center rounded-md bg-accent text-xs font-semibold text-primary">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{f.name}</div>
                <div className="text-xs text-muted-foreground">{(f.size / 1024).toFixed(0)} KB</div>
              </div>
              <button
                onClick={() => move(i, -1)}
                className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
                aria-label="Move up"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
              <button
                onClick={() => move(i, 1)}
                className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
                aria-label="Move down"
              >
                <ArrowDown className="h-4 w-4" />
              </button>
              <button
                onClick={() => setFiles(files.filter((_, j) => j !== i))}
                className="text-xs text-muted-foreground hover:text-destructive"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <ResultBar
        loading={loading}
        resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run}
        primaryLabel="Merge PDFs"
        disabled={files.length < 2}
        onReset={() => { setFiles([]); setResult(null); }}
      />
    </div>
  );
}