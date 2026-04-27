import { useEffect, useRef, useState } from "react";
import { pdfjsLib } from "@/lib/pdf-worker";
import { useEditor, useEditorActions, uid } from "@/lib/editor-store";
import { RotateCw, Trash2, GripVertical, Plus, FilePlus2, FileUp } from "lucide-react";
import type { PageMeta } from "@/lib/types";
import { blankPageSize, loadAdditionalPdf } from "@/lib/pdf-io";
import { toast } from "sonner";

export function PageTray() {
  const { doc, currentPage, pageRefs } = useEditor();
  const { setPage, replacePages, rotatePage, deletePage, insertPages } = useEditorActions();
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);

  if (!doc) return null;

  const onDrop = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const pages = [...doc.pages];
    const from = pages.findIndex((p) => p.id === dragId);
    const to = pages.findIndex((p) => p.id === targetId);
    const [moved] = pages.splice(from, 1);
    pages.splice(to, 0, moved);
    replacePages(pages);
    setDragId(null);
    setOverId(null);
  };

  const insertBlankAt = (at: number) => {
    const { width, height } = blankPageSize();
    insertPages(at, [
      { id: uid(), sourceId: "blank", originalIndex: 0, rotation: 0, width, height },
    ]);
    setMenuFor(null);
    toast.success("Blank page added");
  };

  const importPdfAt = (at: number) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/pdf,.pdf";
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      try {
        const src = await loadAdditionalPdf(f);
        const newPages: PageMeta[] = src.pages.map((p) => ({
          id: uid(),
          sourceId: src.sourceId,
          originalIndex: p.originalIndex,
          rotation: 0,
          width: p.width,
          height: p.height,
        }));
        insertPages(at, newPages, { id: src.sourceId, bytes: src.bytes });
        toast.success(`Imported ${newPages.length} page${newPages.length === 1 ? "" : "s"}`);
      } catch (e) {
        console.error(e);
        toast.error("Could not import that PDF");
      } finally {
        setMenuFor(null);
      }
    };
    input.click();
  };

  return (
    <aside className="hidden w-56 shrink-0 flex-col border-r border-border bg-canvas/60 backdrop-blur md:flex">
      <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Pages
        </span>
        <span className="text-xs tabular-nums text-muted-foreground">
          {doc.pages.length}
        </span>
      </div>
      <div className="scrollbar-thin flex-1 space-y-3 overflow-y-auto px-3 py-3">
        {doc.pages.map((p, i) => (
          <div key={p.id}>
          <div
            draggable
            onDragStart={() => setDragId(p.id)}
            onDragOver={(e) => {
              e.preventDefault();
              setOverId(p.id);
            }}
            onDrop={() => onDrop(p.id)}
            onDragEnd={() => {
              setDragId(null);
              setOverId(null);
            }}
            onClick={() => {
              setPage(i);
              const el = pageRefs.current[i];
              el?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
            className={`group relative cursor-pointer rounded-xl border transition ${
              currentPage === i
                ? "border-primary shadow-soft"
                : "border-transparent hover:border-border"
            } ${overId === p.id ? "ring-2 ring-primary" : ""}`}
          >
            <Thumb meta={p} />
            <div className="flex items-center justify-between px-2 py-1.5">
              <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
                {i + 1}
                {p.sourceId === "blank" && (
                  <span className="ml-1 rounded bg-muted px-1 py-px text-[9px] uppercase tracking-wide">
                    blank
                  </span>
                )}
                {p.sourceId !== "blank" && p.sourceId !== doc.primarySourceId && (
                  <span className="ml-1 rounded bg-primary/15 px-1 py-px text-[9px] uppercase tracking-wide text-primary">
                    imported
                  </span>
                )}
              </span>
              <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    rotatePage(p.id, 90);
                  }}
                  className="grid h-6 w-6 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                  title="Rotate"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (doc.pages.length === 1) return;
                    deletePage(p.id);
                  }}
                  className="grid h-6 w-6 place-items-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  title="Delete"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
                <GripVertical className="h-3.5 w-3.5 text-muted-foreground/50" />
              </div>
            </div>
          </div>
            {/* Insert separator */}
            <div className="relative my-1 h-2">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuFor(menuFor === p.id ? null : p.id);
                }}
                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 grid h-5 w-5 place-items-center rounded-full border border-border bg-surface text-muted-foreground opacity-0 transition hover:border-primary hover:text-primary group-hover:opacity-100 hover:opacity-100"
                title="Insert page after"
              >
                <Plus className="h-3 w-3" />
              </button>
              {menuFor === p.id && (
                <div className="absolute left-1/2 top-full z-10 mt-1 -translate-x-1/2 rounded-lg border border-border bg-surface p-1 text-xs shadow-floating">
                  <button
                    onClick={() => insertBlankAt(i + 1)}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-muted"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" /> Blank page
                  </button>
                  <button
                    onClick={() => importPdfAt(i + 1)}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-muted"
                  >
                    <FileUp className="h-3.5 w-3.5" /> From PDF…
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
        <div className="pt-1">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => insertBlankAt(doc.pages.length)}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-border px-2 py-2 text-xs text-muted-foreground transition hover:border-primary hover:text-foreground"
            >
              <FilePlus2 className="h-3.5 w-3.5" /> Blank
            </button>
            <button
              onClick={() => importPdfAt(doc.pages.length)}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-border px-2 py-2 text-xs text-muted-foreground transition hover:border-primary hover:text-foreground"
            >
              <FileUp className="h-3.5 w-3.5" /> Import PDF
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}

const thumbCache = new Map<string, string>();

function Thumb({ meta }: { meta: PageMeta }) {
  const { doc } = useEditor();
  const [src, setSrc] = useState<string | null>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  const key = `${meta.id}:${meta.sourceId}:${meta.rotation}`;

  useEffect(() => {
    let cancelled = false;
    if (!doc) return;
    if (meta.sourceId === "blank") {
      // No render needed; the empty white div below acts as the thumbnail.
      setSrc(null);
      return;
    }
    const cached = thumbCache.get(key);
    if (cached) {
      setSrc(cached);
      return;
    }
    (async () => {
      const bytes = doc.sources[meta.sourceId] ?? doc.fileBytes;
      const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
      const page = await pdf.getPage(meta.originalIndex + 1);
      const targetW = 180;
      const viewport = page.getViewport({
        scale: targetW / meta.width,
        rotation: meta.rotation,
      });
      const canvas = document.createElement("canvas");
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({
        canvasContext: canvas.getContext("2d")!,
        viewport,
        canvas,
      }).promise;
      const url = canvas.toDataURL("image/jpeg", 0.7);
      if (cancelled) return;
      thumbCache.set(key, url);
      setSrc(url);
    })();
    return () => {
      cancelled = true;
    };
  }, [doc, key, meta.sourceId, meta.originalIndex, meta.rotation, meta.width]);

  const swap = meta.rotation === 90 || meta.rotation === 270;
  const ratio = swap ? meta.width / meta.height : meta.height / meta.width;

  return (
    <div
      className="relative w-full overflow-hidden rounded-md bg-white pdf-page-shadow"
      style={{ aspectRatio: `1 / ${ratio}` }}
    >
      {meta.sourceId === "blank" ? (
        <div className="grid h-full w-full place-items-center text-[10px] uppercase tracking-wider text-muted-foreground/50">
          blank
        </div>
      ) : src ? (
        <img src={src} alt="" className="block h-full w-full object-cover" />
      ) : (
        <div className="h-full w-full animate-pulse bg-muted" />
      )}
      <canvas ref={ref} className="hidden" />
    </div>
  );
}