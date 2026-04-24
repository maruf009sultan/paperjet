import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from "lucide-react";
import { Dropzone } from "../Dropzone";
import { loadPdfJs, readBytes, renderPageToCanvas } from "@/lib/pdf-engine";

export default function ReadTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    if (!file) return;
    (async () => {
      const b = await readBytes(file);
      const pdf = await loadPdfJs(b);
      const out: string[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const c = await renderPageToCanvas(pdf, i, 2);
        out.push(c.toDataURL("image/jpeg", 0.9));
      }
      setPages(out);
      setPage(1);
    })();
  }, [file]);

  return (
    <div>
      {!file && <Dropzone accept="application/pdf,.pdf" onFiles={(f) => setFile(f[0])} />}
      {file && pages.length > 0 && (
        <div className="bg-canvas">
          <div className="flex items-center justify-between border-b border-border bg-surface px-4 py-2">
            <button
              onClick={() => setFile(null)}
              className="text-xs text-muted-foreground hover:text-foreground"
            >Open another</button>
            <div className="flex items-center gap-2">
              <button onClick={() => setPage((p) => Math.max(1, p - 1))} className="grid h-8 w-8 place-items-center rounded-md hover:bg-accent"><ChevronLeft className="h-4 w-4" /></button>
              <span className="text-xs font-medium">{page} / {pages.length}</span>
              <button onClick={() => setPage((p) => Math.min(pages.length, p + 1))} className="grid h-8 w-8 place-items-center rounded-md hover:bg-accent"><ChevronRight className="h-4 w-4" /></button>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => setZoom((z) => Math.max(0.4, z - 0.1))} className="grid h-8 w-8 place-items-center rounded-md hover:bg-accent"><ZoomOut className="h-4 w-4" /></button>
              <span className="text-xs">{Math.round(zoom * 100)}%</span>
              <button onClick={() => setZoom((z) => Math.min(3, z + 0.1))} className="grid h-8 w-8 place-items-center rounded-md hover:bg-accent"><ZoomIn className="h-4 w-4" /></button>
            </div>
          </div>
          <div className="max-h-[70vh] overflow-auto p-6 scrollbar-thin">
            <img
              src={pages[page - 1]}
              alt={`Page ${page}`}
              className="mx-auto block rounded-md bg-white pdf-page-shadow"
              style={{ width: `${zoom * 100}%`, maxWidth: 1200 }}
            />
          </div>
        </div>
      )}
    </div>
  );
}