import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2, ChevronDown, ChevronRight } from "lucide-react";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import {
  downloadBlob,
  mergePdfsWithSelections,
  loadPdfJs,
  renderPageToCanvas,
  readBytes,
} from "@/lib/pdf-engine";

interface FileEntry {
  id: string;
  file: File;
  bytes: Uint8Array | null;
  pageCount: number;
  thumbs: { index: number; dataUrl: string }[];
  selected: Set<number>;
  expanded: boolean;
}

let cid = 0;

export default function MergeTool() {
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);

  // Load thumbs for new entries
  useEffect(() => {
    const pending = entries.filter((e) => !e.bytes);
    if (!pending.length) return;
    let cancel = false;
    (async () => {
      for (const entry of pending) {
        const bytes = await readBytes(entry.file);
        const pdf = await loadPdfJs(bytes);
        const thumbs: { index: number; dataUrl: string }[] = [];
        for (let i = 1; i <= pdf.numPages; i++) {
          if (cancel) return;
          const c = await renderPageToCanvas(pdf, i, 0.35);
          thumbs.push({ index: i, dataUrl: c.toDataURL("image/jpeg", 0.65) });
        }
        if (cancel) return;
        setEntries((prev) =>
          prev.map((e) =>
            e.id === entry.id
              ? {
                  ...e,
                  bytes,
                  pageCount: pdf.numPages,
                  thumbs,
                  selected: new Set(Array.from({ length: pdf.numPages }, (_, k) => k + 1)),
                }
              : e,
          ),
        );
      }
    })();
    return () => {
      cancel = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries.length]);

  const addFiles = (fs: File[]) => {
    setEntries((prev) => [
      ...prev,
      ...fs.map((f) => ({
        id: `f${++cid}`,
        file: f,
        bytes: null,
        pageCount: 0,
        thumbs: [],
        selected: new Set<number>(),
        expanded: false,
      })),
    ]);
    setResult(null);
  };

  const move = (i: number, dir: -1 | 1) => {
    setEntries((prev) => {
      const next = [...prev];
      const j = i + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  };

  const dropOn = (targetIdx: number) => {
    if (!dragId) return;
    setEntries((prev) => {
      const from = prev.findIndex((e) => e.id === dragId);
      if (from < 0 || from === targetIdx) return prev;
      const next = [...prev];
      const [m] = next.splice(from, 1);
      next.splice(targetIdx, 0, m);
      return next;
    });
    setDragId(null);
  };

  const togglePage = (id: string, n: number) => {
    setEntries((prev) =>
      prev.map((e) => {
        if (e.id !== id) return e;
        const sel = new Set(e.selected);
        sel.has(n) ? sel.delete(n) : sel.add(n);
        return { ...e, selected: sel };
      }),
    );
  };

  const setExpanded = (id: string, v: boolean) =>
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, expanded: v } : e)));

  const totalPages = entries.reduce((s, e) => s + e.selected.size, 0);

  const run = async () => {
    if (entries.length < 2) {
      toast.error("Add at least 2 PDFs to merge.");
      return;
    }
    if (entries.some((e) => !e.bytes)) {
      toast.error("Still loading thumbnails — give it a sec.");
      return;
    }
    if (!totalPages) {
      toast.error("Select at least one page.");
      return;
    }
    setLoading(true);
    try {
      const parts = entries.map((e) => ({
        bytes: e.bytes!,
        pages: Array.from(e.selected).sort((a, b) => a - b),
      }));
      const out = await mergePdfsWithSelections(parts);
      setResult({ name: `merged-${entries.length}-files.pdf`, bytes: out });
      toast.success(`Merged ${totalPages} pages from ${entries.length} files`);
    } catch (e) {
      console.error(e);
      toast.error("Could not merge these PDFs.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <Dropzone accept="application/pdf,.pdf" multiple onFiles={addFiles} />
      {entries.length > 0 && (
        <div className="mx-6 mb-4 space-y-3">
          {entries.map((entry, i) => {
            const allSelected =
              entry.pageCount > 0 && entry.selected.size === entry.pageCount;
            return (
              <div
                key={entry.id}
                draggable
                onDragStart={() => setDragId(entry.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => dropOn(i)}
                onDragEnd={() => setDragId(null)}
                className={`overflow-hidden rounded-xl border bg-surface transition-all ${
                  dragId === entry.id ? "border-primary opacity-50" : "border-border"
                }`}
              >
                <div className="flex items-center gap-3 px-3 py-2.5">
                  <GripVertical className="h-4 w-4 cursor-grab text-muted-foreground/60" />
                  <span className="grid h-7 w-7 place-items-center rounded-md bg-accent text-xs font-semibold text-primary">
                    {i + 1}
                  </span>
                  <button
                    onClick={() => setExpanded(entry.id, !entry.expanded)}
                    className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
                    title={entry.expanded ? "Hide pages" : "Show pages"}
                  >
                    {entry.expanded ? (
                      <ChevronDown className="h-4 w-4" />
                    ) : (
                      <ChevronRight className="h-4 w-4" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{entry.file.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {entry.pageCount
                        ? `${entry.selected.size} of ${entry.pageCount} pages`
                        : "loading…"}{" "}
                      · {(entry.file.size / 1024).toFixed(0)} KB
                    </div>
                  </div>
                  <button
                    onClick={() => move(i, -1)}
                    disabled={i === 0}
                    className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => move(i, 1)}
                    disabled={i === entries.length - 1}
                    className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() =>
                      setEntries((prev) => prev.filter((_, j) => j !== i))
                    }
                    className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                {entry.expanded && entry.thumbs.length > 0 && (
                  <div className="border-t border-border bg-canvas/40 p-3">
                    <div className="mb-2 flex gap-3 text-xs">
                      <button
                        onClick={() =>
                          setEntries((prev) =>
                            prev.map((e) =>
                              e.id === entry.id
                                ? {
                                    ...e,
                                    selected: allSelected
                                      ? new Set()
                                      : new Set(
                                          Array.from(
                                            { length: e.pageCount },
                                            (_, k) => k + 1,
                                          ),
                                        ),
                                  }
                                : e,
                            ),
                          )
                        }
                        className="text-primary hover:underline"
                      >
                        {allSelected ? "Deselect all" : "Select all"}
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
                      {entry.thumbs.map((t) => {
                        const on = entry.selected.has(t.index);
                        return (
                          <button
                            key={t.index}
                            onClick={() => togglePage(entry.id, t.index)}
                            className={`relative overflow-hidden rounded-md border-2 bg-white transition ${
                              on
                                ? "border-primary ring-2 ring-primary/30"
                                : "border-border opacity-60 hover:opacity-100"
                            }`}
                          >
                            <img src={t.dataUrl} alt="" className="block h-full w-full" />
                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-1 py-0.5 text-[10px] font-semibold text-white">
                              {t.index}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          <button
            onClick={() => document.getElementById("merge-add-input")?.click()}
            className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:border-primary hover:text-primary"
          >
            <Plus className="h-3.5 w-3.5" /> Add more PDFs
          </button>
          <input
            id="merge-add-input"
            type="file"
            accept="application/pdf,.pdf"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) addFiles(Array.from(e.target.files));
              e.target.value = "";
            }}
          />
        </div>
      )}
      <ResultBar
        loading={loading}
        resultName={result?.name}
        onDownload={() =>
          result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")
        }
        onPrimary={run}
        primaryLabel={`Merge ${totalPages} pages`}
        disabled={entries.length < 2 || !totalPages}
        onReset={() => {
          setEntries([]);
          setResult(null);
        }}
      />
    </div>
  );
}