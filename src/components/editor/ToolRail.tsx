import {
  MousePointer2,
  Type,
  Highlighter,
  Pen,
  Square,
  Circle,
  Image as ImageIcon,
  Signature,
  Layers,
  MessageSquare,
  ArrowUpRight,
  Link2,
  Stamp,
  TextCursorInput,
  CheckSquare,
  Ruler,
  SquareDashedBottom,
} from "lucide-react";
import type { Tool } from "@/lib/types";
import { useEditor, useEditorActions } from "@/lib/editor-store";
import { motion } from "framer-motion";

const tools: { id: Tool; label: string; icon: React.ElementType; shortcut: string }[] = [
  { id: "select", label: "Select", icon: MousePointer2, shortcut: "V" },
  { id: "text", label: "Text", icon: Type, shortcut: "T" },
  { id: "highlight", label: "Highlight", icon: Highlighter, shortcut: "H" },
  { id: "draw", label: "Draw", icon: Pen, shortcut: "D" },
  { id: "rect", label: "Rectangle", icon: Square, shortcut: "R" },
  { id: "ellipse", label: "Ellipse", icon: Circle, shortcut: "E" },
  { id: "line", label: "Line / Arrow", icon: ArrowUpRight, shortcut: "L" },
  { id: "link", label: "Link", icon: Link2, shortcut: "K" },
  { id: "stamp", label: "Stamp", icon: Stamp, shortcut: "M" },
  { id: "image", label: "Image", icon: ImageIcon, shortcut: "I" },
  { id: "signature", label: "Sign", icon: Signature, shortcut: "S" },
  { id: "note", label: "Note", icon: MessageSquare, shortcut: "N" },
  { id: "form-text", label: "Text Field", icon: TextCursorInput, shortcut: "F" },
  { id: "form-check", label: "Checkbox", icon: CheckSquare, shortcut: "B" },
  { id: "measure", label: "Measure", icon: Ruler, shortcut: "U" },
  { id: "redact", label: "Redact", icon: SquareDashedBottom, shortcut: "X" },
  { id: "pages", label: "Pages", icon: Layers, shortcut: "P" },
];

export function ToolRail() {
  const { tool } = useEditor();
  const { setTool } = useEditorActions();
  return (
    <aside className="flex w-16 flex-col items-center gap-1 border-r border-border bg-surface/80 py-3 backdrop-blur">
      {tools.map((t) => {
        const active = tool === t.id;
        return (
          <button
            key={t.id}
            onClick={() => setTool(t.id)}
            title={`${t.label} (${t.shortcut})`}
            className="group relative grid h-11 w-11 place-items-center rounded-xl text-muted-foreground transition-colors hover:text-foreground"
          >
            {active && (
              <motion.span
                layoutId="tool-active"
                transition={{ type: "spring", stiffness: 500, damping: 35 }}
                className="absolute inset-0 rounded-xl bg-accent shadow-xs"
              />
            )}
            <t.icon
              className={`relative z-10 h-[18px] w-[18px] transition-colors ${
                active ? "text-primary" : ""
              }`}
            />
            <span className="pointer-events-none absolute left-full ml-2 hidden whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-xs font-medium text-background group-hover:block z-30">
              {t.label}
            </span>
          </button>
        );
      })}
    </aside>
  );
}