import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useEditor, useEditorActions, uid } from "@/lib/editor-store";
import type { Annotation } from "@/lib/types";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export function WatermarkDialog({ open, onOpenChange }: Props) {
  const { doc } = useEditor();
  const { addMany } = useEditorActions();
  const pageCount = doc?.pages.length ?? 0;

  const [text, setText] = useState("CONFIDENTIAL");
  const [color, setColor] = useState("#ef4444");
  const [size, setSize] = useState(72);
  const [opacity, setOpacity] = useState(20);
  const [rotation, setRotation] = useState(-30);
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(pageCount || 1);

  const apply = () => {
    if (!doc || !text.trim()) return;
    const f = Math.max(1, Math.min(pageCount, from));
    const t = Math.max(f, Math.min(pageCount, to));
    const created: Annotation[] = [];
    for (let pi = f - 1; pi <= t - 1; pi++) {
      const meta = doc.pages[pi];
      const w = 0.7;
      const h = (size * 1.4) / meta.height;
      created.push({
        id: uid(),
        type: "text",
        pageIndex: pi,
        x: (1 - w) / 2,
        y: (1 - h) / 2,
        w,
        h,
        text,
        fontSize: size,
        fontFamily: "Helvetica",
        color,
        bold: true,
        align: "center",
        opacity: opacity / 100,
        rotation,
      });
    }
    addMany(created);
    toast.success(`Watermarked pages ${f}–${t}`);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Watermark</DialogTitle>
        </DialogHeader>
        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium text-muted-foreground">Text</span>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="rounded-md border border-border bg-background px-2 py-1.5 text-sm outline-none focus:border-primary"
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium text-muted-foreground">Color</span>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="h-9 w-full rounded-md border border-border bg-background"
            />
          </label>
          <Field label="Font size" value={size} onChange={setSize} min={12} max={240} />
          <Field label="Opacity %" value={opacity} onChange={setOpacity} min={5} max={100} />
          <Field label="Rotation°" value={rotation} onChange={setRotation} min={-180} max={180} />
          <Field label="From page" value={from} onChange={setFrom} min={1} max={pageCount} />
          <Field label="To page" value={to} onChange={setTo} min={1} max={pageCount} />
        </div>
        <DialogFooter>
          <button
            onClick={() => onOpenChange(false)}
            className="rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-muted"
          >
            Cancel
          </button>
          <button
            onClick={apply}
            className="rounded-md bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-glow"
          >
            Apply
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs">
      <span className="font-medium text-muted-foreground">{label}</span>
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(Number(e.target.value))}
        className="rounded-md border border-border bg-background px-2 py-1.5 text-sm outline-none focus:border-primary"
      />
    </label>
  );
}