import { EditorProvider, useEditor } from "@/lib/editor-store";
import { Landing } from "@/components/Landing";
import { Editor } from "@/components/editor/Editor";

function Shell() {
  const { doc } = useEditor();
  return doc ? <Editor /> : <Landing />;
}

const Index = () => (
  <EditorProvider>
    <Shell />
  </EditorProvider>
);

export default Index;
