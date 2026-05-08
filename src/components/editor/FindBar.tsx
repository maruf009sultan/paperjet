import { useEffect, useMemo, useRef, useState } from "react";
import { Search, X, Loader2, ChevronUp, ChevronDown } from "lucide-react";
import { useEditor, useEditorActions } from "@/lib/editor-store";
import { pdfjsLib } from "@/lib/pdf-worker";

interface Match {
  pageIndex: number;
  snippet: string;
  start: number;
}

export function FindBar() {
  const { doc, pageRefs } = useEditor();
  const { setPage } = useEditorActions();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Match[]>([]);
  const [active, setActive] = useState(0);
  const [searching, setSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const pageTextCache = useRef<Map<string, string[]>>(new Map());

  // Open via Cmd/Ctrl+F or external event
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") {
        if (!doc) return;
        e.preventDefault();
        setOpen(true);
        setTimeout(() => inputRef.current?.focus(), 30);
      }
      if (e.key === "Escape" && open) {
        setOpen(false);
      }
    };
    const onOpen = () => {
      if (!doc) return;
      setOpen(true);
      setTimeout(() => inputRef.current?.focus(), 30);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("editor:open-find", onOpen as EventListener);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("editor:open-find", onOpen as EventListener);
    };
  }, [doc, open]);

  // Reset cache when doc changes
  useEffect(() => {
    pageTextCache.current.clear();
    setMatches([]);
    setQuery("");
  }, [doc?.fileName, doc?.primarySourceId]);

  const docKey = doc?.primarySourceId ?? "";

  // Search across pages with debounce
  useEffect(() => {
    if (!doc || !open) return;
    const q = query.trim();
    if (q.length < 2) {
      setMatches([]);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const handle = setTimeout(async () => {
      const found: Match[] = [];
      // Group pages by source so we open each pdf once
      const bySource: Record<string, { idx: number; orig: number }[]> = {};
      doc.pages.forEach((p, idx) => {
        if (p.sourceId === "blank") return;
        (bySource[p.sourceId] ||= []).push({ idx, orig: p.originalIndex });
      });
      for (const sourceId of Object.keys(bySource)) {
        if (cancelled) return;
        let cached = pageTextCache.current.get(`${docKey}:${sourceId}`);
        if (!cached) {
          cached = [];
          const bytes = doc.sources[sourceId];
          if (!bytes) continue;
          const pdf = await pdfjsLib.getDocument({ data: bytes.slice(0) }).promise;
          for (let i = 0; i < pdf.numPages; i++) {
            const page = await pdf.getPage(i + 1);
            const tc = await page.getTextContent();
            const text = tc.items.map((it: any) => it.str).join(" ");
            cached.push(text);
          }
          pageTextCache.current.set(`${docKey}:${sourceId}`, cached);
        }
        for (const { idx, orig } of bySource[sourceId]) {
          const text = cached[orig] || "";
          const lower = text.toLowerCase();
          const ql = q.toLowerCase();
          let from = 0;
          while (from < text.length) {
            const at = lower.indexOf(ql, from);
            if (at === -1) break;
            const s = Math.max(0, at - 30);
            const e = Math.min(text.length, at + q.length + 40);
            found.push({
              pageIndex: idx,
              snippet: (s > 0 ? "…" : "") + text.slice(s, e) + (e < text.length ? "…" : ""),
              start: at,
            });
            from = at + q.length;
            if (found.length > 200) break;
          }
          if (found.length > 200) break;
        }
        if (found.length > 200) break;
      }
      if (!cancelled) {
        found.sort((a, b) => a.pageIndex - b.pageIndex || a.start - b.start);
        setMatches(found);
        setActive(0);
        setSearching(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(handle);
      setSearching(false);
    };
  }, [query, open, doc, docKey]);

  const jumpTo = (m: Match, i: number) => {
    setActive(i);
    const el = pageRefs.current[m.pageIndex];
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    setPage(m.pageIndex);
  };

  const next = () => {
    if (!matches.length) return;
    const i = (active + 1) % matches.length;
    jumpTo(matches[i], i);
  };
  const prev = () => {
    if (!matches.length) return;
    const i = (active - 1 + matches.length) % matches.length;
    jumpTo(matches[i], i);
  };

  const highlighted = useMemo(() => {
    return (snippet: string) => {
      const q = query.trim();
      if (!q) return snippet;
      const idx = snippet.toLowerCase().indexOf(q.toLowerCase());
      if (idx === -1) return snippet;
      return (
        <>
          {snippet.slice(0, idx)}
          <mark className="rounded bg-amber-300/70 px-0.5 text-foreground">
            {snippet.slice(idx, idx + q.length)}
          </mark>
          {snippet.slice(idx + q.length)}
        </>
      );
    };
  }, [query]);

  if (!open || !doc) return null;

  return (
    <div className="absolute right-4 top-4 z-30 w-[340px] rounded-xl border border-border bg-surface/95 shadow-floating backdrop-blur">
      <div className="flex items-center gap-1 border-b border-border p-2">
        <Search className="ml-1 h-4 w-4 text-muted-foreground" />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.shiftKey ? prev : next)();
          }}
          placeholder="Find in document…"
          className="flex-1 bg-transparent px-2 py-1 text-sm outline-none placeholder:text-muted-foreground"
        />
        <span className="px-1 text-xs tabular-nums text-muted-foreground">
          {searching ? "…" : matches.length ? `${active + 1}/${matches.length}` : "0"}
        </span>
        <button
          onClick={prev}
          disabled={!matches.length}
          className="grid h-7 w-7 place-items-center rounded text-muted-foreground hover:bg-muted disabled:opacity-40"
          title="Previous (⇧Enter)"
        >
          <ChevronUp className="h-4 w-4" />
        </button>
        <button
          onClick={next}
          disabled={!matches.length}
          className="grid h-7 w-7 place-items-center rounded text-muted-foreground hover:bg-muted disabled:opacity-40"
          title="Next (Enter)"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
        <button
          onClick={() => setOpen(false)}
          className="grid h-7 w-7 place-items-center rounded text-muted-foreground hover:bg-muted"
          title="Close (Esc)"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      {query.trim().length >= 2 && (
        <div className="max-h-[50vh] overflow-auto p-1">
          {searching && !matches.length ? (
            <div className="flex items-center gap-2 p-3 text-xs text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin" />
              Searching pages…
            </div>
          ) : matches.length === 0 ? (
            <div className="p-3 text-xs text-muted-foreground">No matches.</div>
          ) : (
            matches.map((m, i) => (
              <button
                key={`${m.pageIndex}-${m.start}-${i}`}
                onClick={() => jumpTo(m, i)}
                className={`block w-full rounded-md px-2 py-1.5 text-left text-xs transition ${
                  i === active ? "bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-muted"
                }`}
              >
                <div className="mb-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  Page {m.pageIndex + 1}
                </div>
                <div className="leading-snug">{highlighted(m.snippet)}</div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}