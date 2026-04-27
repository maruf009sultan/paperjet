import { EditorProvider, useEditor, useEditorActions } from "@/lib/editor-store";
import { Editor } from "@/components/editor/Editor";
import { Dropzone } from "../Dropzone";
import { loadPdfFromFile } from "@/lib/pdf-io";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

function Inner() {
  const { doc } = useEditor();
  const { load } = useEditorActions();
  const [loading, setLoading] = useState(false);

  if (doc) {
    return (
      <div className="h-[85vh]">
        <Editor />
      </div>
    );
  }

  return (
    <div className="relative">
      <Dropzone
        accept="application/pdf,.pdf"
        onFiles={async (files) => {
          const f = files[0];
          if (!f) return;
          setLoading(true);
          try {
            const parsed = await loadPdfFromFile(f);
            load(parsed);
          } catch (e) {
            console.error(e);
            toast.error("Could not open this PDF.");
          } finally {
            setLoading(false);
          }
        }}
        hint="PDF — annotate, draw, sign, add text & shapes"
      />
      {loading && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center bg-background/60 backdrop-blur-sm">
          <div className="flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-sm shadow-floating">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            Opening editor…
          </div>
        </div>
      )}
    </div>
  );
}

export default function EditorTool() {
  return (
    <EditorProvider>
      <Inner />
    </EditorProvider>
  );
}