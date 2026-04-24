import { Download, Loader2, RotateCcw } from "lucide-react";

export function ResultBar({
  loading,
  progress,
  resultName,
  onDownload,
  onReset,
  primaryLabel = "Process",
  onPrimary,
  disabled,
}: {
  loading?: boolean;
  progress?: number; // 0..1
  resultName?: string;
  onDownload?: () => void;
  onReset?: () => void;
  primaryLabel?: string;
  onPrimary?: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-canvas/60 px-6 py-4">
      <div className="text-sm text-muted-foreground">
        {loading ? (
          <span className="inline-flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            Working{progress !== undefined ? ` · ${Math.round(progress * 100)}%` : "…"}
          </span>
        ) : resultName ? (
          <span>Ready: <span className="font-medium text-foreground">{resultName}</span></span>
        ) : (
          <span>Files stay on your device.</span>
        )}
      </div>
      <div className="flex items-center gap-2">
        {onReset && (
          <button
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        )}
        {resultName && onDownload ? (
          <button
            onClick={onDownload}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-glow hover:-translate-y-0.5 transition-transform"
          >
            <Download className="h-4 w-4" /> Download
          </button>
        ) : (
          onPrimary && (
            <button
              onClick={onPrimary}
              disabled={disabled || loading}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-glow hover:-translate-y-0.5 transition-transform disabled:cursor-not-allowed disabled:opacity-50"
            >
              {primaryLabel}
            </button>
          )
        )}
      </div>
    </div>
  );
}