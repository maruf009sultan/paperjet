import { useState } from "react";
import { toast } from "sonner";
import { Lock, Eye, EyeOff, Shield } from "lucide-react";
import { Dropzone } from "../Dropzone";
import { ResultBar } from "../ResultBar";
import { downloadBlob, readBytes } from "@/lib/pdf-engine";
import { encryptPdf } from "@/lib/qpdf";

export default function ProtectTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pwd, setPwd] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [allowPrint, setAllowPrint] = useState(true);
  const [allowCopy, setAllowCopy] = useState(false);
  const [allowModify, setAllowModify] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ name: string; bytes: Uint8Array } | null>(null);

  const strength = (() => {
    if (!pwd) return 0;
    let s = 0;
    if (pwd.length >= 8) s++;
    if (pwd.length >= 12) s++;
    if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) s++;
    if (/\d/.test(pwd)) s++;
    if (/[^A-Za-z0-9]/.test(pwd)) s++;
    return Math.min(s, 4);
  })();
  const strengthLabel = ["", "Weak", "Fair", "Good", "Strong"][strength];
  const strengthColor = ["bg-muted", "bg-destructive", "bg-amber-500", "bg-blue-500", "bg-emerald-500"][strength];

  const run = async () => {
    if (!file) return;
    if (pwd.length < 4) { toast.error("Password too short (min 4 chars)."); return; }
    if (pwd !== confirm) { toast.error("Passwords don't match."); return; }
    setLoading(true);
    try {
      const out = await encryptPdf(await readBytes(file), {
        userPassword: pwd,
        allowPrint, allowCopy, allowModify,
      });
      setResult({ name: file.name.replace(/\.pdf$/i, "") + "-protected.pdf", bytes: out });
      toast.success("Encrypted with AES-256.");
    } catch (e) {
      console.error(e);
      toast.error("Encryption failed. The file may already be encrypted.");
    } finally { setLoading(false); }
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
        <div className="mx-6 mb-4 space-y-5 rounded-2xl border border-border bg-canvas/40 p-5">
          <div>
            <label className="mb-2 flex items-center gap-2 text-sm font-medium">
              <Lock className="h-4 w-4" /> Password
            </label>
            <div className="relative">
              <input
                type={show ? "text" : "password"}
                value={pwd}
                onChange={(e) => setPwd(e.target.value)}
                placeholder="Choose a strong password"
                className="w-full rounded-lg border border-input bg-surface px-3 py-2 pr-10 text-sm focus:border-primary focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <div className={`h-full ${strengthColor} transition-all`} style={{ width: `${(strength / 4) * 100}%` }} />
              </div>
              <span className="w-12 text-right text-xs text-muted-foreground">{strengthLabel}</span>
            </div>
          </div>
          <div>
            <label className="mb-2 block text-sm font-medium">Confirm password</label>
            <input
              type={show ? "text" : "password"}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Re-enter the same password"
              className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm font-medium">
              <Shield className="h-4 w-4" /> Permissions
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                { key: "print", label: "Allow printing", value: allowPrint, set: setAllowPrint },
                { key: "copy", label: "Allow copying text", value: allowCopy, set: setAllowCopy },
                { key: "modify", label: "Allow editing", value: allowModify, set: setAllowModify },
              ].map((p) => (
                <label key={p.key} className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm">
                  <input type="checkbox" checked={p.value} onChange={(e) => p.set(e.target.checked)} className="accent-[hsl(var(--primary))]" />
                  {p.label}
                </label>
              ))}
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            AES-256 encryption runs locally via QPDF (WebAssembly). The password never leaves your device.
          </p>
        </div>
      )}
      <ResultBar
        loading={loading}
        resultName={result?.name}
        onDownload={() => result && downloadBlob(result.bytes as BlobPart, result.name, "application/pdf")}
        onPrimary={run}
        primaryLabel="Encrypt PDF"
        disabled={!file || !pwd || pwd !== confirm}
        onReset={() => { setFile(null); setPwd(""); setConfirm(""); setResult(null); }}
      />
    </div>
  );
}