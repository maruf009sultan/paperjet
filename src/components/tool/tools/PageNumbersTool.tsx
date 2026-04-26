import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { addPageNumbers, downloadBlob, loadPdfJs, readBytes, renderPageToCanvas } from "@/lib/pdf-engine";

const POSITIONS = [
  ["top-left", "top-center", "top-right"],
  ["bottom-left", "bottom-center", "bottom-right"],
] as const;
type Pos = typeof POSITIONS[number][number];

const NUMBERING = [
  { id: "arabic", label: "1, 2, 3" },
  { id: "ROMAN", label: "I, II, III" },
  { id: "roman", label: "i, ii, iii" },
  { id: "ALPHA", label: "A, B, C" },
  { id: "alpha", label: "a, b, c" },
] as const;

const FONTS = [
  { id: "helvetica", label: "Helvetica" },
  { id: "times", label: "Times" },
  { id: "courier", label: "Courier" },
] as const;

export default function PageNumbersTool() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [pageCount, setPageCount] = useState(0);
  const [pos, setPos] = useState<Pos>("bottom-center");
  const [format, setFormat] = useState("{n}");
  const [size, setSize] = useState(11);
  const [start, setStart] = useState(1);
  const [numbering, setNumbering] = useState<typeof NUMBERING[number]["id"]>("arabic");
  const [font, setFont] = useState<typeof FONTS[number]["id"]>("helvetica");
  const [bold, setBold] = useState(false);
  const [color, setColor] = useState("#1a1f2e");
  const [margin, setMargin] = useState(28);
  const [rangeMode, setRangeMode] = useState<"all" | "custom">("all");
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(1);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  useEffect(() => {
    if (!file) return;
    (async () => {
      const b = await readBytes(file);
      const pdf = await loadPdfJs(b);
      setPageCount(pdf.numPages);
      setTo(pdf.numPages);
      const c = await renderPageToCanvas(pdf, 1, 1);
      setPreviewUrl(c.toDataURL("image/jpeg", 0.85));
    })();
  }, [file]);

  const formatPreview = () => {
    const n = formatNum(start, numbering);
    const t = formatNum(rangeMode === "custom" ? to - from + start : pageCount + start - 1, numbering);
    return format.replace(/\{n\}/g, n).replace(/\{total\}/g, t);
  };

  const run = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const out = await addPageNumbers(await readBytes(file), {
        position: pos, format, fontSize: size, startAt: start, numbering, fontFamily: font, bold, color, margin,
        range: rangeMode === "custom" ? { from, to } : undefined,
      });
      setResult({ name: file.name.replace(/\.pdf$/i, "") + "-numbered.pdf", bytes: out });
      toast.success("Pages numbered!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  const overlayStyle = (): React.CSSProperties => {
    const o: React.CSSProperties = { position: "absolute", color, fontWeight: bold ? 700 : 500, fontSize: size, fontFamily: font === "times" ? "serif" : font === "courier" ? "monospace" : "sans-serif" };
    const p = `${margin / 4}px`;
    if (pos.startsWith("top")) o.top = p; else o.bottom = p;
    if (pos.endsWith("left")) o.left = p;
    else if (pos.endsWith("right")) o.right = p;
    else { o.left = "50%"; o.transform = "translateX(-50%)"; }
    return o;
  };

  return (
    <div>
      {!file && <Dropzone accept="application/pdf,.pdf" onFiles={(f) => setFile(f[0])} />}
      {file && (
        <div className="grid gap-6 p-6 lg:grid-cols-[1fr_360px]">
          <div>
            <div className="mb-3 text-xs font-medium text-muted-foreground">Live preview · {pageCount} page{pageCount > 1 ? "s" : ""}</div>
            <div className="relative mx-auto max-w-md overflow-hidden rounded-xl border border-border bg-white pdf-page-shadow">
              {previewUrl && <img src={previewUrl} alt="" className="block w-full" />}
              <div style={overlayStyle()}>{formatPreview()}</div>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <div className="mb-1.5 text-xs font-medium text-muted-foreground">Position</div>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-border bg-surface p-2">
                {POSITIONS.flat().map((p) => (
                  <button key={p} onClick={() => setPos(p as Pos)}
                    className={`aspect-[3/2] rounded-md text-[9px] font-semibold uppercase tracking-wider ${pos === p ? "bg-primary text-primary-foreground" : "bg-canvas text-muted-foreground hover:text-foreground"}`}>
                    {p.replace("-", " ")}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Format</label>
              <input value={format} onChange={(e) => setFormat(e.target.value)}
                placeholder="{n} of {total}"
                className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm font-mono focus:border-primary focus:outline-none" />
              <p className="mt-1 text-[10px] text-muted-foreground">{`Use {n} for page #, {total} for count.`}</p>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-medium text-muted-foreground">Numbering style</div>
              <div className="grid grid-cols-5 gap-1">
                {NUMBERING.map((n) => (
                  <button key={n.id} onClick={() => setNumbering(n.id)}
                    className={`rounded-md px-1.5 py-1.5 text-[10px] font-semibold ${numbering === n.id ? "bg-primary text-primary-foreground" : "bg-surface text-muted-foreground hover:text-foreground"}`}>
                    {n.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">Font</label>
                <select value={font} onChange={(e) => setFont(e.target.value as any)}
                  className="w-full rounded-lg border border-input bg-surface px-2 py-2 text-sm">
                  {FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                </select>
              </div>
              <div className="flex items-end gap-2">
                <button onClick={() => setBold(!bold)}
                  className={`flex-1 rounded-lg border px-3 py-2 text-sm font-bold ${bold ? "border-primary bg-primary text-primary-foreground" : "border-input bg-surface"}`}>B</button>
                <input type="color" value={color} onChange={(e) => setColor(e.target.value)}
                  className="h-9 w-12 cursor-pointer rounded-lg border border-input bg-surface" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <Field label="Size">
                <input type="number" min={6} max={48} value={size} onChange={(e) => setSize(Number(e.target.value))}
                  className="w-full rounded-md border border-input bg-surface px-2 py-1.5 text-sm" />
              </Field>
              <Field label="Start at">
                <input type="number" value={start} onChange={(e) => setStart(Number(e.target.value))}
                  className="w-full rounded-md border border-input bg-surface px-2 py-1.5 text-sm" />
              </Field>
              <Field label="Margin">
                <input type="number" min={0} max={100} value={margin} onChange={(e) => setMargin(Number(e.target.value))}
                  className="w-full rounded-md border border-input bg-surface px-2 py-1.5 text-sm" />
              </Field>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-medium text-muted-foreground">Page range</div>
              <div className="flex gap-2">
                <button onClick={() => setRangeMode("all")}
                  className={`flex-1 rounded-md px-2 py-1.5 text-xs font-semibold ${rangeMode === "all" ? "bg-primary text-primary-foreground" : "bg-surface text-muted-foreground"}`}>All {pageCount}</button>
                <button onClick={() => setRangeMode("custom")}
                  className={`flex-1 rounded-md px-2 py-1.5 text-xs font-semibold ${rangeMode === "custom" ? "bg-primary text-primary-foreground" : "bg-surface text-muted-foreground"}`}>Range</button>
              </div>
              {rangeMode === "custom" && (
                <div className="mt-2 flex items-center gap-2 text-xs">
                  <input type="number" min={1} max={pageCount} value={from} onChange={(e) => setFrom(Number(e.target.value))}
                    className="w-20 rounded-md border border-input bg-surface px-2 py-1.5" />
                  <span className="text-muted-foreground">to</span>
                  <input type="number" min={1} max={pageCount} value={to} onChange={(e) => setTo(Number(e.target.value))}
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
        onPrimary={run} primaryLabel="Add page numbers" disabled={!file}
        onReset={() => { setFile(null); setPreviewUrl(""); setResult(null); }}
      />
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}

function formatNum(n: number, mode: string): string {
  if (mode === "arabic") return String(n);
  if (mode === "roman" || mode === "ROMAN") {
    if (n <= 0) return String(n);
    const map: [number, string][] = [[1000,"m"],[900,"cm"],[500,"d"],[400,"cd"],[100,"c"],[90,"xc"],[50,"l"],[40,"xl"],[10,"x"],[9,"ix"],[5,"v"],[4,"iv"],[1,"i"]];
    let s = ""; let v = n;
    for (const [val, sym] of map) while (v >= val) { s += sym; v -= val; }
    return mode === "ROMAN" ? s.toUpperCase() : s;
  }
  let v = n; let s = "";
  while (v > 0) { const r = (v - 1) % 26; s = String.fromCharCode(97 + r) + s; v = Math.floor((v - 1) / 26); }
  return mode === "ALPHA" ? s.toUpperCase() : s;
}
