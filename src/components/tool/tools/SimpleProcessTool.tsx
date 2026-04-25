import { useState } from "react";
import { toast } from "sonner";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { compressPdf, compressPdfToTarget, downloadBlob, flattenPdf, readBytes } from "@/lib/pdf-engine";

type Variant = "compress" | "flatten";
type Preset = "low" | "medium" | "high" | "custom" | "target";

const PRESETS: Record<Exclude<Preset, "custom" | "target">, { dpi: number; quality: number; label: string; hint: string }> = {
  low:    { dpi: 72,  quality: 0.5,  label: "Low",    hint: "Smallest file · email-friendly" },
  medium: { dpi: 110, quality: 0.7,  label: "Medium", hint: "Balanced quality · recommended" },
  high:   { dpi: 150, quality: 0.85, label: "High",   hint: "Crisp text · larger file" },
};

export default function SimpleProcessTool({ variant }: { variant: Variant }) {
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressInfo, setProgressInfo] = useState("");
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array; size: number; original: number; meta?: string } | null>(null);
  const [preset, setPreset] = useState<Preset>("medium");
  const [quality, setQuality] = useState(0.7);
  const [dpi, setDpi] = useState(110);
  const [targetKb, setTargetKb] = useState(500);

  const run = async () => {
    if (!files[0]) return;
    setLoading(true); setResult(null); setProgress(0); setProgressInfo("");
    try {
      const bytes = await readBytes(files[0]);
      let out: Uint8Array;
      let meta: string | undefined;
      if (variant === "flatten") {
        out = await flattenPdf(bytes);
      } else if (preset === "target") {
        const r = await compressPdfToTarget(bytes, targetKb * 1024, (p, info) => {
          setProgress(p); setProgressInfo(info);
        });
        out = r.bytes;
        meta = `${r.dpi} DPI · q${Math.round(r.quality * 100)} · ${r.iterations} pass${r.iterations > 1 ? "es" : ""}`;
      } else {
        const cfg = preset === "custom" ? { dpi, quality } : PRESETS[preset];
        out = await compressPdf(bytes, cfg);
        meta = `${cfg.dpi} DPI · q${Math.round(cfg.quality * 100)}`;
      }
      const base = files[0].name.replace(/\.pdf$/i, "");
      setResult({
        name: `${base}-${variant}.pdf`,
        bytes: out, size: out.byteLength, original: bytes.byteLength, meta,
      });
      toast.success(variant === "compress" ? "Compressed!" : "Flattened!");
    } catch (e) {
      console.error(e);
      toast.error("Failed. Make sure the PDF isn't password-protected.");
    } finally { setLoading(false); }
  };

  const isCompress = variant === "compress";

  return (
    <div>
      <Dropzone
        accept="application/pdf,.pdf"
        onFiles={(f) => { setFiles(f.slice(0, 1)); setResult(null); }}
        files={files}
        onRemove={() => setFiles([])}
      />

      {isCompress && files[0] && (
        <div className="mx-6 mb-3 space-y-3 rounded-2xl border border-border bg-canvas/40 p-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {(["low", "medium", "high", "custom", "target"] as Preset[]).map((p) => (
              <button
                key={p}
                onClick={() => setPreset(p)}
                className={`rounded-xl border px-3 py-2 text-left text-xs transition ${preset === p ? "border-primary bg-primary/10 text-foreground" : "border-border bg-surface text-muted-foreground hover:text-foreground"}`}
              >
                <div className="font-semibold capitalize text-foreground">{p === "target" ? "Target size" : p}</div>
                <div className="text-[11px] opacity-70">
                  {p === "custom" ? "Tune DPI & quality" : p === "target" ? "Hit a size budget" : PRESETS[p].hint}
                </div>
              </button>
            ))}
          </div>

          {preset === "custom" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Quality · {Math.round(quality * 100)}%</label>
                <input type="range" min={0.3} max={0.95} step={0.05} value={quality} onChange={(e) => setQuality(+e.target.value)} className="w-full accent-[hsl(var(--primary))]" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">DPI · {dpi}</label>
                <input type="range" min={50} max={200} step={5} value={dpi} onChange={(e) => setDpi(+e.target.value)} className="w-full accent-[hsl(var(--primary))]" />
              </div>
            </div>
          )}

          {preset === "target" && (
            <div>
              <label className="mb-1 block text-xs font-medium">Target size · {targetKb} KB</label>
              <input type="range" min={50} max={5000} step={50} value={targetKb} onChange={(e) => setTargetKb(+e.target.value)} className="w-full accent-[hsl(var(--primary))]" />
              <div className="mt-1 text-[11px] text-muted-foreground">We'll iterate quality presets until we hit your budget — or get as close as possible.</div>
            </div>
          )}

          {loading && progressInfo && (
            <div className="rounded-lg bg-surface px-3 py-2 text-xs text-muted-foreground">{progressInfo} · {Math.round(progress * 100)}%</div>
          )}
        </div>
      )}

      {result && (
        <div className="mx-6 my-4 rounded-2xl border border-border bg-accent/40 p-4 text-sm">
          Saved <strong>{Math.max(0, Math.round(((result.original - result.size) / result.original) * 100))}%</strong> ·{" "}
          {(result.original / 1024).toFixed(0)} KB → {(result.size / 1024).toFixed(0)} KB
          {result.meta && <span className="ml-2 text-xs text-muted-foreground">({result.meta})</span>}
        </div>
      )}

      <ResultBar
        loading={loading}
        progress={loading ? progress : undefined}
        resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run}
        primaryLabel={variant === "compress" ? "Compress" : "Flatten"}
        disabled={!files[0]}
        onReset={() => { setFiles([]); setResult(null); }}
      />
    </div>
  );
}