import { ShieldAlert } from "lucide-react";

export default function ProtectTool() {
  return (
    <div className="p-10 text-center">
      <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-amber-100 text-amber-600">
        <ShieldAlert className="h-6 w-6" />
      </div>
      <h3 className="font-display text-lg font-semibold">Password protection</h3>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        True PDF encryption requires a heavy WebAssembly engine that competitors run on
        their servers. Paperjet is 100% in-browser, so this tool is on the roadmap as a
        WASM module — coming next. For now, please use the <strong>Flatten</strong> tool to
        bake form data into a non-editable PDF.
      </p>
    </div>
  );
}