import { useCallback, useRef, useState } from "react";
import { FileUp, X } from "lucide-react";

export function Dropzone({
  accept,
  multiple,
  onFiles,
  files,
  onRemove,
  hint,
}: {
  accept: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  files?: File[];
  onRemove?: (i: number) => void;
  hint?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);

  const handle = useCallback(
    (list: FileList | null) => {
      if (!list) return;
      const arr = Array.from(list);
      onFiles(arr);
    },
    [onFiles],
  );

  return (
    <div className="p-6">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          handle(e.dataTransfer.files);
        }}
        className={`flex w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-14 text-center transition-all ${
          drag
            ? "border-primary bg-accent"
            : "border-border bg-canvas/40 hover:border-primary/60 hover:bg-accent/50"
        }`}
      >
        <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-primary text-primary-foreground shadow-glow">
          <FileUp className="h-6 w-6" />
        </div>
        <div className="font-display text-xl font-semibold">
          Drop {multiple ? "files" : "a file"} here
        </div>
        <div className="text-sm text-muted-foreground">
          or click to browse · {hint ?? accept.split(",").slice(0, 3).join(", ")}
        </div>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          handle(e.target.files);
          e.target.value = "";
        }}
      />

      {files && files.length > 0 && (
        <ul className="mt-5 space-y-2">
          {files.map((f, i) => (
            <li
              key={i}
              className="flex items-center justify-between rounded-xl border border-border bg-surface px-4 py-2.5"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{f.name}</div>
                <div className="text-xs text-muted-foreground">
                  {(f.size / 1024).toFixed(0)} KB
                </div>
              </div>
              {onRemove && (
                <button
                  onClick={() => onRemove(i)}
                  className="ml-3 grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
                  aria-label="Remove file"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}