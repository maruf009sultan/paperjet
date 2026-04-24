import { useState } from "react";
import { toast } from "sonner";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { compressPdf, downloadBlob, flattenPdf, readBytes } from "@/lib/pdf-engine";

type Variant = "compress" | "flatten";

export default function SimpleProcessTool({ variant }: { variant: Variant }) {
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array; size: number; original: number } | null>(null);
  const [quality, setQuality] = useState(0.7);

  const run = async () => {
    if (!files[0]) return;
    setLoading(true);
    setResult(null);
    try {
      const bytes = await readBytes(files[0]);
      const out =
        variant === "compress"
          ? await compressPdf(bytes, { quality, dpi: 110 })
          : await flattenPdf(bytes);
      const base = files[0].name.replace(/\.pdf$/i, "");
      setResult({
        name: `${base}-${variant}.pdf`,
        bytes: out,
        size: out.byteLength,
        original: bytes.byteLength,
      });
      toast.success(variant === "compress" ? "Compressed!" : "Flattened!");
    } catch (e) {
      console.error(e);
      toast.error("Failed. Make sure the PDF isn't password-protected.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <Dropzone
        accept="application/pdf,.pdf"
        onFiles={(f) => {
          setFiles(f.slice(0, 1));
          setResult(null);
        }}
        files={files}
        onRemove={() => setFiles([])}
      />

      {variant === "compress" && files[0] && (
        <div className="mx-6 mb-2 rounded-2xl border border-border bg-canvas/40 p-5">
          <label className="mb-2 block text-sm font-medium">Quality</label>
          <input
            type="range"
            min={0.3}
            max={0.95}
            step={0.05}
            value={quality}
            onChange={(e) => setQuality(Number(e.target.value))}
            className="w-full accent-[hsl(var(--primary))]"
          />
          <div className="mt-1 flex justify-between text-xs text-muted-foreground">
            <span>Smaller file</span>
            <span>{Math.round(quality * 100)}%</span>
            <span>Higher quality</span>
          </div>
        </div>
      )}

      {result && (
        <div className="mx-6 my-4 rounded-2xl border border-border bg-accent/40 p-4 text-sm">
          Saved <strong>{Math.max(0, Math.round(((result.original - result.size) / result.original) * 100))}%</strong> ·{" "}
          {(result.original / 1024).toFixed(0)} KB → {(result.size / 1024).toFixed(0)} KB
        </div>
      )}

      <ResultBar
        loading={loading}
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