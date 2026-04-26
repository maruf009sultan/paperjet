import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Pen, Type as TypeIcon, Plus, Trash2, Calendar as CalendarIcon } from "lucide-react";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { SignaturePad } from "../SignaturePad";
import { downloadBlob, loadPdfJs, readBytes, renderPageToCanvas } from "@/lib/pdf-engine";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

type SigKind = "signature" | "initials" | "date" | "text";
type Asset =
  | { id: string; kind: "signature" | "initials"; src: string; aspect: number; label: string }
  | { id: string; kind: "date" | "text"; text: string; label: string };

interface Placement {
  id: string;
  assetId: string;
  page: number;
  x: number; y: number;     // top-left, normalized 0..1
  w: number;                // normalized 0..1
  h?: number;               // for image assets only
  fontSize?: number;        // for text assets only
}

const SIG_FONTS = [
  { id: "cursive-1", label: "Mistral", css: '"Brush Script MT", cursive' },
  { id: "cursive-2", label: "Snell", css: '"Snell Roundhand", "Apple Chancery", cursive' },
  { id: "cursive-3", label: "Italic", css: '"Lucida Handwriting", "Segoe Script", cursive' },
];

export default function SignTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [previews, setPreviews] = useState<string[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [activeAsset, setActiveAsset] = useState<string | null>(null);
  const [placements, setPlacements] = useState<Placement[]>([]);
  const [tab, setTab] = useState<SigKind>("signature");
  const [typed, setTyped] = useState("");
  const [typedFont, setTypedFont] = useState(SIG_FONTS[0].css);
  const [drawn, setDrawn] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  useEffect(() => {
    if (!file) return;
    (async () => {
      const b = await readBytes(file);
      setBytes(b);
      const pdf = await loadPdfJs(b);
      const out: string[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const c = await renderPageToCanvas(pdf, i, 1);
        out.push(c.toDataURL("image/jpeg", 0.85));
      }
      setPreviews(out);
    })();
  }, [file]);

  const addImageAsset = async (src: string, kind: "signature" | "initials") => {
    const aspect = await imageAspect(src);
    const id = crypto.randomUUID();
    setAssets((a) => [...a, { id, kind, src, aspect, label: kind === "signature" ? "Signature" : "Initials" }]);
    setActiveAsset(id);
    toast.success(`${kind === "signature" ? "Signature" : "Initials"} ready — click on a page to place it.`);
  };

  const addTypedAsset = async () => {
    if (!typed.trim()) { toast.error("Type something first."); return; }
    const src = await renderTypedSignature(typed.trim(), typedFont);
    const aspect = await imageAspect(src);
    const id = crypto.randomUUID();
    setAssets((a) => [...a, { id, kind: tab === "initials" ? "initials" : "signature", src, aspect, label: typed.trim() }]);
    setActiveAsset(id);
    setTyped("");
  };

  const addTextAsset = (kind: "date" | "text", text: string) => {
    const id = crypto.randomUUID();
    setAssets((a) => [...a, { id, kind, text, label: kind === "date" ? "Date" : text.slice(0, 20) || "Text" }]);
    setActiveAsset(id);
  };

  const onPageClick = (page: number, e: React.MouseEvent<HTMLDivElement>) => {
    if (!activeAsset) { toast.message("Pick or create a signature on the left first."); return; }
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    const asset = assets.find((a) => a.id === activeAsset)!;
    const id = crypto.randomUUID();
    if (asset.kind === "signature" || asset.kind === "initials") {
      const w = asset.kind === "initials" ? 0.12 : 0.25;
      const h = w / asset.aspect;
      setPlacements((p) => [...p, { id, assetId: asset.id, page, x: Math.max(0, x - w / 2), y: Math.max(0, y - h / 2), w, h }]);
    } else {
      setPlacements((p) => [...p, { id, assetId: asset.id, page, x, y, w: 0.2, fontSize: 14 }]);
    }
  };

  const removePlacement = (id: string) => setPlacements((p) => p.filter((x) => x.id !== id));

  const startDrag = (id: string, e: React.PointerEvent, mode: "move" | "resize") => {
    e.stopPropagation();
    const target = (e.currentTarget as HTMLElement).closest(".pdf-page") as HTMLElement;
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const start = { x: e.clientX, y: e.clientY };
    const orig = placements.find((p) => p.id === id)!;
    const move = (ev: PointerEvent) => {
      const dxN = (ev.clientX - start.x) / rect.width;
      const dyN = (ev.clientY - start.y) / rect.height;
      setPlacements((arr) => arr.map((p) => {
        if (p.id !== id) return p;
        if (mode === "move") return { ...p, x: clamp01(orig.x + dxN), y: clamp01(orig.y + dyN) };
        const w = Math.max(0.04, Math.min(1 - orig.x, orig.w + dxN));
        const asset = assets.find((a) => a.id === orig.assetId)!;
        if ("aspect" in asset) return { ...p, w, h: w / asset.aspect };
        return { ...p, w, fontSize: Math.max(8, Math.min(48, (orig.fontSize || 14) * (1 + dxN * 4))) };
      }));
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };

  const run = async () => {
    if (!bytes) return;
    if (!placements.length) { toast.error("Place at least one item."); return; }
    setLoading(true);
    try {
      const doc = await PDFDocument.load(bytes);
      const helv = await doc.embedFont(StandardFonts.Helvetica);
      const cache = new Map<string, any>();
      for (const p of placements) {
        const asset = assets.find((a) => a.id === p.assetId); if (!asset) continue;
        const page = doc.getPages()[p.page]; if (!page) continue;
        const { width, height } = page.getSize();
        if (asset.kind === "signature" || asset.kind === "initials") {
          const aImg = asset as Extract<Asset, { src: string }>;
          let img = cache.get(asset.id);
          if (!img) {
            const data = aImg.src.split(",")[1];
            const u = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
            img = await doc.embedPng(u);
            cache.set(asset.id, img);
          }
          const w = p.w * width;
          const h = (p.h ?? p.w / aImg.aspect) * height;
          page.drawImage(img, { x: p.x * width, y: height - p.y * height - h, width: w, height: h });
        } else {
          const aTxt = asset as Extract<Asset, { text: string }>;
          const size = p.fontSize ?? 14;
          page.drawText(aTxt.text, {
            x: p.x * width, y: height - p.y * height - size, size, font: helv, color: rgb(0.06, 0.09, 0.16),
          });
        }
      }
      const out = await doc.save();
      setResult({ name: (file?.name.replace(/\.pdf$/i, "") || "doc") + "-signed.pdf", bytes: out });
      toast.success("Signed!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  const placementsByPage = useMemo(() => {
    const m: Record<number, Placement[]> = {};
    for (const p of placements) (m[p.page] ||= []).push(p);
    return m;
  }, [placements]);

  return (
    <div>
      {!file && <Dropzone accept="application/pdf,.pdf" onFiles={(f) => setFile(f[0])} />}
      {file && (
        <div className="grid gap-6 p-6 lg:grid-cols-[320px_1fr]">
          <div className="space-y-4">
            <div className="flex gap-1 rounded-lg bg-surface p-1">
              {([
                { id: "signature", label: "Signature", icon: Pen },
                { id: "initials", label: "Initials", icon: TypeIcon },
                { id: "date", label: "Date", icon: CalendarIcon },
                { id: "text", label: "Text", icon: Plus },
              ] as { id: SigKind; label: string; icon: any }[]).map((t) => (
                <button key={t.id} onClick={() => setTab(t.id)}
                  className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium ${tab === t.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                  {t.label}
                </button>
              ))}
            </div>

            {(tab === "signature" || tab === "initials") && (
              <div className="space-y-3 rounded-xl border border-border bg-canvas/30 p-3">
                <div className="text-xs font-medium text-muted-foreground">Type it</div>
                <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={tab === "initials" ? "AB" : "Your name"}
                  className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary"
                  style={{ fontFamily: typedFont, fontSize: tab === "initials" ? 20 : 24 }} />
                <div className="flex gap-1">
                  {SIG_FONTS.map((f) => (
                    <button key={f.id} onClick={() => setTypedFont(f.css)}
                      className={`flex-1 rounded border px-2 py-1.5 text-base ${typedFont === f.css ? "border-primary bg-primary/10" : "border-border bg-surface hover:border-primary/40"}`}
                      style={{ fontFamily: f.css }}>
                      {tab === "initials" ? "Ab" : "Sign"}
                    </button>
                  ))}
                </div>
                <button onClick={addTypedAsset}
                  className="w-full rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90">
                  Add typed {tab === "initials" ? "initials" : "signature"}
                </button>

                <div className="text-xs font-medium text-muted-foreground pt-1">Or draw it</div>
                <SignaturePad onChange={setDrawn} height={120} />
                <button onClick={() => drawn && addImageAsset(drawn, tab as any)} disabled={!drawn}
                  className="w-full rounded-md border border-border bg-surface px-3 py-2 text-xs font-semibold hover:border-primary/40 disabled:opacity-50">
                  Add drawn {tab === "initials" ? "initials" : "signature"}
                </button>
              </div>
            )}

            {tab === "date" && (
              <div className="space-y-2 rounded-xl border border-border bg-canvas/30 p-3">
                <div className="text-xs text-muted-foreground">Insert today's date</div>
                {[
                  new Date().toLocaleDateString(),
                  new Date().toISOString().slice(0, 10),
                  new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
                ].map((d) => (
                  <button key={d} onClick={() => addTextAsset("date", d)}
                    className="block w-full rounded-md border border-border bg-surface px-3 py-2 text-left text-xs hover:border-primary/40">{d}</button>
                ))}
              </div>
            )}

            {tab === "text" && (
              <div className="space-y-2 rounded-xl border border-border bg-canvas/30 p-3">
                <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Custom text…"
                  className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary" />
                <button onClick={() => { if (typed.trim()) { addTextAsset("text", typed.trim()); setTyped(""); } }}
                  className="w-full rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90">
                  Add text
                </button>
              </div>
            )}

            {assets.length > 0 && (
              <div>
                <div className="mb-2 text-xs font-medium text-muted-foreground">Saved items · click to use</div>
                <div className="space-y-2">
                  {assets.map((a) => (
                    <button key={a.id} onClick={() => setActiveAsset(a.id)}
                      className={`flex w-full items-center gap-2 rounded-lg border p-2 text-left ${activeAsset === a.id ? "border-primary bg-primary/5" : "border-border bg-surface hover:border-primary/40"}`}>
                      {"src" in a ? (
                        <img src={a.src} alt="" className="h-10 w-20 rounded bg-white object-contain" />
                      ) : (
              <span className="grid h-10 min-w-[5rem] place-items-center rounded bg-white px-2 text-xs text-foreground">{(a as any).text}</span>
                      )}
                      <span className="flex-1 truncate text-xs">{a.label}</span>
                      <span className="rounded bg-canvas px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">{a.kind}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <p className="text-xs text-muted-foreground">After picking an item, click on a page to drop it. Drag to move, drag the bottom-right corner to resize.</p>
          </div>

          <div className="space-y-5">
            {previews.map((url, i) => (
              <div key={i} className="mx-auto max-w-md">
                <div className="mb-1 text-xs text-muted-foreground">Page {i + 1}</div>
                <div onClick={(e) => onPageClick(i, e)}
                  className={`pdf-page relative overflow-hidden rounded-xl border border-border bg-white pdf-page-shadow ${activeAsset ? "cursor-copy" : ""}`}>
                  <img src={url} alt="" className="block w-full" draggable={false} />
                  {(placementsByPage[i] || []).map((p) => {
                    const asset = assets.find((a) => a.id === p.assetId); if (!asset) return null;
                    return (
                      <div key={p.id}
                        onPointerDown={(e) => startDrag(p.id, e, "move")}
                        className="group absolute cursor-move ring-1 ring-primary/30 hover:ring-2 hover:ring-primary"
                        style={{
                          left: `${p.x*100}%`, top: `${p.y*100}%`,
                          width: `${p.w*100}%`,
                          ...(p.h !== undefined ? { height: `${p.h*100}%` } : {}),
                        }}>
                        {"src" in asset ? (
                          <img src={asset.src} alt="" draggable={false} className="pointer-events-none h-full w-full object-contain" />
                        ) : (
                          <div className="pointer-events-none whitespace-nowrap" style={{ fontSize: p.fontSize }}>{asset.text}</div>
                        )}
                        <button onClick={(e) => { e.stopPropagation(); removePlacement(p.id); }}
                          className="absolute -top-2 -right-2 hidden h-5 w-5 place-items-center rounded-full bg-destructive text-destructive-foreground group-hover:grid">
                          <Trash2 className="h-3 w-3" />
                        </button>
                        <span onPointerDown={(e) => startDrag(p.id, e, "resize")}
                          className="absolute -bottom-1 -right-1 h-3 w-3 cursor-nwse-resize rounded-sm bg-primary ring-2 ring-white" />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      <ResultBar
        loading={loading}
        resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run}
        primaryLabel="Sign & save"
        disabled={!file || !placements.length}
        onReset={() => { setFile(null); setBytes(null); setPreviews([]); setAssets([]); setActiveAsset(null); setPlacements([]); setDrawn(null); setResult(null); }}
      />
    </div>
  );
}

function clamp01(v: number) { return Math.max(0, Math.min(1, v)); }

function imageAspect(src: string): Promise<number> {
  return new Promise((r) => {
    const i = new Image(); i.onload = () => r(i.naturalWidth / i.naturalHeight); i.src = src;
  });
}

async function renderTypedSignature(text: string, fontCss: string): Promise<string> {
  const c = document.createElement("canvas");
  const dpr = 2;
  const ctx = c.getContext("2d")!;
  // measure
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.font = `64px ${fontCss}`;
  const m = probe.measureText(text);
  const w = Math.ceil(m.width) + 32;
  const h = 96;
  c.width = w * dpr; c.height = h * dpr;
  ctx.scale(dpr, dpr);
  ctx.fillStyle = "rgba(0,0,0,0)";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#0a0f1f";
  ctx.font = `64px ${fontCss}`;
  ctx.textBaseline = "middle";
  ctx.fillText(text, 16, h / 2);
  return c.toDataURL("image/png");
}