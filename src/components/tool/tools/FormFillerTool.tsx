import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Type, Check, X, Sparkles } from "lucide-react";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob, loadPdfJs, readBytes, renderPageToCanvas } from "@/lib/pdf-engine";
import { PDFDocument, PDFTextField, PDFCheckBox, PDFRadioGroup, PDFDropdown, PDFOptionList, StandardFonts, rgb } from "pdf-lib";

interface Placement { page: number; x: number; y: number; text: string; size: number }
interface DetectedField {
  name: string;
  kind: "text" | "checkbox" | "radio" | "dropdown" | "list";
  page: number;            // 0-indexed
  rect: { x: number; y: number; w: number; h: number }; // normalized 0..1, with y from top
  options?: string[];      // for dropdown / radio / list
  multi?: boolean;         // for text
  maxLen?: number;
}

export default function FormFillerTool() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [previews, setPreviews] = useState<string[]>([]);
  const [pageDims, setPageDims] = useState<{ w: number; h: number }[]>([]);
  const [fields, setFields] = useState<DetectedField[]>([]);
  const [values, setValues] = useState<Record<string, any>>({});
  const [items, setItems] = useState<Placement[]>([]); // free overlay text
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  useEffect(() => {
    if (!file) return;
    (async () => {
      const b = await readBytes(file);
      setBytes(b);
      const pdf = await loadPdfJs(b);
      const out: string[] = [];
      const dims: { w: number; h: number }[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const c = await renderPageToCanvas(pdf, i, 1);
        out.push(c.toDataURL("image/jpeg", 0.85));
        const pg = await pdf.getPage(i);
        const vp = pg.getViewport({ scale: 1 });
        dims.push({ w: vp.width, h: vp.height });
      }
      setPreviews(out);
      setPageDims(dims);

      // Detect AcroForm fields with pdf-lib
      try {
        const doc = await PDFDocument.load(b, { ignoreEncryption: true });
        const form = doc.getForm();
        const detected: DetectedField[] = [];
        const initial: Record<string, any> = {};
        for (const f of form.getFields()) {
          const widgets = (f as any).acroField?.getWidgets?.() ?? [];
          for (const w of widgets) {
            const rectArr = w.getRectangle ? w.getRectangle() : null;
            if (!rectArr) continue;
            // find page index for this widget
            const pageRef = w.P?.() ?? w.dict?.get?.(require ? null : null);
            // pdf-lib convenience: walk pages and check refs
            let pageIdx = -1;
            const pages = doc.getPages();
            for (let i = 0; i < pages.length; i++) {
              const annots = pages[i].node.Annots?.();
              if (!annots) continue;
              const arr = annots.asArray ? annots.asArray() : [];
              for (const a of arr) {
                if (a === w.ref) { pageIdx = i; break; }
              }
              if (pageIdx >= 0) break;
            }
            if (pageIdx < 0) continue;
            const dim = dims[pageIdx];
            const x = rectArr.x / dim.w;
            const yTopFromBottom = rectArr.y + rectArr.height;
            const yTop = 1 - yTopFromBottom / dim.h;
            const wN = rectArr.width / dim.w;
            const hN = rectArr.height / dim.h;

            let kind: DetectedField["kind"] = "text";
            let options: string[] | undefined;
            let multi = false;
            let maxLen: number | undefined;
            if (f instanceof PDFCheckBox) kind = "checkbox";
            else if (f instanceof PDFRadioGroup) { kind = "radio"; options = f.getOptions(); }
            else if (f instanceof PDFDropdown) { kind = "dropdown"; options = f.getOptions(); }
            else if (f instanceof PDFOptionList) { kind = "list"; options = f.getOptions(); }
            else if (f instanceof PDFTextField) {
              kind = "text";
              multi = f.isMultiline?.() ?? false;
              maxLen = f.getMaxLength?.();
            }
            const name = f.getName();
            detected.push({
              name: kind === "radio" ? name : `${name}__${detected.length}`,
              kind, page: pageIdx,
              rect: { x, y: yTop, w: wN, h: hN },
              options, multi, maxLen,
            });
            // Map back to true field name for values
            const valKey = name;
            if (kind === "checkbox") initial[valKey] = (f as PDFCheckBox).isChecked();
            else if (kind === "radio") initial[valKey] = (f as PDFRadioGroup).getSelected() ?? "";
            else if (kind === "dropdown") initial[valKey] = (f as PDFDropdown).getSelected()?.[0] ?? "";
            else if (kind === "list") initial[valKey] = (f as PDFOptionList).getSelected()?.[0] ?? "";
            else if (kind === "text") initial[valKey] = (f as PDFTextField).getText() ?? "";
          }
        }
        setFields(detected);
        setValues(initial);
      } catch (err) {
        console.warn("AcroForm scan failed", err);
        setFields([]);
      }
    })();
  }, [file]);

  const fieldName = (id: string) => id.split("__")[0];

  const setVal = (id: string, v: any) => {
    const key = fieldName(id);
    setValues((p) => ({ ...p, [key]: v }));
  };

  const addText = (page: number, e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    setItems((p) => [...p, { page, x, y, text: "", size: 14 }]);
  };

  const update = (i: number, patch: Partial<Placement>) =>
    setItems((p) => p.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const remove = (i: number) => setItems((p) => p.filter((_, j) => j !== i));

  const run = async () => {
    if (!bytes) return;
    setLoading(true);
    try {
      const doc = await PDFDocument.load(bytes);
      const font = await doc.embedFont(StandardFonts.Helvetica);

      // 1. Fill native AcroForm values
      if (fields.length) {
        try {
          const form = doc.getForm();
          for (const [name, v] of Object.entries(values)) {
            const f = form.getFieldMaybe(name);
            if (!f) continue;
            try {
              if (f instanceof PDFCheckBox) v ? f.check() : f.uncheck();
              else if (f instanceof PDFRadioGroup) { if (v) f.select(String(v)); }
              else if (f instanceof PDFDropdown) { if (v) f.select(String(v)); }
              else if (f instanceof PDFOptionList) { if (v) f.select(String(v)); }
              else if (f instanceof PDFTextField) { f.setText(String(v ?? "")); }
            } catch (e) { console.warn("set field", name, e); }
          }
          // Keep form interactive — do NOT flatten so users can still edit downstream.
          form.updateFieldAppearances(font);
        } catch (e) { console.warn(e); }
      }

      // 2. Draw any free-form overlay text
      for (const it of items) {
        if (!it.text) continue;
        const page = doc.getPages()[it.page];
        if (!page) continue;
        const { width, height } = page.getSize();
        page.drawText(it.text, {
          x: it.x * width,
          y: height - it.y * height - it.size,
          size: it.size,
          font,
          color: rgb(0.06, 0.09, 0.16),
        });
      }
      const out = await doc.save();
      setResult({ name: (file?.name.replace(/\.pdf$/i, "") || "doc") + "-filled.pdf", bytes: out });
      toast.success(fields.length ? `Filled ${fields.length} field${fields.length>1?"s":""}!` : "Form filled!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  // group fields per page for overlay rendering
  const fieldsByPage = useMemo(() => {
    const m: Record<number, DetectedField[]> = {};
    for (const f of fields) (m[f.page] ||= []).push(f);
    return m;
  }, [fields]);

  return (
    <div>
      {!file && <Dropzone accept="application/pdf,.pdf" onFiles={(f) => setFile(f[0])} />}
      {file && (
        <div className="p-6">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            {fields.length > 0 ? (
              <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary">
                <Sparkles className="h-3.5 w-3.5" /> {fields.length} interactive field{fields.length>1?"s":""} detected — fill them inline.
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                <Type className="h-4 w-4" /> No interactive fields. Click anywhere on a page to add text.
              </span>
            )}
          </div>
          <div className="space-y-5">
            {previews.map((url, i) => (
              <div key={i} className="mx-auto max-w-md">
                <div className="mb-1 text-xs text-muted-foreground">Page {i + 1}</div>
                <div
                  onClick={(e) => addText(i, e)}
                  className="relative cursor-text overflow-hidden rounded-xl border border-border bg-white pdf-page-shadow"
                >
                  <img src={url} alt="" className="block w-full" draggable={false} />
                  {(fieldsByPage[i] || []).map((f) => {
                    const style = {
                      left: `${f.rect.x*100}%`, top: `${f.rect.y*100}%`,
                      width: `${f.rect.w*100}%`, height: `${f.rect.h*100}%`,
                    } as React.CSSProperties;
                    const key = fieldName(f.name);
                    if (f.kind === "checkbox") {
                      return (
                        <button key={f.name} onClick={(e) => { e.stopPropagation(); setVal(f.name, !values[key]); }}
                          className="absolute grid place-items-center rounded border-2 border-primary bg-white/95 text-primary"
                          style={style}>
                          {values[key] ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                        </button>
                      );
                    }
                    if (f.kind === "dropdown" || f.kind === "list") {
                      return (
                        <select key={f.name} value={values[key] ?? ""} onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setVal(f.name, e.target.value)}
                          className="absolute rounded border border-primary bg-white/95 px-1 text-[10px] outline-none"
                          style={style}>
                          <option value="">—</option>
                          {f.options?.map((o) => <option key={o} value={o}>{o}</option>)}
                        </select>
                      );
                    }
                    if (f.kind === "radio") {
                      return (
                        <select key={f.name} value={values[key] ?? ""} onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setVal(f.name, e.target.value)}
                          className="absolute rounded border border-primary bg-white/95 px-1 text-[10px] outline-none"
                          style={style}>
                          <option value="">—</option>
                          {f.options?.map((o) => <option key={o} value={o}>{o}</option>)}
                        </select>
                      );
                    }
                    // text
                    return f.multi ? (
                      <textarea key={f.name} value={values[key] ?? ""} onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setVal(f.name, e.target.value)} maxLength={f.maxLen}
                        className="absolute resize-none rounded border border-primary bg-white/95 px-1 py-0.5 text-[10px] outline-none"
                        style={style} />
                    ) : (
                      <input key={f.name} value={values[key] ?? ""} onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setVal(f.name, e.target.value)} maxLength={f.maxLen}
                        className="absolute rounded border border-primary bg-white/95 px-1 text-[10px] outline-none"
                        style={style} />
                    );
                  })}
                  {items.map((it, j) => it.page === i && (
                    <input
                      key={j}
                      autoFocus={j === items.length - 1}
                      value={it.text}
                      onChange={(e) => update(j, { text: e.target.value })}
                      onClick={(e) => e.stopPropagation()}
                      onBlur={() => !it.text && remove(j)}
                      className="absolute border border-primary bg-white/90 px-1 outline-none"
                      style={{
                        left: `${it.x * 100}%`, top: `${it.y * 100}%`,
                        fontSize: it.size, minWidth: 80,
                      }}
                      placeholder="Type…"
                    />
                  ))}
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
        primaryLabel="Save filled PDF"
        disabled={!file || (!items.length && !fields.length)}
        onReset={() => { setFile(null); setBytes(null); setPreviews([]); setItems([]); setFields([]); setValues({}); setResult(null); }}
      />
    </div>
  );
}