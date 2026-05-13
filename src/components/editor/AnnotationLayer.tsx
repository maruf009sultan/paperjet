import { useEffect, useRef, useState } from "react";
import { useEditor, useEditorActions, uid } from "@/lib/editor-store";
import type { Annotation } from "@/lib/types";
import { stampStyle, todayStr } from "@/lib/stamps";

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
  const [guides, setGuides] = useState<{ v: number[]; h: number[] }>({ v: [], h: [] });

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
    if (tool === "stamp") {
      const style = stampStyle("approved");
      const w = 0.18;
      const h = 0.06;
      const ann: Annotation = {
        id: uid(),
        type: "stamp",
        pageIndex,
        x: Math.max(0, Math.min(1 - w, p.x - w / 2)),
        y: Math.max(0, Math.min(1 - h, p.y - h / 2)),
        w,
        h,
        color: style.color,
        rotation: style.rotation,
        preset: "approved",
        label: style.label,
        showDate: true,
        dateText: todayStr(),
      };
      add(ann);
      return;
    }
    if (tool === "form-check") {
      const w = 0.025;
      const h = (w * width) / height; // square in screen px
      const idx = (doc?.annotations.filter((a) => a.type === "form-check").length || 0) + 1;
      add({
        id: uid(),
        type: "form-check",
        pageIndex,
        x: Math.max(0, Math.min(1 - w, p.x - w / 2)),
        y: Math.max(0, Math.min(1 - h, p.y - h / 2)),
        w,
        h,
        name: `check_${idx}`,
        checked: false,
        color: "#111827",
      });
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
      } else if (tool === "link") {
        const url = window.prompt("Link URL", "https://");
        if (url && /^[a-z]+:\/\//i.test(url)) {
          add({
            id: uid(),
            type: "link",
            pageIndex,
            x: minX,
            y: minY,
            w,
            h,
            color: "#3b82f6",
            url,
          });
        }
      } else if (tool === "line") {
        // Direction: 1 = TL→BR, -1 = TR→BL based on drag deltas
        const dx = drag.curX - drag.startX;
        const dy = drag.curY - drag.startY;
        const dir: 1 | -1 = dx * dy >= 0 ? 1 : -1;
        add({
          id: uid(),
          type: "line",
          pageIndex,
          x: minX,
          y: minY,
          w,
          h,
          color,
          strokeWidth,
          arrow: false,
          dir,
        });
      } else if (tool === "measure") {
        const dx = drag.curX - drag.startX;
        const dy = drag.curY - drag.startY;
        const dir: 1 | -1 = dx * dy >= 0 ? 1 : -1;
        add({
          id: uid(),
          type: "measure",
          pageIndex,
          x: minX,
          y: minY,
          w,
          h,
          color: color || "#0ea5e9",
          strokeWidth,
          dir,
          unit: "in",
          scale: 1 / 72,
          precision: 2,
        });
      } else if (tool === "form-text") {
        const idx = (doc?.annotations.filter((a) => a.type === "form-text").length || 0) + 1;
        add({
          id: uid(),
          type: "form-text",
          pageIndex,
          x: minX,
          y: minY,
          w: Math.max(0.05, w),
          h: Math.max(0.025, h),
          name: `field_${idx}`,
          defaultValue: "",
          fontSize: 12,
          color: "#111827",
        });
      } else if (tool === "redact") {
        add({
          id: uid(),
          type: "redact",
          pageIndex,
          x: minX,
          y: minY,
          w,
          h,
          color: "#000000",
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
          siblings={annots}
          onGuidesChange={setGuides}
        />
      ))}
      {(guides.v.length > 0 || guides.h.length > 0) && (
        <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
          {guides.v.map((vx, i) => (
            <line
              key={`v${i}`}
              x1={`${vx * 100}%`}
              x2={`${vx * 100}%`}
              y1="0"
              y2="100%"
              stroke="hsl(var(--primary))"
              strokeDasharray="4 3"
              strokeWidth={1}
            />
          ))}
          {guides.h.map((hy, i) => (
            <line
              key={`h${i}`}
              x1="0"
              x2="100%"
              y1={`${hy * 100}%`}
              y2={`${hy * 100}%`}
              stroke="hsl(var(--primary))"
              strokeDasharray="4 3"
              strokeWidth={1}
            />
          ))}
        </svg>
      )}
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
            borderStyle: tool === "link" ? "dashed" : "solid",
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
  siblings,
  onGuidesChange,
}: {
  a: Annotation;
  width: number;
  height: number;
  selected: boolean;
  onSelect: () => void;
  onUpdate: (patch: Partial<Annotation>) => void;
  siblings: Annotation[];
  onGuidesChange: (g: { v: number[]; h: number[] }) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(false);

  const startDrag = (e: React.PointerEvent, mode: "move" | "resize") => {
    e.stopPropagation();
    onSelect();
    const startClient = { x: e.clientX, y: e.clientY };
    const start = { x: a.x, y: a.y, w: a.w, h: a.h };
    const parent = ref.current!.parentElement!.getBoundingClientRect();
    const others = siblings.filter((s) => s.id !== a.id);
    const SNAP = 0.006;
    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - startClient.x) / parent.width;
      const dy = (ev.clientY - startClient.y) / parent.height;
      if (mode === "move") {
        let nx = clamp(start.x + dx, 0, 1 - a.w);
        let ny = clamp(start.y + dy, 0, 1 - a.h);
        const vGuides: number[] = [];
        const hGuides: number[] = [];
        // Snap horizontal (X) edges/centers
        const myXs = [nx, nx + a.w / 2, nx + a.w];
        for (const s of others) {
          for (const sx of [s.x, s.x + s.w / 2, s.x + s.w]) {
            for (let i = 0; i < myXs.length; i++) {
              if (Math.abs(myXs[i] - sx) < SNAP) {
                const offset = i === 0 ? 0 : i === 1 ? a.w / 2 : a.w;
                nx = sx - offset;
                vGuides.push(sx);
              }
            }
          }
        }
        const myYs = [ny, ny + a.h / 2, ny + a.h];
        for (const s of others) {
          for (const sy of [s.y, s.y + s.h / 2, s.y + s.h]) {
            for (let i = 0; i < myYs.length; i++) {
              if (Math.abs(myYs[i] - sy) < SNAP) {
                const offset = i === 0 ? 0 : i === 1 ? a.h / 2 : a.h;
                ny = sy - offset;
                hGuides.push(sy);
              }
            }
          }
        }
        onGuidesChange({
          v: Array.from(new Set(vGuides)),
          h: Array.from(new Set(hGuides)),
        });
        onUpdate({ x: nx, y: ny });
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
      onGuidesChange({ v: [], h: [] });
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
    transform: a.rotation ? `rotate(${a.rotation}deg)` : undefined,
    transformOrigin: "center center",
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
  if (a.type === "form-text") {
    return (
      <div className="relative h-full w-full">
        <div
          className="flex h-full w-full items-center rounded-sm border bg-[hsl(217_91%_60%/0.04)] px-1.5 text-foreground"
          style={{
            borderColor: a.color || "#3b82f6",
            fontSize: `${Math.max(8, a.fontSize)}px`,
            color: a.color || "#111827",
          }}
        >
          {a.defaultValue || (
            <span className="text-muted-foreground/70">{a.placeholder || a.name}</span>
          )}
        </div>
        <span className="pointer-events-none absolute -top-4 left-0 max-w-full truncate rounded bg-primary px-1.5 py-0.5 text-[9px] font-medium text-primary-foreground">
          {a.name}
        </span>
      </div>
    );
  }
  if (a.type === "form-check") {
    return (
      <div
        className="flex h-full w-full items-center justify-center rounded-sm border bg-background"
        style={{ borderColor: a.color || "#111827", color: a.color || "#111827" }}
      >
        {a.checked && (
          <svg viewBox="0 0 16 16" className="h-3/4 w-3/4">
            <path
              d="M3 8.5l3.2 3L13 4.5"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </svg>
        )}
      </div>
    );
  }
  if (a.type === "measure") {
    const x1 = a.dir === 1 ? 0 : 100;
    const x2 = a.dir === 1 ? 100 : 0;
    // distance in PDF points (assume page ≈ width px @ 1pt = width/pdfPw — for label we use box geometry × scale already)
    const pxLen = Math.hypot(a.w * width, a.h * height);
    // points per px ≈ 1 (since width is already in pdf points when fit); we treat width as points
    const pdfPts = Math.hypot(a.w * width, a.h * height);
    const value = pdfPts * (a.scale || 1);
    const label = `${value.toFixed(a.precision ?? 2)} ${a.unit}`;
    return (
      <svg className="absolute inset-0 h-full w-full overflow-visible">
        <line
          x1={`${x1}%`}
          y1="0"
          x2={`${x2}%`}
          y2="100%"
          stroke={a.color}
          strokeWidth={a.strokeWidth}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        {/* End ticks */}
        <circle cx={x1 === 0 ? 0 : "100%"} cy={0} r={3} fill={a.color} />
        <circle cx={x2 === 0 ? 0 : "100%"} cy={"100%" as any} r={3} fill={a.color} />
        <foreignObject x="0" y="0" width="100%" height="100%" style={{ overflow: "visible" }}>
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2 rounded-md px-1.5 py-0.5 text-[10px] font-semibold tabular-nums shadow-soft"
            style={{
              left: "50%",
              top: "50%",
              background: a.color,
              color: "white",
            }}
          >
            {label}
          </div>
        </foreignObject>
      </svg>
    );
  }
  if (a.type === "stamp") {
    return (
      <div
        className="grid h-full w-full place-items-center select-none"
        style={{
          border: `3px solid ${a.color}`,
          borderRadius: 6,
          color: a.color,
          fontFamily: "Helvetica, sans-serif",
          fontWeight: 800,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          background: "transparent",
          padding: "2% 4%",
          lineHeight: 1.05,
        }}
      >
        <div className="text-center" style={{ fontSize: `min(${Math.round(height * a.h * 0.5)}px, 4vw)` }}>
          {a.label}
          {a.showDate && a.dateText && (
            <div style={{ fontSize: "0.45em", fontWeight: 600, letterSpacing: "0.05em", marginTop: 2 }}>
              {a.dateText}
            </div>
          )}
        </div>
      </div>
    );
  }
  if (a.type === "redact") {
    return (
      <div
        className="flex h-full w-full items-center justify-center bg-black text-white"
        style={{ fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase" }}
      >
        {a.label}
      </div>
    );
  }
  if (a.type === "line") {
    const x1 = a.dir === 1 ? 0 : 100;
    const x2 = a.dir === 1 ? 100 : 0;
    const arrowId = `arrow-${a.id}`;
    return (
      <svg className="absolute inset-0 h-full w-full overflow-visible">
        {a.arrow && (
          <defs>
            <marker id={arrowId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill={a.color} />
            </marker>
          </defs>
        )}
        <line
          x1={`${x1}%`}
          y1="0"
          x2={`${x2}%`}
          y2="100%"
          stroke={a.color}
          strokeWidth={a.strokeWidth}
          strokeLinecap="round"
          markerEnd={a.arrow ? `url(#${arrowId})` : undefined}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    );
  }
  if (a.type === "link") {
    return (
      <a
        href={a.url}
        target="_blank"
        rel="noreferrer"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          // Allow ⌘/Ctrl-click to open; otherwise let select happen
          if (!(e.metaKey || e.ctrlKey)) e.preventDefault();
        }}
        title={a.url}
        className="block h-full w-full border border-dashed text-[10px] text-primary"
        style={{ borderColor: a.color || "#3b82f6", background: "hsl(217 91% 60% / 0.06)" }}
      >
        <span className="pointer-events-none absolute -top-4 left-0 max-w-full truncate rounded bg-primary px-1.5 py-0.5 text-[9px] font-medium text-primary-foreground">
          {a.url}
        </span>
      </a>
    );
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