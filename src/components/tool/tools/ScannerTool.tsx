import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Camera, Image as ImageIcon, Trash2 } from "lucide-react";
import { ResultBar } from "../ResultBar";
import { downloadBlob, imagesToPdf } from "@/lib/pdf-engine";

export default function ScannerTool() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [shots, setShots] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  useEffect(() => {
    return () => { stream?.getTracks().forEach((t) => t.stop()); };
  }, [stream]);

  const startCam = async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: 1920 } });
      setStream(s);
      if (videoRef.current) { videoRef.current.srcObject = s; videoRef.current.play(); }
    } catch (e) { console.error(e); toast.error("Camera unavailable. Use upload instead."); }
  };

  const snap = () => {
    const v = videoRef.current; if (!v) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    c.toBlob((blob) => {
      if (!blob) return;
      const f = new File([blob], `scan-${shots.length + 1}.jpg`, { type: "image/jpeg" });
      setShots((p) => [...p, f]);
    }, "image/jpeg", 0.92);
  };

  const upload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []);
    setShots((p) => [...p, ...list]);
    e.target.value = "";
  };

  const run = async () => {
    if (!shots.length) return;
    setLoading(true);
    try {
      const out = await imagesToPdf(shots, { pageSize: "a4", margin: 24 });
      setResult({ name: `scan-${Date.now()}.pdf`, bytes: out });
      toast.success("PDF created!");
    } catch (e) { console.error(e); toast.error("Failed."); }
    finally { setLoading(false); }
  };

  return (
    <div>
      <div className="grid gap-6 p-6 lg:grid-cols-[1fr_280px]">
        <div>
          <div className="aspect-video overflow-hidden rounded-2xl border border-border bg-black">
            {stream ? (
              <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
            ) : (
              <button onClick={startCam} className="grid h-full w-full place-items-center text-white">
                <div className="text-center">
                  <Camera className="mx-auto h-10 w-10" />
                  <div className="mt-3 font-display font-semibold">Start camera</div>
                  <div className="mt-1 text-xs text-white/60">Or upload images on the right</div>
                </div>
              </button>
            )}
          </div>
          {stream && (
            <button onClick={snap} className="mt-4 inline-flex items-center gap-2 rounded-full bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-glow">
              <Camera className="h-4 w-4" /> Capture page
            </button>
          )}
        </div>
        <div className="space-y-3">
          <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-canvas/40 px-3 py-3 text-sm hover:border-primary/40">
            <ImageIcon className="h-4 w-4" /> Upload images
            <input type="file" accept="image/*" multiple className="hidden" onChange={upload} />
          </label>
          <div className="space-y-2 max-h-72 overflow-auto scrollbar-thin">
            {shots.map((s, i) => (
              <div key={i} className="flex items-center gap-2 rounded-lg border border-border bg-surface p-2">
                <img src={URL.createObjectURL(s)} alt="" className="h-12 w-12 rounded object-cover" />
                <span className="flex-1 truncate text-xs">{s.name}</span>
                <button onClick={() => setShots(shots.filter((_, j) => j !== i))} className="grid h-7 w-7 place-items-center rounded text-muted-foreground hover:bg-accent hover:text-destructive">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {!shots.length && <p className="text-xs text-muted-foreground">No pages yet.</p>}
          </div>
        </div>
      </div>
      <ResultBar
        loading={loading} resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run} primaryLabel="Build PDF"
        disabled={!shots.length}
        onReset={() => { setShots([]); setResult(null); }}
      />
    </div>
  );
}