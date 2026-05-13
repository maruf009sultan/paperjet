import { useState } from "react";
import {
  Undo2,
  Redo2,
  Download,
  ChevronLeft,
  Loader2,
  ZoomIn,
  ZoomOut,
  ChevronUp,
  ChevronDown,
  Search,
  PanelRight,
  Heading,
  Droplets,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { useEditor, useEditorActions } from "@/lib/editor-store";
import { exportPdf, downloadBytes } from "@/lib/pdf-io";
import { toast } from "sonner";
import { HeaderFooterDialog } from "./HeaderFooterDialog";
import { WatermarkDialog } from "./WatermarkDialog";

export function Topbar() {
  const { doc, history, zoom, currentPage, pageRefs } = useEditor();
  const { undo, redo, reset, setZoom, setPage } = useEditorActions();
  const [exporting, setExporting] = useState(false);
  const [pageInput, setPageInput] = useState("");
  const [hfOpen, setHfOpen] = useState(false);
  const [wmOpen, setWmOpen] = useState(false);

  const pageCount = doc?.pages.length ?? 0;

  const goToPage = (idx: number) => {
    if (!doc) return;
    const clamped = Math.max(0, Math.min(pageCount - 1, idx));
    const el = pageRefs.current[clamped];
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    setPage(clamped);
  };

  const openFind = () => {
    window.dispatchEvent(new CustomEvent("editor:open-find"));
  };

  const togglePanel = () => {
    window.dispatchEvent(new CustomEvent("editor:toggle-panel"));
  };

  const handleExport = async () => {
    if (!doc) return;
    try {
      setExporting(true);
      const bytes = await exportPdf(doc);
      const name = doc.fileName.replace(/\.pdf$/i, "") + "-edited.pdf";
      downloadBytes(bytes, name);
      toast.success("Saved to your downloads");
    } catch (e) {
      console.error(e);
      toast.error("Export failed");
    } finally {
      setExporting(false);
    }
  };

  return (
    <header className="flex h-14 items-center justify-between border-b border-border bg-surface/90 px-3 backdrop-blur">
      <div className="flex items-center gap-2">
        <button
          onClick={reset}
          className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition"
          title="Back to home"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <Logo size={26} />
        <div className="ml-3 hidden max-w-[280px] truncate text-sm text-muted-foreground md:block">
          {doc?.fileName}
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <ToolbarBtn onClick={undo} disabled={!history.past.length} title="Undo (⌘Z)">
          <Undo2 className="h-4 w-4" />
        </ToolbarBtn>
        <ToolbarBtn onClick={redo} disabled={!history.future.length} title="Redo (⌘⇧Z)">
          <Redo2 className="h-4 w-4" />
        </ToolbarBtn>
        <div className="mx-1 h-6 w-px bg-border" />
        <ToolbarBtn
          onClick={() => goToPage(currentPage - 1)}
          disabled={currentPage <= 0}
          title="Previous page"
        >
          <ChevronUp className="h-4 w-4" />
        </ToolbarBtn>
        <div className="flex items-center gap-1 px-1 text-xs tabular-nums text-muted-foreground">
          <input
            type="text"
            value={pageInput || String(currentPage + 1)}
            onChange={(e) => setPageInput(e.target.value.replace(/[^\d]/g, ""))}
            onFocus={(e) => {
              setPageInput(String(currentPage + 1));
              e.currentTarget.select();
            }}
            onBlur={() => setPageInput("")}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                const n = parseInt(pageInput, 10);
                if (!Number.isNaN(n)) goToPage(n - 1);
                setPageInput("");
                (e.target as HTMLInputElement).blur();
              }
            }}
            className="w-10 rounded border border-border bg-background px-1 py-0.5 text-center text-xs text-foreground outline-none focus:border-primary"
            disabled={!doc}
          />
          <span>/ {pageCount || "—"}</span>
        </div>
        <ToolbarBtn
          onClick={() => goToPage(currentPage + 1)}
          disabled={currentPage >= pageCount - 1}
          title="Next page"
        >
          <ChevronDown className="h-4 w-4" />
        </ToolbarBtn>
        <div className="mx-1 h-6 w-px bg-border" />
        <ToolbarBtn onClick={openFind} title="Find (⌘F)">
          <Search className="h-4 w-4" />
        </ToolbarBtn>
        <ToolbarBtn onClick={() => setHfOpen(true)} title="Header / Footer / Bates">
          <Heading className="h-4 w-4" />
        </ToolbarBtn>
        <ToolbarBtn onClick={() => setWmOpen(true)} title="Watermark">
          <Droplets className="h-4 w-4" />
        </ToolbarBtn>
        <ToolbarBtn onClick={togglePanel} title="Notes & outline">
          <PanelRight className="h-4 w-4" />
        </ToolbarBtn>
        <div className="mx-1 h-6 w-px bg-border" />
        <ToolbarBtn onClick={() => setZoom(zoom - 0.1)} title="Zoom out">
          <ZoomOut className="h-4 w-4" />
        </ToolbarBtn>
        <div className="px-2 text-xs font-medium tabular-nums text-muted-foreground">
          {Math.round(zoom * 100)}%
        </div>
        <ToolbarBtn onClick={() => setZoom(zoom + 0.1)} title="Zoom in">
          <ZoomIn className="h-4 w-4" />
        </ToolbarBtn>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={handleExport}
          disabled={exporting}
          className="inline-flex items-center gap-2 rounded-full bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-glow transition-transform hover:-translate-y-0.5 disabled:opacity-60"
        >
          {exporting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4" />
          )}
          Download
        </button>
      </div>
      <HeaderFooterDialog open={hfOpen} onOpenChange={setHfOpen} />
      <WatermarkDialog open={wmOpen} onOpenChange={setWmOpen} />
    </header>
  );
}

function ToolbarBtn({
  children,
  onClick,
  disabled,
  title,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40 disabled:hover:bg-transparent transition"
    >
      {children}
    </button>
  );
}