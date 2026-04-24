import { useState } from "react";
import { toast } from "sonner";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob, extractTextPerPage, readBytes } from "@/lib/pdf-engine";

export default function PdfToTextTool() {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState("");
  const [result, setResult] = useState<{ name: string; blob: Blob } | null>(null);

  const run = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const pages = await extractTextPerPage(await readBytes(file));
      const joined = pages.map((p, i) => `--- Page ${i + 1} ---\n${p}`).join("\n\n");
      setText(joined);
      setResult({
        name: file.name.replace(/\.pdf$/i, "") + ".txt",
        blob: new Blob([joined], { type: "text/plain" }),
      });
      toast.success("Extracted!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      <Dropzone accept="application/pdf,.pdf" onFiles={(f) => { setFile(f[0]); setResult(null); setText(""); }} files={file ? [file] : []} onRemove={() => setFile(null)} />
      {text && (
        <pre className="mx-6 mb-4 max-h-80 overflow-auto rounded-2xl border border-border bg-canvas/40 p-4 text-xs scrollbar-thin whitespace-pre-wrap">
{text.slice(0, 5000)}{text.length > 5000 ? "\n…" : ""}
        </pre>
      )}
      <ResultBar
        loading={loading} resultName={result?.name}
        onDownload={() => result && downloadBlob(result.blob, result.name, "text/plain")}
        onPrimary={run} primaryLabel="Extract text"
        disabled={!file}
        onReset={() => { setFile(null); setText(""); setResult(null); }}
      />
    </div>
  );
}