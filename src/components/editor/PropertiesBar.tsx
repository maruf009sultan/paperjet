import { useEditor, useEditorActions } from "@/lib/editor-store";
import {
  Trash2,
  Bold,
  Italic,
  AlignLeft,
  AlignCenter,
  AlignRight,
  BringToFront,
  SendToBack,
  Copy,
  ArrowRight,
  Link2,
  Calendar,
} from "lucide-react";
import { uid } from "@/lib/editor-store";
import type { Annotation } from "@/lib/types";
import { STAMP_PRESETS, stampStyle, todayStr } from "@/lib/stamps";

const palette = [
  "#111827",
  "#ef4444",
  "#f59e0b",
  "#fde047",
  "#22c55e",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
  "#ffffff",
];

export function PropertiesBar() {
  const { tool, color, strokeWidth, fontSize, doc, selectedId } = useEditor();
  const { setColor, setStroke, setFontSize, update, remove, reorder, addMany } =
    useEditorActions();
  const sel = doc?.annotations.find((a) => a.id === selectedId) || null;

  if (tool === "pages") return null;

  const showStroke =
    ["draw", "rect", "ellipse", "line"].includes(tool) ||
    sel?.type === "draw" ||
    sel?.type === "rect" ||
    sel?.type === "ellipse" ||
    sel?.type === "line";
  const showFont = tool === "text" || sel?.type === "text";
  const showOpacity = !!sel;
  const showArrow = sel?.type === "line";
  const showLink = sel?.type === "link";
  const showStamp = tool === "stamp" || sel?.type === "stamp";

  return (
    <div className="absolute left-1/2 top-4 z-20 flex -translate-x-1/2 items-center gap-2 rounded-2xl border border-border bg-surface/95 px-2.5 py-2 shadow-floating backdrop-blur">
      <div className="flex items-center gap-1">
        {palette.map((c) => (
          <button
            key={c}
            onClick={() => {
              setColor(c);
              if (sel) update(sel.id, { color: c });
            }}
            className={`h-6 w-6 rounded-full border-2 transition ${
              (sel?.color || color) === c ? "border-foreground scale-110" : "border-white shadow-xs"
            }`}
            style={{ background: c }}
          />
        ))}
      </div>

      {showStroke && (
        <>
          <div className="mx-1 h-6 w-px bg-border" />
          <div className="flex items-center gap-2 px-1">
            <span className="text-xs font-medium text-muted-foreground">Size</span>
            <input
              type="range"
              min={1}
              max={20}
              value={(sel as any)?.strokeWidth ?? strokeWidth}
              onChange={(e) => {
                const v = Number(e.target.value);
                setStroke(v);
                if (sel) update(sel.id, { strokeWidth: v } as any);
              }}
              className="w-24 accent-[hsl(var(--primary))]"
            />
            <span className="w-6 text-xs tabular-nums text-muted-foreground">
              {(sel as any)?.strokeWidth ?? strokeWidth}
            </span>
          </div>
        </>
      )}

      {showFont && (
        <>
          <div className="mx-1 h-6 w-px bg-border" />
          <div className="flex items-center gap-2 px-1">
            <select
              value={(sel as any)?.fontFamily || "Helvetica"}
              onChange={(e) => sel && update(sel.id, { fontFamily: e.target.value } as any)}
              className="h-7 rounded-md border border-border bg-background px-1 text-xs"
              title="Font"
            >
              <option value="Helvetica">Helvetica</option>
              <option value="Times">Times</option>
              <option value="Courier">Courier</option>
            </select>
            <input
              type="number"
              min={8}
              max={96}
              value={(sel as any)?.fontSize ?? fontSize}
              onChange={(e) => {
                const v = Number(e.target.value);
                setFontSize(v);
                if (sel) update(sel.id, { fontSize: v } as any);
              }}
              className="w-14 rounded-md border border-border bg-background px-2 py-1 text-xs"
            />
            <button
              onClick={() => sel && update(sel.id, { bold: !(sel as any).bold } as any)}
              className={`grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted ${
                (sel as any)?.bold ? "bg-accent text-primary" : ""
              }`}
            >
              <Bold className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => sel && update(sel.id, { italic: !(sel as any).italic } as any)}
              className={`grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted ${
                (sel as any)?.italic ? "bg-accent text-primary" : ""
              }`}
            >
              <Italic className="h-3.5 w-3.5" />
            </button>
            {(["left", "center", "right"] as const).map((al) => {
              const Icon = al === "left" ? AlignLeft : al === "center" ? AlignCenter : AlignRight;
              const active = ((sel as any)?.align || "left") === al;
              return (
                <button
                  key={al}
                  onClick={() => sel && update(sel.id, { align: al } as any)}
                  className={`grid h-7 w-7 place-items-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted ${
                    active ? "bg-accent text-primary" : ""
                  }`}
                  title={`Align ${al}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}
          </div>
        </>
      )}

      {showOpacity && (
        <>
          <div className="mx-1 h-6 w-px bg-border" />
          <div className="flex items-center gap-2 px-1">
            <span className="text-xs font-medium text-muted-foreground">Opacity</span>
            <input
              type="range"
              min={10}
              max={100}
              value={Math.round(((sel?.opacity ?? 1) as number) * 100)}
              onChange={(e) =>
                sel && update(sel.id, { opacity: Number(e.target.value) / 100 })
              }
              className="w-20 accent-[hsl(var(--primary))]"
            />
            <span className="w-8 text-xs tabular-nums text-muted-foreground">
              {Math.round(((sel?.opacity ?? 1) as number) * 100)}%
            </span>
          </div>
        </>
      )}

      {showArrow && sel && (
        <>
          <div className="mx-1 h-6 w-px bg-border" />
          <button
            onClick={() => update(sel.id, { arrow: !(sel as any).arrow } as any)}
            className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium ${
              (sel as any).arrow ? "bg-accent text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
            title="Toggle arrowhead"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            Arrow
          </button>
        </>
      )}

      {showLink && sel && (
        <>
          <div className="mx-1 h-6 w-px bg-border" />
          <div className="flex items-center gap-2 px-1">
            <Link2 className="h-3.5 w-3.5 text-muted-foreground" />
            <input
              type="url"
              value={(sel as any).url || ""}
              onChange={(e) => update(sel.id, { url: e.target.value } as any)}
              placeholder="https://"
              className="w-56 rounded-md border border-border bg-background px-2 py-1 text-xs outline-none focus:border-primary"
            />
          </div>
        </>
      )}

      {showStamp && (
        <>
          <div className="mx-1 h-6 w-px bg-border" />
          <div className="flex items-center gap-2 px-1">
            <select
              value={sel?.type === "stamp" ? sel.preset : "approved"}
              onChange={(e) => {
                const preset = e.target.value as keyof typeof STAMP_PRESETS;
                const s = stampStyle(preset);
                if (sel?.type === "stamp") {
                  update(sel.id, { preset, label: s.label, color: s.color, rotation: s.rotation } as any);
                }
              }}
              className="h-7 rounded-md border border-border bg-background px-1 text-xs"
              title="Stamp preset"
            >
              {Object.entries(STAMP_PRESETS).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
            {sel?.type === "stamp" && (
              <>
                <input
                  type="text"
                  value={sel.label}
                  onChange={(e) => update(sel.id, { label: e.target.value, preset: "custom" } as any)}
                  className="w-32 rounded-md border border-border bg-background px-2 py-1 text-xs"
                  placeholder="Label"
                />
                <button
                  onClick={() =>
                    update(sel.id, {
                      showDate: !sel.showDate,
                      dateText: sel.dateText || todayStr(),
                    } as any)
                  }
                  className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium ${
                    sel.showDate ? "bg-accent text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                  title="Toggle date"
                >
                  <Calendar className="h-3.5 w-3.5" />
                  Date
                </button>
              </>
            )}
          </div>
        </>
      )}

      {sel && (
        <>
          <div className="mx-1 h-6 w-px bg-border" />
          <button
            onClick={() => reorder(sel.id, "forward")}
            className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            title="Bring forward"
          >
            <BringToFront className="h-4 w-4" />
          </button>
          <button
            onClick={() => reorder(sel.id, "backward")}
            className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            title="Send backward"
          >
            <SendToBack className="h-4 w-4" />
          </button>
          <button
            onClick={() => {
              const dup = { ...sel, id: uid(), x: Math.min(0.95, sel.x + 0.02), y: Math.min(0.95, sel.y + 0.02) } as Annotation;
              addMany([dup], dup.id);
            }}
            className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            title="Duplicate (⌘D)"
          >
            <Copy className="h-4 w-4" />
          </button>
          <button
            onClick={() => remove(sel.id)}
            className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            title="Delete (⌫)"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </>
      )}
    </div>
  );
}