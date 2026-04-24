import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, Link2, Mail } from "lucide-react";
import { Dropzone } from "../Dropzone";

export default function ShareTool() {
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");

  useEffect(() => {
    if (!file) { setUrl(""); return; }
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  const copy = async () => {
    await navigator.clipboard.writeText(url);
    toast.success("Link copied (works only in this browser tab).");
  };

  return (
    <div className="p-2">
      {!file && <Dropzone accept="application/pdf,.pdf" onFiles={(f) => setFile(f[0])} />}
      {file && (
        <div className="m-6 space-y-4 rounded-2xl border border-border bg-canvas/40 p-6">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-primary text-primary-foreground">
              <Link2 className="h-5 w-5" />
            </div>
            <div>
              <div className="font-display font-semibold">Temporary link</div>
              <div className="text-xs text-muted-foreground">
                Lives only in this browser tab. Closing it revokes the link — your PDF is never uploaded.
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <input readOnly value={url} className="flex-1 truncate rounded-lg border border-input bg-surface px-3 py-2 text-xs font-mono" />
            <button onClick={copy} className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90">
              <Copy className="h-3.5 w-3.5" /> Copy
            </button>
          </div>
          <div className="flex gap-2">
            <a
              href={url} target="_blank" rel="noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium hover:bg-accent"
            >Open in new tab</a>
            <a
              href={`mailto:?subject=${encodeURIComponent(file.name)}&body=${encodeURIComponent("Attached PDF: " + file.name)}`}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium hover:bg-accent"
            ><Mail className="h-4 w-4" /> Email</a>
          </div>
          <p className="text-xs text-muted-foreground">
            Want a permanent link or remote access? You'd need to upload — Paperjet keeps everything offline by design.
          </p>
        </div>
      )}
    </div>
  );
}