import { useState } from "react";
import { toast } from "sonner";
import { Document, Packer, Paragraph, TextRun, PageBreak } from "docx";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob, extractTextPerPage, readBytes } from "@/lib/pdf-engine";

export default function PdfToWordTool() {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; blob: Blob } | null>(null);

  const run = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const pages = await extractTextPerPage(await readBytes(file));
      const children: Paragraph[] = [];
      pages.forEach((p, i) => {
        p.split("\n").forEach((line) => {
          children.push(new Paragraph({ children: [new TextRun(line)] }));
        });
        if (i < pages.length - 1) children.push(new Paragraph({ children: [new PageBreak()] }));
      });
      const doc = new Document({ sections: [{ children }] });
      const blob = await Packer.toBlob(doc);
      setResult({ name: file.name.replace(/\.pdf$/i, "") + ".docx", blob });
      toast.success("Converted!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      <Dropzone accept="application/pdf,.pdf" onFiles={(f) => { setFile(f[0]); setResult(null); }} files={file ? [file] : []} onRemove={() => setFile(null)} />
      <p className="px-6 pb-3 text-xs text-muted-foreground">Layout-preserving Word export uses extracted text. Tables and complex layouts may flow differently.</p>
      <ResultBar
        loading={loading} resultName={result?.name}
        onDownload={() => result && downloadBlob(result.blob, result.name, result.blob.type)}
        onPrimary={run} primaryLabel="Convert to Word"
        disabled={!file}
        onReset={() => { setFile(null); setResult(null); }}
      />
    </div>
  );
}