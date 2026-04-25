import { useState } from "react";
import { toast } from "sonner";
import { Lock } from "lucide-react";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob, readBytes, unlockPdf } from "@/lib/pdf-engine";
import { decryptPdf } from "@/lib/qpdf";

export default function UnlockTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pwd, setPwd] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  const run = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const bytes = await readBytes(file);
      let out: Uint8Array;
      try {
        // Lossless: removes encryption while keeping vector text/images intact.
        out = await decryptPdf(bytes, pwd);
      } catch {
        // Fallback: rasterise via pdf.js if qpdf chokes on the format.
        out = await unlockPdf(bytes, pwd);
      }
      setResult({ name: file.name.replace(/\.pdf$/i, "") + "-unlocked.pdf", bytes: out });
      toast.success("Unlocked!");
    } catch (e) { console.error(e); toast.error("Wrong password or unsupported encryption."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      <Dropzone accept="application/pdf,.pdf" onFiles={(f) => { setFile(f[0]); setResult(null); }} files={file ? [file] : []} onRemove={() => setFile(null)} />
      {file && (
        <div className="mx-6 mb-4 rounded-2xl border border-border bg-canvas/40 p-5">
          <label className="mb-2 flex items-center gap-2 text-sm font-medium"><Lock className="h-4 w-4" /> Password</label>
          <input
            type="password" value={pwd} onChange={(e) => setPwd(e.target.value)}
            placeholder="Leave blank if there's no owner password"
            className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none"
          />
        </div>
      )}
      <ResultBar
        loading={loading} resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run} primaryLabel="Unlock"
        disabled={!file}
        onReset={() => { setFile(null); setPwd(""); setResult(null); }}
      />
    </div>
  );
}