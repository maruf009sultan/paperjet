import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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

type Slot = "tl" | "tc" | "tr" | "bl" | "bc" | "br";

const SLOTS: { id: Slot; label: string }[] = [
  { id: "tl", label: "Header • Left" },
  { id: "tc", label: "Header • Center" },
  { id: "tr", label: "Header • Right" },
  { id: "bl", label: "Footer • Left" },
  { id: "bc", label: "Footer • Center" },
  { id: "br", label: "Footer • Right" },
];

export function HeaderFooterDialog({ open, onOpenChange }: Props) {
  const { doc } = useEditor();
  const { addMany } = useEditorActions();
  const pageCount = doc?.pages.length ?? 0;

  const [values, setValues] = useState<Record<Slot, string>>({
    tl: "",
    tc: "",
    tr: "",
    bl: "",
    bc: "{{page}} / {{pages}}",
    br: "",
  });
  const [fontSize, setFontSize] = useState(11);
  const [margin, setMargin] = useState(36); // pt
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(pageCount || 1);
  const [batesEnabled, setBatesEnabled] = useState(false);
  const [batesPrefix, setBatesPrefix] = useState("BATES-");
  const [batesStart, setBatesStart] = useState(1);
  const [batesPad, setBatesPad] = useState(5);

  const align = (slot: Slot): "left" | "center" | "right" =>
    slot.endsWith("l") ? "left" : slot.endsWith("r") ? "right" : "center";

  const apply = () => {
    if (!doc) return;
    const f = Math.max(1, Math.min(pageCount, from));
    const t = Math.max(f, Math.min(pageCount, to));
    const created: Annotation[] = [];

    for (let pi = f - 1; pi <= t - 1; pi++) {
      const meta = doc.pages[pi];
      const pageW = meta.width;
      const pageH = meta.height;
      const mxNorm = margin / pageW;
      const myNorm = margin / pageH;
      const slotW = 1 - mxNorm * 2;
      const slotH = (fontSize * 1.4) / pageH;

      const batesValue = batesEnabled
        ? `${batesPrefix}${String(batesStart + (pi - (f - 1))).padStart(batesPad, "0")}`
        : "";

      for (const { id: slot } of SLOTS) {
        let raw = values[slot];
        if (!raw) continue;
        if (batesEnabled) raw = raw.replace(/\{\{\s*bates\s*\}\}/gi, batesValue);
        const isHeader = slot.startsWith("t");
        const y = isHeader ? Math.max(0.005, myNorm - slotH * 0.2) : 1 - myNorm - slotH * 0.8;
        // Use full row width with text-align so left/center/right slots don't collide
        // when only one is filled. For multiple slots, rely on alignment.
        const widthNorm = slotW / 3 - 0.005;
        let xNorm = mxNorm;
        if (slot.endsWith("c")) xNorm = mxNorm + slotW / 3 + 0.0025;
        else if (slot.endsWith("r")) xNorm = mxNorm + (slotW * 2) / 3 + 0.005;

        created.push({
          id: uid(),
          type: "text",
          pageIndex: pi,
          x: xNorm,
          y,
          w: widthNorm,
          h: slotH,
          text: raw,
          fontSize,
          fontFamily: "Helvetica",
          color: "#111827",
          align: align(slot),
        });
      }

      // If user enabled Bates but never inserted the {{bates}} token in any
      // slot, add it as bottom-right by default so the numbering still appears.
      if (
        batesEnabled &&
        !Object.values(values).some((v) => /\{\{\s*bates\s*\}\}/i.test(v))
      ) {
        created.push({
          id: uid(),
          type: "text",
          pageIndex: pi,
          x: mxNorm + (slotW * 2) / 3 + 0.005,
          y: 1 - myNorm - slotH * 0.8,
          w: slotW / 3 - 0.005,
          h: slotH,
          text: batesValue,
          fontSize,
          fontFamily: "Helvetica",
          color: "#6b7280",
          align: "right",
        });
      }
    }

    if (!created.length) {
      toast.error("Nothing to apply — fill at least one slot");
      return;
    }
    addMany(created);
    toast.success(`Applied to pages ${f}–${t}`);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Header, footer & Bates</DialogTitle>
          <DialogDescription>
            Use <code className="rounded bg-muted px-1 text-[11px]">{`{{page}}`}</code>,{" "}
            <code className="rounded bg-muted px-1 text-[11px]">{`{{pages}}`}</code>,{" "}
            <code className="rounded bg-muted px-1 text-[11px]">{`{{date}}`}</code>,{" "}
            <code className="rounded bg-muted px-1 text-[11px]">{`{{filename}}`}</code>,{" "}
            <code className="rounded bg-muted px-1 text-[11px]">{`{{bates}}`}</code>.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-3 gap-3">
          {SLOTS.map((s) => (
            <label key={s.id} className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-muted-foreground">{s.label}</span>
              <input
                value={values[s.id]}
                onChange={(e) =>
                  setValues((v) => ({ ...v, [s.id]: e.target.value }))
                }
                className="rounded-md border border-border bg-background px-2 py-1.5 text-sm outline-none focus:border-primary"
              />
            </label>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-3 border-t border-border pt-3">
          <NumberField label="Font size" value={fontSize} onChange={setFontSize} min={6} max={48} />
          <NumberField label="Margin (pt)" value={margin} onChange={setMargin} min={0} max={144} />
          <NumberField label="From page" value={from} onChange={setFrom} min={1} max={pageCount} />
          <NumberField label="To page" value={to} onChange={setTo} min={1} max={pageCount} />
        </div>

        <div className="rounded-lg border border-border bg-muted/30 p-3">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={batesEnabled}
              onChange={(e) => setBatesEnabled(e.target.checked)}
              className="h-4 w-4 accent-[hsl(var(--primary))]"
            />
            Enable Bates numbering
          </label>
          {batesEnabled && (
            <div className="mt-2 grid grid-cols-3 gap-3">
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium text-muted-foreground">Prefix</span>
                <input
                  value={batesPrefix}
                  onChange={(e) => setBatesPrefix(e.target.value)}
                  className="rounded-md border border-border bg-background px-2 py-1.5 text-sm outline-none focus:border-primary"
                />
              </label>
              <NumberField label="Start at" value={batesStart} onChange={setBatesStart} min={0} />
              <NumberField label="Digits" value={batesPad} onChange={setBatesPad} min={1} max={10} />
            </div>
          )}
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

function NumberField({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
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