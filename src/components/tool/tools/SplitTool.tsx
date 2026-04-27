import { useEffect, useState } from "react";
import { toast } from "sonner";
import JSZip from "jszip";
import { Plus, Trash2 } from "lucide-react";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { usePageThumbs } from "../PageGrid";
import {
  downloadBlob,
  loadPdfLib,
  parseRanges,
  readBytes,
  splitByRanges,
  splitEveryN,
  extractPages,
} from "@/lib/pdf-engine";
import type { PageRange } from "@/lib/pdf-engine";

type Mode = "ranges" | "fixed" | "every";

export default function SplitTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [mode, setMode] = useState<Mode>("ranges");
  const [ranges, setRanges] = useState<PageRange[]>([{ from: 1, to: 1 }]);
  const [chunkSize, setChunkSize] = useState(1);
  const [mergeRanges, setMergeRanges] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; data: Blob; mime: string } | null>(null);
  const { thumbs, loading: thumbing } = usePageThumbs(bytes);

  useEffect(() => {
    if (!file) {
      setBytes(null);
      setPageCount(0);
      return;
    }
    (async () => {
      const b = await readBytes(file);
      setBytes(b);
      const doc = await loadPdfLib(b);
      const n = doc.getPageCount();
      setPageCount(n);
      setRanges([{ from: 1, to: Math.min(n, 1) }]);
      setChunkSize(Math.max(1, Math.floor(n / 2)));
    })();
  }, [file]);

  const updateRange = (i: number, patch: Partial<PageRange>) => {
    setRanges((prev) =>
      prev.map((r, j) => {
        if (j !== i) return r;
        const next = { ...r, ...patch };
        next.from = Math.max(1, Math.min(pageCount, next.from));
        next.to = Math.max(next.from, Math.min(pageCount, next.to));
        return next;
      }),
    );
  };

  const addRange = () => {
    const last = ranges[ranges.length - 1];
    const start = Math.min(pageCount, (last?.to ?? 0) + 1);
    setRanges([...ranges, { from: start, to: start }]);
  };

  const removeRange = (i: number) =>
    setRanges((prev) => (prev.length > 1 ? prev.filter((_, j) => j !== i) : prev));

  const totalSelected = (() => {
    if (mode === "every") return pageCount;
    if (mode === "fixed") return pageCount;
    const set = new Set<number>();
    for (const r of ranges) for (let n = r.from; n <= r.to; n++) set.add(n);
    return set.size;
  })();

  const run = async () => {
    if (!file || !bytes) return;
    setLoading(true);
    try {
      const base = file.name.replace(/\.pdf$/i, "");
      let chunks: { name: string; bytes: Uint8Array }[] = [];
      if (mode === "every") {
        chunks = await splitEveryN(bytes, 1);
        chunks = chunks.map((c) => ({ ...c, name: `${base}-${c.name}` }));
      } else if (mode === "fixed") {
        const n = Math.max(1, Math.min(pageCount, chunkSize));
        chunks = await splitEveryN(bytes, n);
        chunks = chunks.map((c) => ({ ...c, name: `${base}-${c.name}` }));
      } else {
        // ranges
        if (mergeRanges) {
          const set = new Set<number>();
          for (const r of ranges) for (let n = r.from; n <= r.to; n++) set.add(n);
          const list = Array.from(set).sort((a, b) => a - b);
          if (!list.length) throw new Error("Pick at least one page.");
          const out = await extractPages(bytes, list);
          chunks = [{ name: `${base}-extracted.pdf`, bytes: out }];
        } else {
          const valid = ranges.filter((r) => r.from <= r.to);
          if (!valid.length) throw new Error("Add a valid range.");
          const parts = await splitByRanges(bytes, valid);
          chunks = parts.map((c) => ({ name: `${base}-${c.name}`, bytes: c.bytes }));
        }
      }

      if (chunks.length === 1) {
        const blob = new Blob([chunks[0].bytes as BlobPart], { type: "application/pdf" });
        setResult({ name: chunks[0].name, data: blob, mime: "application/pdf" });
      } else {
        const zip = new JSZip();
        for (const c of chunks) zip.file(c.name, c.bytes);
        const blob = await zip.generateAsync({ type: "blob" });
        setResult({
          name: `${base}-split-${chunks.length}-files.zip`,
          data: blob,
          mime: "application/zip",
        });
      }
      toast.success(`Split into ${chunks.length} file${chunks.length === 1 ? "" : "s"}`);
    } catch (e: any) {
      console.error(e);
      toast.error(e?.message || "Could not split this PDF.");
    } finally {
      setLoading(false);
    }
  };

  const rangeColor = (n: number) => {
    if (mode !== "ranges") return null;
    const idx = ranges.findIndex((r) => n >= r.from && n <= r.to);
    return idx >= 0 ? RANGE_COLORS[idx % RANGE_COLORS.length] : null;
  };

  return (
    <div>
      {!file && (
        <Dropzone
          accept="application/pdf,.pdf"
          onFiles={(f) => {
            setFile(f[0]);
            setResult(null);
          }}
        />
      )}
      {file && (
        <div className="space-y-5 p-6">
          <div className="rounded-2xl border border-border bg-canvas/40 p-5">
            <div className="mb-4 flex flex-wrap gap-2">
              {([
                ["ranges", "Custom ranges"],
                ["fixed", "Fixed size"],
                ["every", "Every page"],
              ] as [Mode, string][]).map(([m, label]) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                    mode === m
                      ? "bg-primary text-primary-foreground"
                      : "bg-surface text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {mode === "ranges" && (
              <div className="space-y-3">
                <div className="text-xs text-muted-foreground">
                  Each range becomes a separate PDF. Document has {pageCount} pages.
                </div>
                {ranges.map((r, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-2">
                    <span
                      className="grid h-7 w-7 place-items-center rounded-md text-xs font-bold text-white"
                      style={{ background: RANGE_COLORS[i % RANGE_COLORS.length] }}
                    >
                      {i + 1}
                    </span>
                    <span className="text-sm text-muted-foreground">From</span>
                    <input
                      type="number"
                      min={1}
                      max={pageCount}
                      value={r.from}
                      onChange={(e) => updateRange(i, { from: Number(e.target.value) || 1 })}
                      className="w-20 rounded-lg border border-input bg-surface px-2 py-1.5 text-sm focus:border-primary focus:outline-none"
                    />
                    <span className="text-sm text-muted-foreground">to</span>
                    <input
                      type="number"
                      min={1}
                      max={pageCount}
                      value={r.to}
                      onChange={(e) => updateRange(i, { to: Number(e.target.value) || 1 })}
                      className="w-20 rounded-lg border border-input bg-surface px-2 py-1.5 text-sm focus:border-primary focus:outline-none"
                    />
                    <span className="text-xs text-muted-foreground">
                      ({Math.max(0, r.to - r.from + 1)} pages)
                    </span>
                    {ranges.length > 1 && (
                      <button
                        onClick={() => removeRange(i)}
                        className="ml-auto grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    onClick={addRange}
                    className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:border-primary hover:text-primary"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add range
                  </button>
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={mergeRanges}
                      onChange={(e) => setMergeRanges(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[hsl(var(--primary))]"
                    />
                    Merge all ranges into one PDF
                  </label>
                </div>
              </div>
            )}

            {mode === "fixed" && (
              <div className="flex items-center gap-3">
                <span className="text-sm">Pages per file:</span>
                <input
                  type="number"
                  min={1}
                  max={pageCount}
                  value={chunkSize}
                  onChange={(e) => setChunkSize(Math.max(1, Number(e.target.value) || 1))}
                  className="w-24 rounded-lg border border-input bg-surface px-3 py-1.5 text-sm focus:border-primary focus:outline-none"
                />
                <span className="text-xs text-muted-foreground">
                  → {Math.ceil(pageCount / Math.max(1, chunkSize))} output files
                </span>
              </div>
            )}

            {mode === "every" && (
              <div className="text-sm text-muted-foreground">
                Every page becomes its own PDF — {pageCount} files in a zip.
              </div>
            )}
          </div>

          {thumbing ? (
            <div className="py-12 text-center text-sm text-muted-foreground">Rendering pages…</div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {thumbs.map((t) => {
                const color = rangeColor(t.index);
                return (
                  <div
                    key={t.index}
                    className="relative overflow-hidden rounded-xl border-2 bg-white"
                    style={{ borderColor: color ?? "hsl(var(--border))" }}
                  >
                    <img src={t.dataUrl} alt={`Page ${t.index}`} className="block h-full w-full" />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2 py-1 text-[11px] font-semibold text-white">
                      Page {t.index}
                    </div>
                    {color && (
                      <span
                        className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full text-[10px] font-bold text-white"
                        style={{ background: color }}
                      >
                        {ranges.findIndex((r) => t.index >= r.from && t.index <= r.to) + 1}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      <ResultBar
        loading={loading}
        resultName={result?.name}
        onDownload={() => result && downloadBlob(result.data, result.name, result.mime)}
        onPrimary={run}
        primaryLabel={`Split (${totalSelected} pages)`}
        disabled={!file}
        onReset={() => {
          setFile(null);
          setBytes(null);
          setResult(null);
          setRanges([{ from: 1, to: 1 }]);
        }}
      />
    </div>
  );
}

const RANGE_COLORS = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
  "#ef4444",
  "#0ea5e9",
  "#22c55e",
];