import { EditorProvider, useEditor } from "@/lib/editor-store";
import { Editor } from "@/components/editor/Editor";
import { Landing } from "@/components/Landing";

function Inner() {
  const { doc } = useEditor();
  return doc ? (
    <div className="h-[80vh]"><Editor /></div>
  ) : (
    <div className="-m-px"><Landing /></div>
  );
}

export default function EditorTool() {
  return (
    <EditorProvider>
      <Inner />
    </EditorProvider>
  );
}