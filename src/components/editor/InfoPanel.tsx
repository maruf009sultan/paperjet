import { useEffect, useMemo, useState } from "react";
import { useEditor, useEditorActions } from "@/lib/editor-store";
import { pdfjsLib } from "@/lib/pdf-worker";
import { MessageSquare, ListTree, Trash2, X } from "lucide-react";
import type { NoteAnnotation } from "@/lib/types";

type Tab = "notes" | "outline";

interface OutlineItem {
  title: string;
  pageIndex: number | null;
  children: OutlineItem[];
}

export function InfoPanel() {
  const { doc, pageRefs } = useEditor();
  const { setPage, select, remove } = useEditorActions();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("notes");
  const [outline, setOutline] = useState<OutlineItem[] | null>(null);
  const [outlineLoading, setOutlineLoading] = useState(false);

  useEffect(() => {
    const onToggle = () => setOpen((o) => !o);
    window.addEventListener("editor:toggle-panel", onToggle as any);
    return () => window.removeEventListener("editor:toggle-panel", onToggle as any);
  }, []);

  const notes = useMemo(
    () => (doc?.annotations.filter((a) => a.type === "note") as NoteAnnotation[]) || [],
    [doc],
  );

  // Lazy-load outline when tab opens
  useEffect(() => {
    if (!open || tab !== "outline" || outline !== null || !doc) return;
    let cancelled = false;
    (async () => {
      setOutlineLoading(true);
      try {
        const bytes = doc.sources[doc.primarySourceId] ?? doc.fileBytes;
        const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
        const raw = await pdf.getOutline();
        const map = async (items: any[]): Promise<OutlineItem[]> => {
          if (!items) return [];
          return Promise.all(
            items.map(async (it) => {
              let pageIndex: number | null = null;
              try {
                const dest =
                  typeof it.dest === "string" ? await pdf.getDestination(it.dest) : it.dest;
                if (dest) {
                  const ref = dest[0];
                  pageIndex = await pdf.getPageIndex(ref);
                }
              } catch {
                /* ignore */
              }
              return {
                title: it.title,
                pageIndex,
                children: await map(it.items || []),
              };
            }),
          );
        };
        const tree = await map(raw || []);
        if (!cancelled) setOutline(tree);
      } catch {
        if (!cancelled) setOutline([]);
      } finally {
        if (!cancelled) setOutlineLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, tab, outline, doc]);

  const jumpToPage = (idx: number) => {
    const el = pageRefs.current[idx];
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    setPage(idx);
  };

  const jumpToNote = (n: NoteAnnotation) => {
    jumpToPage(n.pageIndex);
    select(n.id);
  };

  if (!doc || !open) return null;

  return (
    <aside className="flex w-72 shrink-0 flex-col border-l border-border bg-surface/80 backdrop-blur">
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <div className="flex gap-1">
          <TabBtn active={tab === "notes"} onClick={() => setTab("notes")}>
            <MessageSquare className="h-3.5 w-3.5" />
            Notes
            <span className="rounded bg-muted px-1.5 py-px text-[10px] tabular-nums">
              {notes.length}
            </span>
          </TabBtn>
          <TabBtn active={tab === "outline"} onClick={() => setTab("outline")}>
            <ListTree className="h-3.5 w-3.5" />
            Outline
          </TabBtn>
        </div>
        <button
          onClick={() => setOpen(false)}
          className="grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          title="Close"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="scrollbar-thin flex-1 overflow-y-auto p-2">
        {tab === "notes" && (
          <>
            {notes.length === 0 && (
              <div className="px-3 py-8 text-center text-xs text-muted-foreground">
                No notes yet. Pick the <span className="font-semibold">Note</span> tool and click on
                a page to drop one.
              </div>
            )}
            <ul className="space-y-1.5">
              {notes.map((n) => (
                <li key={n.id}>
                  <div className="group relative rounded-lg border border-border bg-background p-2.5 hover:border-primary/60 transition">
                    <button
                      onClick={() => jumpToNote(n)}
                      className="block w-full text-left"
                    >
                      <div className="mb-1 flex items-center justify-between">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Page {n.pageIndex + 1}
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          {timeAgo(n.createdAt)}
                        </span>
                      </div>
                      <p className="line-clamp-3 text-xs text-foreground">
                        {n.body || <span className="italic text-muted-foreground">Empty note</span>}
                      </p>
                    </button>
                    <button
                      onClick={() => remove(n.id)}
                      className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded text-muted-foreground opacity-0 transition group-hover:opacity-100 hover:bg-destructive/10 hover:text-destructive"
                      title="Delete note"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        {tab === "outline" && (
          <>
            {outlineLoading && (
              <div className="px-3 py-8 text-center text-xs text-muted-foreground">Loading…</div>
            )}
            {!outlineLoading && outline && outline.length === 0 && (
              <div className="px-3 py-8 text-center text-xs text-muted-foreground">
                This PDF has no bookmarks.
              </div>
            )}
            {!outlineLoading && outline && outline.length > 0 && (
              <OutlineList items={outline} onJump={jumpToPage} depth={0} />
            )}
          </>
        )}
      </div>
    </aside>
  );
}

function OutlineList({
  items,
  onJump,
  depth,
}: {
  items: OutlineItem[];
  onJump: (i: number) => void;
  depth: number;
}) {
  return (
    <ul className="space-y-0.5">
      {items.map((it, i) => (
        <li key={i}>
          <button
            onClick={() => it.pageIndex !== null && onJump(it.pageIndex)}
            disabled={it.pageIndex === null}
            className="block w-full truncate rounded px-2 py-1 text-left text-xs text-foreground hover:bg-muted disabled:opacity-50"
            style={{ paddingLeft: `${8 + depth * 12}px` }}
            title={it.title}
          >
            {it.title}
            {it.pageIndex !== null && (
              <span className="ml-1 text-[10px] text-muted-foreground">p{it.pageIndex + 1}</span>
            )}
          </button>
          {it.children.length > 0 && (
            <OutlineList items={it.children} onJump={onJump} depth={depth + 1} />
          )}
        </li>
      ))}
    </ul>
  );
}

function TabBtn({
  children,
  active,
  onClick,
}: {
  children: React.ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition ${
        active
          ? "bg-accent text-foreground"
          : "text-muted-foreground hover:bg-muted hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

function timeAgo(ts: number) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}