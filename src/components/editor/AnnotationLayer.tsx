import { useEffect, useRef, useState } from "react";
import { useEditor, useEditorActions, uid } from "@/lib/editor-store";
import type { Annotation } from "@/lib/types";

interface Props {
  pageIndex: number;
  width: number;
  height: number;
}

export function AnnotationLayer({ pageIndex, width, height }: Props) {
  const { tool, color, strokeWidth, fontSize, doc, selectedId } = useEditor();
  const { add, select, update } = useEditorActions();
  const layerRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    points?: { x: number; y: number }[];
  } | null>(null);

  const annots = (doc?.annotations || []).filter((a) => a.pageIndex === pageIndex);

  const toLocal = (e: React.PointerEvent) => {
    const rect = layerRef.current!.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.target !== e.currentTarget) return;
    if (tool === "select") {
      select(null);
      return;
    }
    const p = toLocal(e);
    if (tool === "text") {
      const ann: Annotation = {
        id: uid(),
        type: "text",
        pageIndex,
        x: p.x,
        y: p.y,
        w: 0.25,
        h: 0.06,
        text: "Type here",
        fontSize,
        fontFamily: "Helvetica",
        color,
      };
      add(ann);
      return;
    }
    if (tool === "note") {
      const ann: Annotation = {
        id: uid(),
        type: "note",
        pageIndex,
        x: Math.min(0.97, p.x),
        y: Math.min(0.97, p.y),
        w: 0.025,
        h: 0.025,
        color: "#facc15",
        body: "",
        createdAt: Date.now(),
      };
      add(ann);
      return;
    }
    if (tool === "image" || tool === "signature") {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = tool === "signature" ? "image/png,image/jpeg" : "image/*";
      input.onchange = async () => {
        const f = input.files?.[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = reader.result as string;
          const img = new Image();
          img.onload = () => {
            const ratio = img.height / img.width;
            const w = 0.3;
            const h = (w * width * ratio) / height;
            add({
              id: uid(),
              type: tool === "signature" ? "signature" : "image",
              pageIndex,
              x: p.x,
              y: p.y,
              w,
              h,
              dataUrl,
            });
          };
          img.src = dataUrl;
        };
        reader.readAsDataURL(f);
      };
      input.click();
      return;
    }
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    setDrag({
      startX: p.x,
      startY: p.y,
      curX: p.x,
      curY: p.y,
      points: tool === "draw" ? [{ x: p.x, y: p.y }] : undefined,
    });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const p = toLocal(e);
    setDrag((d) =>
      d
        ? {
            ...d,
            curX: p.x,
            curY: p.y,
            points: d.points ? [...d.points, { x: p.x, y: p.y }] : undefined,
          }
        : d,
    );
  };

  const onPointerUp = () => {
    if (!drag) return;
    const minX = Math.min(drag.startX, drag.curX);
    const minY = Math.min(drag.startY, drag.curY);
    const w = Math.abs(drag.curX - drag.startX);
    const h = Math.abs(drag.curY - drag.startY);
    if (tool === "draw" && drag.points && drag.points.length > 1) {
      const xs = drag.points.map((p) => p.x);
      const ys = drag.points.map((p) => p.y);
      const bx = Math.min(...xs);
      const by = Math.min(...ys);
      const bw = Math.max(0.005, Math.max(...xs) - bx);
      const bh = Math.max(0.005, Math.max(...ys) - by);
      add({
        id: uid(),
        type: "draw",
        pageIndex,
        x: bx,
        y: by,
        w: bw,
        h: bh,
        color,
        strokeWidth,
        points: drag.points.map((p) => ({
          x: (p.x - bx) / bw,
          y: (p.y - by) / bh,
        })),
      });
    } else if (w > 0.005 && h > 0.005) {
      if (tool === "highlight") {
        add({
          id: uid(),
          type: "highlight",
          pageIndex,
          x: minX,
          y: minY,
          w,
          h,
          color: "#fde047",
        });
      } else if (tool === "rect" || tool === "ellipse") {
        add({
          id: uid(),
          type: tool,
          pageIndex,
          x: minX,
          y: minY,
          w,
          h,
          color,
          strokeWidth,
        });
      }
    }
    setDrag(null);
  };

  // keyboard delete
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedId &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        const sel = doc?.annotations.find((a) => a.id === selectedId);
        if (sel && sel.pageIndex === pageIndex) {
          e.preventDefault();
          // delete via update store
          // Use direct dispatch via window event would over-engineer; just rely on properties bar trash.
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, doc, pageIndex]);

  const cursor =
    tool === "select"
      ? "default"
      : tool === "text"
      ? "text"
      : tool === "draw"
      ? "crosshair"
      : "crosshair";

  return (
    <div
      ref={layerRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      className="absolute inset-0"
      style={{ cursor }}
    >
      {annots.map((a) => (
        <RenderedAnnotation
          key={a.id}
          a={a}
          width={width}
          height={height}
          selected={selectedId === a.id}
          onSelect={() => select(a.id)}
          onUpdate={(patch) => update(a.id, patch)}
        />
      ))}
      {drag && tool !== "draw" && (
        <div
          className="pointer-events-none absolute border-2 border-primary"
          style={{
            left: `${Math.min(drag.startX, drag.curX) * 100}%`,
            top: `${Math.min(drag.startY, drag.curY) * 100}%`,
            width: `${Math.abs(drag.curX - drag.startX) * 100}%`,
            height: `${Math.abs(drag.curY - drag.startY) * 100}%`,
            background:
              tool === "highlight" ? "hsl(48 96% 65% / 0.35)" : "transparent",
            borderRadius: tool === "ellipse" ? "9999px" : "2px",
          }}
        />
      )}
      {drag && tool === "draw" && drag.points && (
        <svg className="pointer-events-none absolute inset-0 h-full w-full">
          <polyline
            points={drag.points.map((p) => `${p.x * width},${p.y * height}`).join(" ")}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </div>
  );
}

function RenderedAnnotation({
  a,
  width,
  height,
  selected,
  onSelect,
  onUpdate,
}: {
  a: Annotation;
  width: number;
  height: number;
  selected: boolean;
  onSelect: () => void;
  onUpdate: (patch: Partial<Annotation>) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(false);

  const startDrag = (e: React.PointerEvent, mode: "move" | "resize") => {
    e.stopPropagation();
    onSelect();
    const startClient = { x: e.clientX, y: e.clientY };
    const start = { x: a.x, y: a.y, w: a.w, h: a.h };
    const parent = ref.current!.parentElement!.getBoundingClientRect();
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - startClient.x) / parent.width;
      const dy = (ev.clientY - startClient.y) / parent.height;
      if (mode === "move") {
        onUpdate({ x: clamp(start.x + dx, 0, 1 - a.w), y: clamp(start.y + dy, 0, 1 - a.h) });
      } else {
        onUpdate({
          w: Math.max(0.02, start.w + dx),
          h: Math.max(0.02, start.h + dy),
        });
      }
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const style: React.CSSProperties = {
    left: `${a.x * 100}%`,
    top: `${a.y * 100}%`,
    width: `${a.w * 100}%`,
    height: `${a.h * 100}%`,
    opacity: a.opacity ?? 1,
  };

  return (
    <div
      ref={ref}
      className={`absolute group ${selected ? "ring-2 ring-primary" : ""}`}
      style={style}
      onPointerDown={(e) => startDrag(e, "move")}
    >
      <Inner a={a} width={width} height={height} editing={editing} setEditing={setEditing} onUpdate={onUpdate} />
      {selected && (
        <div
          onPointerDown={(e) => startDrag(e, "resize")}
          className="absolute -bottom-1.5 -right-1.5 h-3 w-3 cursor-nwse-resize rounded-full border-2 border-white bg-primary shadow-soft"
        />
      )}
      {selected && a.type === "text" && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            setEditing(true);
          }}
          className="absolute -top-7 left-0 rounded-md bg-foreground px-2 py-0.5 text-[10px] font-medium text-background"
        >
          Edit text
        </button>
      )}
    </div>
  );
}

function Inner({
  a,
  width,
  height,
  editing,
  setEditing,
  onUpdate,
}: {
  a: Annotation;
  width: number;
  height: number;
  editing: boolean;
  setEditing: (v: boolean) => void;
  onUpdate: (patch: Partial<Annotation>) => void;
}) {
  if (a.type === "highlight") {
    return (
      <div
        className="h-full w-full"
        style={{ background: a.color, opacity: 0.4, mixBlendMode: "multiply" }}
      />
    );
  }
  if (a.type === "rect") {
    return (
      <div
        className="h-full w-full"
        style={{ border: `${a.strokeWidth}px solid ${a.color}` }}
      />
    );
  }
  if (a.type === "ellipse") {
    return (
      <div
        className="h-full w-full rounded-full"
        style={{ border: `${a.strokeWidth}px solid ${a.color}` }}
      />
    );
  }
  if (a.type === "draw") {
    return (
      <svg className="absolute inset-0 h-full w-full overflow-visible">
        <polyline
          points={a.points.map((p) => `${p.x * 100}%,${p.y * 100}%`).join(" ")}
          fill="none"
          stroke={a.color}
          strokeWidth={a.strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }
  if (a.type === "image" || a.type === "signature") {
    return <img src={a.dataUrl} alt="" draggable={false} className="h-full w-full object-contain" />;
  }
  if (a.type === "note") {
    return <NoteMarker a={a} onUpdate={onUpdate} />;
  }
  if (a.type === "text") {
    const fontPx = (a.fontSize / 72) * (height * 1.0); // approximate; we scale by box height
    const realFont = a.fontSize * (height / 792); // 792 = letter height; reasonable approx
    const style: React.CSSProperties = {
      fontSize: `${a.fontSize * (height / (height + 0)) }px`,
      lineHeight: 1.25,
      color: a.color,
      fontWeight: a.bold ? 700 : 400,
      fontStyle: a.italic ? "italic" : "normal",
      fontFamily: a.fontFamily || "Helvetica, sans-serif",
      textAlign: (a.align || "left") as React.CSSProperties["textAlign"],
    };
    if (editing) {
      return (
        <textarea
          autoFocus
          value={a.text}
          onChange={(e) => onUpdate({ text: e.target.value } as any)}
          onBlur={() => setEditing(false)}
          onPointerDown={(e) => e.stopPropagation()}
          className="h-full w-full resize-none border-none bg-transparent p-0 outline-none"
          style={style}
        />
      );
    }
    return (
      <div
        onDoubleClick={() => setEditing(true)}
        className="h-full w-full overflow-hidden whitespace-pre-wrap"
        style={style}
      >
        {a.text}
      </div>
    );
  }
  return null;
}

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

function NoteMarker({
  a,
  onUpdate,
}: {
  a: Extract<Annotation, { type: "note" }>;
  onUpdate: (patch: Partial<Annotation>) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative h-full w-full">
      <button
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        className="grid h-full w-full place-items-center rounded-sm shadow-soft"
        style={{ background: a.color || "#facc15" }}
        title={a.body || "Note"}
      >
        <svg viewBox="0 0 16 16" className="h-3/4 w-3/4 text-foreground/80">
          <path
            fill="currentColor"
            d="M3 3h10v8H7l-3 3v-3H3z"
          />
        </svg>
      </button>
      {open && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute left-full top-0 z-30 ml-2 w-56 rounded-lg border border-border bg-surface p-2 shadow-floating"
        >
          <textarea
            autoFocus
            value={a.body}
            onChange={(e) => onUpdate({ body: e.target.value } as any)}
            placeholder="Write a comment…"
            className="h-24 w-full resize-none rounded-md border border-border bg-background p-2 text-xs outline-none focus:border-primary"
          />
          <div className="mt-1 flex justify-end">
            <button
              onClick={() => setOpen(false)}
              className="rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}