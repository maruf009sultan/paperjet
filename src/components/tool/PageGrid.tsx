import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { loadPdfJs, renderPageToCanvas } from "@/lib/pdf-engine";

export interface PageThumb {
  index: number; // 1-based
  dataUrl: string;
  width: number;
  height: number;
}

export function usePageThumbs(bytes: Uint8Array | null) {
  const [thumbs, setThumbs] = useState<PageThumb[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let cancel = false;
    if (!bytes) { setThumbs([]); return; }
    (async () => {
      setLoading(true);
      try {
        const pdf = await loadPdfJs(bytes);
        const out: PageThumb[] = [];
        for (let i = 1; i <= pdf.numPages; i++) {
          if (cancel) return;
          const c = await renderPageToCanvas(pdf, i, 0.5);
          out.push({ index: i, dataUrl: c.toDataURL("image/jpeg", 0.7), width: c.width, height: c.height });
        }
        if (!cancel) setThumbs(out);
      } finally { if (!cancel) setLoading(false); }
    })();
    return () => { cancel = true; };
  }, [bytes]);
  return { thumbs, loading };
}

export function PageGrid({
  thumbs,
  selected,
  onToggle,
  loading,
  badgeFor,
}: {
  thumbs: PageThumb[];
  selected: Set<number>;
  onToggle: (n: number) => void;
  loading?: boolean;
  badgeFor?: (n: number) => React.ReactNode;
}) {
  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 p-12 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        Rendering pages…
      </div>
    );
  }
  if (!thumbs.length) return null;
  return (
    <div className="grid grid-cols-2 gap-3 p-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
      {thumbs.map((t) => {
        const on = selected.has(t.index);
        return (
          <button
            key={t.index}
            onClick={() => onToggle(t.index)}
            className={`group relative overflow-hidden rounded-xl border-2 bg-white transition-all ${
              on ? "border-primary ring-4 ring-primary/20" : "border-border hover:border-primary/40"
            }`}
          >
            <img src={t.dataUrl} alt={`Page ${t.index}`} className="block h-full w-full" />
            <div className="absolute bottom-0 left-0 right-0 flex items-center justify-between bg-gradient-to-t from-black/60 to-transparent px-2 py-1.5 text-xs font-semibold text-white">
              <span>Page {t.index}</span>
              {badgeFor && badgeFor(t.index)}
            </div>
            {on && (
              <div className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                ✓
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
}