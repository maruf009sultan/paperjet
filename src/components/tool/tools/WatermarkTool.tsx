import { useState } from "react";
import { toast } from "sonner";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob, readBytes, watermarkPdf } from "@/lib/pdf-engine";

export default function WatermarkTool() {
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("CONFIDENTIAL");
  const [opacity, setOpacity] = useState(0.18);
  const [rotation, setRotation] = useState(-30);
  const [size, setSize] = useState(80);
  const [color, setColor] = useState("#1f2937");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  const run = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const out = await watermarkPdf(await readBytes(file), {
        text, opacity, rotation, fontSize: size, color,
      });
      setResult({ name: file.name.replace(/\.pdf$/i, "") + "-watermarked.pdf", bytes: out });
      toast.success("Watermarked!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      <Dropzone
        accept="application/pdf,.pdf"
        onFiles={(f) => { setFile(f[0]); setResult(null); }}
        files={file ? [file] : []}
        onRemove={() => setFile(null)}
      />
      {file && (
        <div className="mx-6 mb-4 grid gap-5 rounded-2xl border border-border bg-canvas/40 p-5 md:grid-cols-2">
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-sm font-medium">Text</label>
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Color</label>
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="h-10 w-full cursor-pointer rounded-lg border border-input bg-surface"
              />
            </div>
          </div>
          <div className="space-y-3">
            <Range label={`Opacity ${Math.round(opacity * 100)}%`} value={opacity} min={0.05} max={1} step={0.05} onChange={setOpacity} />
            <Range label={`Rotation ${rotation}°`} value={rotation} min={-90} max={90} step={5} onChange={setRotation} />
            <Range label={`Size ${size}pt`} value={size} min={20} max={200} step={4} onChange={setSize} />
          </div>
          <div className="md:col-span-2 grid place-items-center rounded-xl border border-dashed border-border bg-white p-8">
            <div
              className="select-none font-display font-bold"
              style={{
                color, opacity, fontSize: size / 2, transform: `rotate(${rotation}deg)`,
              }}
            >
              {text || "Preview"}
            </div>
          </div>
        </div>
      )}
      <ResultBar
        loading={loading}
        resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run}
        primaryLabel="Add watermark"
        disabled={!file || !text}
        onReset={() => { setFile(null); setResult(null); }}
      />
    </div>
  );
}

function Range({ label, value, min, max, step, onChange }: any) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium">{label}</label>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[hsl(var(--primary))]"
      />
    </div>
  );
}