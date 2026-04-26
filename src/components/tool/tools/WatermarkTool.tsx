import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Image as ImageIcon, Type, X } from "lucide-react";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob, loadPdfJs, readBytes, renderPageToCanvas, watermarkPdf } from "@/lib/pdf-engine";

type Mode = "text" | "image";
type Position = "center" | "tile" | "top-left" | "top-right" | "bottom-left" | "bottom-right";

const POSITIONS: { id: Position; label: string }[] = [
  { id: "center", label: "Center" },
  { id: "tile", label: "Tile" },
  { id: "top-left", label: "Top-Left" },
  { id: "top-right", label: "Top-Right" },
  { id: "bottom-left", label: "Bot-Left" },
  { id: "bottom-right", label: "Bot-Right" },
];

export default function WatermarkTool() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [pageCount, setPageCount] = useState(0);
  const [mode, setMode] = useState<Mode>("text");
  const [text, setText] = useState("CONFIDENTIAL");
  const [imageUrl, setImageUrl] = useState<string>("");
  const [opacity, setOpacity] = useState(0.2);
  const [rotation, setRotation] = useState(-30);
  const [size, setSize] = useState(80);
  const [color, setColor] = useState("#1f2937");
  const [position, setPosition] = useState<Position>("center");
  const [rangeMode, setRangeMode] = useState<"all" | "custom">("all");
  const [rangeFrom, setRangeFrom] = useState(1);
  const [rangeTo, setRangeTo] = useState(1);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  useEffect(() => {
    if (!file) return;
    (async () => {
      const b = await readBytes(file);
      const pdf = await loadPdfJs(b);
      setPageCount(pdf.numPages);
      setRangeTo(pdf.numPages);
      const c = await renderPageToCanvas(pdf, 1, 1);
      setPreviewUrl(c.toDataURL("image/jpeg", 0.85));
    })();
  }, [file]);

  const onImage = (f: FileList | null) => {
    const img = f?.[0]; if (!img) return;
    const reader = new FileReader();
    reader.onload = () => setImageUrl(String(reader.result));
    reader.readAsDataURL(img);
  };

  const run = async () => {
    if (!file) return;
    if (mode === "text" && !text.trim()) { toast.error("Enter watermark text."); return; }
    if (mode === "image" && !imageUrl) { toast.error("Upload an image."); return; }
    setLoading(true);
    try {
      const out = await watermarkPdf(await readBytes(file), {
        text: mode === "text" ? text : undefined,
        imageDataUrl: mode === "image" ? imageUrl : undefined,
        opacity, rotation, fontSize: size, color, position,
        pageRange: rangeMode === "custom" ? { from: rangeFrom, to: rangeTo } : undefined,
      });
      setResult({ name: file.name.replace(/\.pdf$/i, "") + "-watermarked.pdf", bytes: out });
      toast.success("Watermarked!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  // Live preview overlay positions (rough)
  const overlayPositions = (): Array<{ left: string; top: string }> => {
    if (position === "tile")
      return Array.from({ length: 9 }).map((_, i) => ({
        left: `${((i % 3) + 1) * 25}%`, top: `${(Math.floor(i / 3) + 1) * 25}%`,
      }));
    if (position === "top-left") return [{ left: "12%", top: "10%" }];
    if (position === "top-right") return [{ left: "88%", top: "10%" }];
    if (position === "bottom-left") return [{ left: "12%", top: "90%" }];
    if (position === "bottom-right") return [{ left: "88%", top: "90%" }];
    return [{ left: "50%", top: "50%" }];
  };

  return (
    <div>
      {!file && <Dropzone accept="application/pdf,.pdf" onFiles={(f) => setFile(f[0])} />}
      {file && (
        <div className="grid gap-6 p-6 lg:grid-cols-[1fr_360px]">
          <div>
            <div className="mb-3 text-xs font-medium text-muted-foreground">Live preview · page 1 of {pageCount}</div>
            <div className="relative mx-auto max-w-md overflow-hidden rounded-xl border border-border bg-white pdf-page-shadow">
              {previewUrl && <img src={previewUrl} alt="" className="block w-full" />}
              {overlayPositions().map((pos, i) => (
                <div key={i}
                  className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 select-none"
                  style={{ left: pos.left, top: pos.top, opacity, transform: `translate(-50%, -50%) rotate(${rotation}deg)` }}>
                  {mode === "text" ? (
                    <span className="font-display font-bold whitespace-nowrap" style={{ color, fontSize: position === "tile" ? size / 5 : size / 3 }}>{text || "Preview"}</span>
                  ) : imageUrl ? (
                    <img src={imageUrl} alt="" style={{ width: position === "tile" ? 70 : 140 }} />
                  ) : null}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex gap-2 rounded-xl bg-surface p-1">
              <button onClick={() => setMode("text")}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${mode === "text" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>
                <Type className="h-3.5 w-3.5" /> Text
              </button>
              <button onClick={() => setMode("image")}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${mode === "image" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>
                <ImageIcon className="h-3.5 w-3.5" /> Image
              </button>
            </div>

            {mode === "text" ? (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">Text</label>
                  <input value={text} onChange={(e) => setText(e.target.value)}
                    className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none" />
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs font-medium text-muted-foreground">Color</label>
                  <input type="color" value={color} onChange={(e) => setColor(e.target.value)}
                    className="h-9 flex-1 cursor-pointer rounded-lg border border-input bg-surface" />
                </div>
                <Range label={`Size ${size}pt`} value={size} min={20} max={200} step={4} onChange={setSize} />
              </>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Image</label>
                {imageUrl ? (
                  <div className="relative rounded-lg border border-border bg-canvas/40 p-3">
                    <img src={imageUrl} alt="" className="mx-auto max-h-32" />
                    <button onClick={() => setImageUrl("")} className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-background/80 hover:bg-destructive/20">
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-canvas/40 py-6 text-sm text-muted-foreground hover:border-primary/40">
                    <ImageIcon className="h-4 w-4" /> Click to upload PNG/JPG
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => onImage(e.target.files)} />
                  </label>
                )}
              </div>
            )}

            <div>
              <div className="mb-1.5 text-xs font-medium text-muted-foreground">Position</div>
              <div className="grid grid-cols-3 gap-1.5">
                {POSITIONS.map((p) => (
                  <button key={p.id} onClick={() => setPosition(p.id)}
                    className={`rounded-md px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider transition ${position === p.id ? "bg-primary text-primary-foreground" : "bg-surface text-muted-foreground hover:text-foreground"}`}>
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <Range label={`Opacity ${Math.round(opacity * 100)}%`} value={opacity} min={0.05} max={1} step={0.05} onChange={setOpacity} />
            <Range label={`Rotation ${rotation}°`} value={rotation} min={-90} max={90} step={5} onChange={setRotation} />

            <div>
              <div className="mb-1.5 text-xs font-medium text-muted-foreground">Apply to pages</div>
              <div className="flex gap-2">
                <button onClick={() => setRangeMode("all")}
                  className={`flex-1 rounded-md px-2 py-1.5 text-xs font-semibold ${rangeMode === "all" ? "bg-primary text-primary-foreground" : "bg-surface text-muted-foreground"}`}>All {pageCount}</button>
                <button onClick={() => setRangeMode("custom")}
                  className={`flex-1 rounded-md px-2 py-1.5 text-xs font-semibold ${rangeMode === "custom" ? "bg-primary text-primary-foreground" : "bg-surface text-muted-foreground"}`}>Range</button>
              </div>
              {rangeMode === "custom" && (
                <div className="mt-2 flex items-center gap-2 text-xs">
                  <input type="number" min={1} max={pageCount} value={rangeFrom} onChange={(e) => setRangeFrom(Number(e.target.value))}
                    className="w-20 rounded-md border border-input bg-surface px-2 py-1.5" />
                  <span className="text-muted-foreground">to</span>
                  <input type="number" min={1} max={pageCount} value={rangeTo} onChange={(e) => setRangeTo(Number(e.target.value))}
                    className="w-20 rounded-md border border-input bg-surface px-2 py-1.5" />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      <ResultBar
        loading={loading} resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run} primaryLabel="Add watermark" disabled={!file}
        onReset={() => { setFile(null); setPreviewUrl(""); setImageUrl(""); setResult(null); }}
      />
    </div>
  );
}

function Range({ label, value, min, max, step, onChange }: any) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-muted-foreground">{label}</label>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[hsl(var(--primary))]" />
    </div>
  );
}
