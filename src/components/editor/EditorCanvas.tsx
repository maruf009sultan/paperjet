import { useEffect, useRef, useState } from "react";
import { useEditor, useEditorActions } from "@/lib/editor-store";
import { PdfPage } from "./PdfPage";
import { PropertiesBar } from "./PropertiesBar";
import { FindBar } from "./FindBar";

export function EditorCanvas() {
  const { doc, pageRefs } = useEditor();
  const { setPage } = useEditorActions();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(900);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setWidth(el.clientWidth);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // intersection observer to track current page
  useEffect(() => {
    if (!doc) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) {
          const idx = Number((visible.target as HTMLElement).dataset.pageIndex);
          if (!Number.isNaN(idx)) setPage(idx);
        }
      },
      { root: scrollRef.current, threshold: [0.3, 0.6] },
    );
    Object.values(pageRefs.current).forEach((el) => el && observer.observe(el));
    return () => observer.disconnect();
  }, [doc, setPage, pageRefs]);

  if (!doc) return null;

  return (
    <div className="relative flex-1 bg-canvas">
      <PropertiesBar />
      <FindBar />
      <div
        ref={scrollRef}
        className="scrollbar-thin h-full overflow-auto px-6 py-10"
      >
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
          {doc.pages.map((p, i) => (
            <div
              key={p.id}
              ref={(el) => {
                pageRefs.current[i] = el;
              }}
              data-page-index={i}
            >
              <PdfPage meta={p} pageIndex={i} containerWidth={width - 64} />
            </div>
          ))}
          <div className="h-10" />
        </div>
      </div>
    </div>
  );
}