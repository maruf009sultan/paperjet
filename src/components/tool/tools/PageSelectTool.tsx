import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { PageGrid, usePageThumbs } from "../PageGrid";
import { deletePages, downloadBlob, extractPages, readBytes } from "@/lib/pdf-engine";

export default function PageSelectTool({ mode }: { mode: "delete" | "extract" }) {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const { thumbs, loading: thumbing } = usePageThumbs(bytes);

  useEffect(() => {
    if (!file) { setBytes(null); return; }
    readBytes(file).then(setBytes);
  }, [file]);

  const toggle = (n: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(n) ? next.delete(n) : next.add(n);
      return next;
    });
  };

  const run = async () => {
    if (!file || !bytes) return;
    if (!selected.size) {
      toast.error("Select at least one page.");
      return;
    }
    setLoading(true);
    try {
      const pages = Array.from(selected).sort((a, b) => a - b);
      const out = mode === "delete" ? await deletePages(bytes, pages) : await extractPages(bytes, pages);
      const base = file.name.replace(/\.pdf$/i, "");
      setResult({
        name: `${base}-${mode === "delete" ? "deleted" : "extracted"}.pdf`,
        bytes: out,
      });
      toast.success("Done!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  const help = mode === "delete"
    ? "Click pages to remove. Selected pages will be deleted."
    : "Click pages to keep. Selected pages will be saved to a new PDF.";

  return (
    <div>
      {!file && <Dropzone accept="application/pdf,.pdf" onFiles={(f) => setFile(f[0])} />}
      {file && (
        <>
          <div className="border-b border-border bg-canvas/40 px-6 py-3 text-sm text-muted-foreground">
            {help} · <strong className="text-foreground">{selected.size}</strong> selected
            <button
              onClick={() => setSelected(new Set(thumbs.map((t) => t.index)))}
              className="ml-3 text-xs text-primary hover:underline"
            >Select all</button>
            <button
              onClick={() => setSelected(new Set())}
              className="ml-2 text-xs text-primary hover:underline"
            >Clear</button>
          </div>
          <PageGrid thumbs={thumbs} selected={selected} onToggle={toggle} loading={thumbing} />
        </>
      )}
      <ResultBar
        loading={loading}
        resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run}
        primaryLabel={mode === "delete" ? "Delete pages" : "Extract pages"}
        disabled={!file || !selected.size}
        onReset={() => { setFile(null); setBytes(null); setSelected(new Set()); setResult(null); }}
      />
    </div>
  );
}