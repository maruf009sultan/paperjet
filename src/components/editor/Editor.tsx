import { useEffect } from "react";
import { Topbar } from "./Topbar";
import { ToolRail } from "./ToolRail";
import { PageTray } from "./PageTray";
import { EditorCanvas } from "./EditorCanvas";
import { InfoPanel } from "./InfoPanel";
import { useEditor, useEditorActions } from "@/lib/editor-store";
import { uid } from "@/lib/editor-store";
import type { Annotation } from "@/lib/types";

let clipboard: Annotation[] = [];

export function Editor() {
  const { tool, doc, selectedId, currentPage } = useEditor();
  const { setTool, undo, redo, setZoom, remove, update, addMany, select } =
    useEditorActions();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
        return;
      const k = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && k === "z") {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && (k === "+" || k === "=")) {
        e.preventDefault();
        setZoom(getZoom() + 0.1);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && k === "-") {
        e.preventDefault();
        setZoom(getZoom() - 0.1);
        return;
      }
      const sel = doc?.annotations.find((a) => a.id === selectedId) || null;
      // Copy / Paste / Duplicate
      if ((e.metaKey || e.ctrlKey) && k === "c" && sel) {
        e.preventDefault();
        clipboard = [sel];
        return;
      }
      if ((e.metaKey || e.ctrlKey) && k === "d" && sel) {
        e.preventDefault();
        const dup = { ...sel, id: uid(), x: Math.min(0.95, sel.x + 0.02), y: Math.min(0.95, sel.y + 0.02) } as Annotation;
        addMany([dup], dup.id);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && k === "v" && clipboard.length) {
        e.preventDefault();
        const pasted = clipboard.map((a) => ({
          ...a,
          id: uid(),
          pageIndex: currentPage,
          x: Math.min(0.95, a.x + 0.02),
          y: Math.min(0.95, a.y + 0.02),
        })) as Annotation[];
        addMany(pasted, pasted[0]?.id);
        return;
      }
      // Delete
      if ((e.key === "Delete" || e.key === "Backspace") && sel) {
        e.preventDefault();
        remove(sel.id);
        return;
      }
      // Escape — deselect
      if (e.key === "Escape") {
        select(null);
        return;
      }
      // Arrow nudge
      if (sel && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 0.02 : 0.005;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        update(sel.id, {
          x: Math.max(0, Math.min(1 - sel.w, sel.x + dx)),
          y: Math.max(0, Math.min(1 - sel.h, sel.y + dy)),
        });
        return;
      }
      const map: Record<string, any> = {
        v: "select",
        t: "text",
        h: "highlight",
        d: "draw",
        r: "rect",
        e: "ellipse",
        l: "line",
        k: "link",
        i: "image",
        s: "signature",
        n: "note",
        m: "stamp",
        f: "form-text",
        b: "form-check",
        u: "measure",
        x: "redact",
        p: "pages",
      };
      // Don't treat as tool shortcut if a modifier is held (lets Ctrl+D / Ctrl+V work cleanly above)
      if (!e.metaKey && !e.ctrlKey && map[k]) setTool(map[k]);
    };
    function getZoom() {
      return Number(document.documentElement.dataset.zoom || "1");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setTool, undo, redo, setZoom, doc, selectedId, currentPage, remove, update, addMany, select]);

  return (
    <div className="flex h-screen flex-col bg-background">
      <Topbar />
      <div className="flex flex-1 overflow-hidden">
        <ToolRail />
        {tool === "pages" && <PageTray />}
        {tool !== "pages" && <PageTray />}
        <EditorCanvas />
        <InfoPanel />
      </div>
    </div>
  );
}