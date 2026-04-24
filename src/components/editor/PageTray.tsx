import { useEffect, useRef, useState } from "react";
import { pdfjsLib } from "@/lib/pdf-worker";
import { useEditor, useEditorActions } from "@/lib/editor-store";
import { RotateCw, Trash2, GripVertical } from "lucide-react";
import type { PageMeta } from "@/lib/types";

export function PageTray() {
  const { doc, currentPage, pageRefs } = useEditor();
  const { setPage, replacePages, rotatePage, deletePage } = useEditorActions();
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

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
          <div
            key={p.id}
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
        ))}
      </div>
    </aside>
  );
}

const thumbCache = new Map<string, string>();

function Thumb({ meta }: { meta: PageMeta }) {
  const { doc } = useEditor();
  const [src, setSrc] = useState<string | null>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  const key = `${meta.id}:${meta.rotation}`;

  useEffect(() => {
    let cancelled = false;
    if (!doc) return;
    const cached = thumbCache.get(key);
    if (cached) {
      setSrc(cached);
      return;
    }
    (async () => {
      const pdf = await pdfjsLib.getDocument({ data: doc.fileBytes.slice(0) }).promise;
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
  }, [doc, key, meta.originalIndex, meta.rotation, meta.width]);

  const swap = meta.rotation === 90 || meta.rotation === 270;
  const ratio = swap ? meta.width / meta.height : meta.height / meta.width;

  return (
    <div
      className="relative w-full overflow-hidden rounded-md bg-white pdf-page-shadow"
      style={{ aspectRatio: `1 / ${ratio}` }}
    >
      {src ? (
        <img src={src} alt="" className="block h-full w-full object-cover" />
      ) : (
        <div className="h-full w-full animate-pulse bg-muted" />
      )}
      <canvas ref={ref} className="hidden" />
    </div>
  );
}