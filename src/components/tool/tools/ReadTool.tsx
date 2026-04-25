import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, List, Search, ZoomIn, ZoomOut } from "lucide-react";
import { Dropzone } from "../Dropzone";
import { loadPdfJs, readBytes, renderPageToCanvas } from "@/lib/pdf-engine";

type Outline = { title: string; page: number; children: Outline[] };
type Hit = { page: number; snippet: string; index: number };

export default function ReadTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pdf, setPdf] = useState<any>(null);
  const [pageCount, setPageCount] = useState(0);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1.2);
  const [outline, setOutline] = useState<Outline[]>([]);
  const [showSidebar, setShowSidebar] = useState<"outline" | "search" | null>(null);

  // search
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [searching, setSearching] = useState(false);
  const textCache = useRef<Map<number, string>>(new Map());

  // page rendering
  const [pageImg, setPageImg] = useState<string>("");
  const renderToken = useRef(0);

  /* Load PDF and outline */
  useEffect(() => {
    if (!file) { setPdf(null); setPageCount(0); setOutline([]); textCache.current.clear(); return; }
    let cancelled = false;
    (async () => {
      try {
        const bytes = await readBytes(file);
        const doc = await loadPdfJs(bytes);
        if (cancelled) return;
        setPdf(doc); setPageCount(doc.numPages); setPage(1);
        const raw = await doc.getOutline();
        if (raw && raw.length) {
          const conv = async (items: any[]): Promise<Outline[]> => {
            const out: Outline[] = [];
            for (const it of items) {
              let pg = 0;
              try {
                const dest = typeof it.dest === "string" ? await doc.getDestination(it.dest) : it.dest;
                if (dest) {
                  const ref = dest[0];
                  pg = (await doc.getPageIndex(ref)) + 1;
                }
              } catch { /* ignore */ }
              out.push({ title: it.title, page: pg || 1, children: it.items?.length ? await conv(it.items) : [] });
            }
            return out;
          };
          setOutline(await conv(raw));
        } else setOutline([]);
      } catch (e) { console.error(e); }
    })();
    return () => { cancelled = true; };
  }, [file]);

  /* Render current page on demand */
  const renderPage = useCallback(async (n: number, z: number) => {
    if (!pdf) return;
    const tok = ++renderToken.current;
    const c = await renderPageToCanvas(pdf, n, z * 1.5);
    if (tok !== renderToken.current) return;
    setPageImg(c.toDataURL("image/jpeg", 0.9));
  }, [pdf]);
  useEffect(() => { if (pdf) renderPage(page, zoom); }, [pdf, page, zoom, renderPage]);

  /* Search */
  const runSearch = async (q: string) => {
    if (!pdf || !q.trim()) { setHits([]); return; }
    setSearching(true); setHits([]);
    const qLower = q.toLowerCase();
    const found: Hit[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      let text = textCache.current.get(i);
      if (!text) {
        const p = await pdf.getPage(i);
        const tc = await p.getTextContent();
        text = (tc.items as any[]).map((x) => x.str).join(" ");
        textCache.current.set(i, text);
      }
      const lower = text.toLowerCase();
      let from = 0;
      while (true) {
        const idx = lower.indexOf(qLower, from);
        if (idx < 0) break;
        const start = Math.max(0, idx - 30);
        const end = Math.min(text.length, idx + qLower.length + 50);
        found.push({ page: i, snippet: (start ? "…" : "") + text.slice(start, end) + (end < text.length ? "…" : ""), index: idx });
        from = idx + qLower.length;
        if (found.length > 200) break;
      }
      if (found.length > 200) break;
    }
    setHits(found); setSearching(false);
  };

  const flatHits = useMemo(() => hits, [hits]);

  if (!file) return <Dropzone accept="application/pdf,.pdf" onFiles={(f) => setFile(f[0])} />;

  return (
    <div className="bg-canvas">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-surface px-4 py-2">
        <div className="flex items-center gap-1">
          <button onClick={() => setFile(null)} className="text-xs text-muted-foreground hover:text-foreground">← Open another</button>
          <span className="mx-2 text-border">|</span>
          <button onClick={() => setShowSidebar(showSidebar === "outline" ? null : "outline")}
            className={`grid h-8 w-8 place-items-center rounded-md hover:bg-accent ${showSidebar === "outline" ? "bg-accent text-foreground" : "text-muted-foreground"}`}>
            <List className="h-4 w-4" />
          </button>
          <button onClick={() => setShowSidebar(showSidebar === "search" ? null : "search")}
            className={`grid h-8 w-8 place-items-center rounded-md hover:bg-accent ${showSidebar === "search" ? "bg-accent text-foreground" : "text-muted-foreground"}`}>
            <Search className="h-4 w-4" />
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setPage((p) => Math.max(1, p - 1))} className="grid h-8 w-8 place-items-center rounded-md hover:bg-accent"><ChevronLeft className="h-4 w-4" /></button>
          <input type="number" value={page} min={1} max={pageCount}
            onChange={(e) => { const n = +e.target.value; if (n >= 1 && n <= pageCount) setPage(n); }}
            className="w-14 rounded-md border border-input bg-surface px-2 py-1 text-center text-xs" />
          <span className="text-xs text-muted-foreground">/ {pageCount}</span>
          <button onClick={() => setPage((p) => Math.min(pageCount, p + 1))} className="grid h-8 w-8 place-items-center rounded-md hover:bg-accent"><ChevronRight className="h-4 w-4" /></button>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setZoom((z) => Math.max(0.4, z - 0.1))} className="grid h-8 w-8 place-items-center rounded-md hover:bg-accent"><ZoomOut className="h-4 w-4" /></button>
          <span className="text-xs">{Math.round(zoom * 100)}%</span>
          <button onClick={() => setZoom((z) => Math.min(3, z + 0.1))} className="grid h-8 w-8 place-items-center rounded-md hover:bg-accent"><ZoomIn className="h-4 w-4" /></button>
        </div>
      </div>

      <div className="flex max-h-[70vh]">
        {showSidebar && (
          <aside className="w-64 shrink-0 overflow-auto border-r border-border bg-surface scrollbar-thin">
            {showSidebar === "outline" ? (
              <div className="p-3 text-sm">
                <div className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Outline</div>
                {outline.length === 0 ? (
                  <div className="px-1 text-xs text-muted-foreground">No outline in this PDF.</div>
                ) : <OutlineList items={outline} onJump={setPage} />}
              </div>
            ) : (
              <div className="p-3">
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") runSearch(query); }}
                  placeholder="Find in document…"
                  autoFocus
                  className="w-full rounded-md border border-input bg-canvas px-3 py-2 text-sm"
                />
                <button onClick={() => runSearch(query)} disabled={searching}
                  className="mt-2 w-full rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50">
                  {searching ? "Searching…" : "Search"}
                </button>
                <div className="mt-3 space-y-1">
                  {flatHits.length > 0 && <div className="px-1 text-xs text-muted-foreground">{flatHits.length} match{flatHits.length === 1 ? "" : "es"}</div>}
                  {flatHits.map((h, i) => (
                    <button key={i} onClick={() => setPage(h.page)}
                      className="w-full rounded-md p-2 text-left text-xs hover:bg-accent">
                      <div className="text-[10px] font-semibold text-primary">Page {h.page}</div>
                      <div className="text-foreground/80">{h.snippet}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>
        )}

        <div className="flex-1 overflow-auto p-6 scrollbar-thin">
          {pageImg ? (
            <img src={pageImg} alt={`Page ${page}`}
              className="mx-auto block rounded-md bg-white pdf-page-shadow"
              style={{ width: `${zoom * 100}%`, maxWidth: 1400 }} />
          ) : (
            <div className="grid h-64 place-items-center text-sm text-muted-foreground">Rendering…</div>
          )}
        </div>
      </div>
    </div>
  );
}

function OutlineList({ items, onJump, depth = 0 }: { items: Outline[]; onJump: (n: number) => void; depth?: number }) {
  return (
    <ul className="space-y-0.5">
      {items.map((it, i) => (
        <li key={i}>
          <button onClick={() => onJump(it.page)}
            className="block w-full truncate rounded px-2 py-1 text-left text-xs hover:bg-accent"
            style={{ paddingLeft: 8 + depth * 12 }}
            title={it.title}>
            <span className="text-foreground">{it.title}</span>
            <span className="ml-1 text-muted-foreground">· {it.page}</span>
          </button>
          {it.children.length > 0 && <OutlineList items={it.children} onJump={onJump} depth={depth + 1} />}
        </li>
      ))}
    </ul>
  );
}