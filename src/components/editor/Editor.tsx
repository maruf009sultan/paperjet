import { useEffect } from "react";
import { Topbar } from "./Topbar";
import { ToolRail } from "./ToolRail";
import { PageTray } from "./PageTray";
import { EditorCanvas } from "./EditorCanvas";
import { useEditor, useEditorActions } from "@/lib/editor-store";

export function Editor() {
  const { tool } = useEditor();
  const { setTool, undo, redo, setZoom } = useEditorActions();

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
      const map: Record<string, any> = {
        v: "select",
        t: "text",
        h: "highlight",
        d: "draw",
        r: "rect",
        e: "ellipse",
        i: "image",
        s: "signature",
        p: "pages",
      };
      if (map[k]) setTool(map[k]);
    };
    function getZoom() {
      return Number(document.documentElement.dataset.zoom || "1");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setTool, undo, redo, setZoom]);

  return (
    <div className="flex h-screen flex-col bg-background">
      <Topbar />
      <div className="flex flex-1 overflow-hidden">
        <ToolRail />
        {tool === "pages" && <PageTray />}
        {tool !== "pages" && <PageTray />}
        <EditorCanvas />
      </div>
    </div>
  );
}