import { useParams } from "react-router-dom";
import { getTool } from "@/lib/tools-registry";
import { ToolShell } from "@/components/tool/ToolShell";
import NotFound from "./NotFound";
import { ToolRunner } from "@/components/tool/ToolRunner";

export default function ToolPage() {
  const { slug = "" } = useParams();
  const tool = getTool(slug);
  if (!tool) return <NotFound />;
  return (
    <ToolShell tool={tool}>
      <ToolRunner slug={tool.slug} />
    </ToolShell>
  );
}