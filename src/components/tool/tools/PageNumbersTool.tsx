import { useState } from "react";
import { toast } from "sonner";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { addPageNumbers, downloadBlob, readBytes } from "@/lib/pdf-engine";

const POSITIONS = [
  ["top-left", "top-center", "top-right"],
  ["bottom-left", "bottom-center", "bottom-right"],
] as const;

export default function PageNumbersTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pos, setPos] = useState<typeof POSITIONS[number][number]>("bottom-center");
  const [format, setFormat] = useState("{n}");
  const [size, setSize] = useState(11);
  const [start, setStart] = useState(1);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  const run = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const out = await addPageNumbers(await readBytes(file), {
        position: pos, format, fontSize: size, startAt: start,
      });
      setResult({ name: file.name.replace(/\.pdf$/i, "") + "-numbered.pdf", bytes: out });
      toast.success("Pages numbered!");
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
          <div>
            <div className="mb-2 text-sm font-medium">Position</div>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-border bg-surface p-2">
              {POSITIONS.flat().map((p) => (
                <button
                  key={p}
                  onClick={() => setPos(p)}
                  className={`aspect-[3/2] rounded-md text-[10px] font-semibold uppercase tracking-wider ${
                    pos === p ? "bg-primary text-primary-foreground" : "bg-canvas text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {p.replace("-", " ")}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-sm font-medium">Format</label>
              <input
                value={format}
                onChange={(e) => setFormat(e.target.value)}
                placeholder="{n} of {total}"
                className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none"
              />
              <p className="mt-1 text-xs text-muted-foreground">Use <code>{"{n}"}</code> for page #, <code>{"{total}"}</code> for count.</p>
            </div>
            <div className="flex gap-3">
              <div className="flex-1">
                <label className="mb-1 block text-sm font-medium">Font size</label>
                <input
                  type="number" min={6} max={48} value={size}
                  onChange={(e) => setSize(Number(e.target.value))}
                  className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>
              <div className="flex-1">
                <label className="mb-1 block text-sm font-medium">Start at</label>
                <input
                  type="number" min={0} value={start}
                  onChange={(e) => setStart(Number(e.target.value))}
                  className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>
      )}
      <ResultBar
        loading={loading}
        resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run}
        primaryLabel="Add page numbers"
        disabled={!file}
        onReset={() => { setFile(null); setResult(null); }}
      />
    </div>
  );
}