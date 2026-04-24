import { lazy, Suspense } from "react";
import { Loader2 } from "lucide-react";

// One lazy module per tool keeps the runner file lean.
const SimpleProcessTool = lazy(() => import("./tools/SimpleProcessTool"));
const MergeTool = lazy(() => import("./tools/MergeTool"));
const SplitTool = lazy(() => import("./tools/SplitTool"));
const RotateTool = lazy(() => import("./tools/RotateTool"));
const DeletePagesTool = lazy(() => import("./tools/DeletePagesTool"));
const ExtractPagesTool = lazy(() => import("./tools/ExtractPagesTool"));
const OrganizeTool = lazy(() => import("./tools/OrganizeTool"));
const PageNumbersTool = lazy(() => import("./tools/PageNumbersTool"));
const CropTool = lazy(() => import("./tools/CropTool"));
const WatermarkTool = lazy(() => import("./tools/WatermarkTool"));
const RedactTool = lazy(() => import("./tools/RedactTool"));
const SignTool = lazy(() => import("./tools/SignTool"));
const FormFillerTool = lazy(() => import("./tools/FormFillerTool"));
const ShareTool = lazy(() => import("./tools/ShareTool"));
const ReadTool = lazy(() => import("./tools/ReadTool"));
const PdfToImagesTool = lazy(() => import("./tools/PdfToImagesTool"));
const PdfToTextTool = lazy(() => import("./tools/PdfToTextTool"));
const PdfToWordTool = lazy(() => import("./tools/PdfToWordTool"));
const PdfToExcelTool = lazy(() => import("./tools/PdfToExcelTool"));
const PdfToPptTool = lazy(() => import("./tools/PdfToPptTool"));
const ImagesToPdfTool = lazy(() => import("./tools/ImagesToPdfTool"));
const WordToPdfTool = lazy(() => import("./tools/WordToPdfTool"));
const ExcelToPdfTool = lazy(() => import("./tools/ExcelToPdfTool"));
const HtmlToPdfTool = lazy(() => import("./tools/HtmlToPdfTool"));
const TxtToPdfTool = lazy(() => import("./tools/TxtToPdfTool"));
const ProtectTool = lazy(() => import("./tools/ProtectTool"));
const UnlockTool = lazy(() => import("./tools/UnlockTool"));
const OcrTool = lazy(() => import("./tools/OcrTool"));
const ScannerTool = lazy(() => import("./tools/ScannerTool"));
const EditorTool = lazy(() => import("./tools/EditorTool"));

export function ToolRunner({ slug }: { slug: string }) {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center gap-2 p-16 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" /> Loading…
        </div>
      }
    >
      {render(slug)}
    </Suspense>
  );
}

function render(slug: string) {
  switch (slug) {
    case "compress": return <SimpleProcessTool variant="compress" />;
    case "flatten": return <SimpleProcessTool variant="flatten" />;
    case "merge": return <MergeTool />;
    case "split": return <SplitTool />;
    case "rotate": return <RotateTool />;
    case "delete-pages": return <DeletePagesTool />;
    case "extract-pages": return <ExtractPagesTool />;
    case "organize": return <OrganizeTool />;
    case "page-numbers": return <PageNumbersTool />;
    case "crop": return <CropTool />;
    case "watermark": return <WatermarkTool />;
    case "redact": return <RedactTool />;
    case "sign": return <SignTool />;
    case "form-filler": return <FormFillerTool />;
    case "share": return <ShareTool />;
    case "read": return <ReadTool />;
    case "annotate":
    case "edit": return <EditorTool />;
    case "pdf-to-jpg": return <PdfToImagesTool format="image/jpeg" />;
    case "pdf-to-png": return <PdfToImagesTool format="image/png" />;
    case "pdf-to-text": return <PdfToTextTool />;
    case "pdf-to-word": return <PdfToWordTool />;
    case "pdf-to-excel": return <PdfToExcelTool />;
    case "pdf-to-ppt": return <PdfToPptTool />;
    case "jpg-to-pdf": return <ImagesToPdfTool />;
    case "word-to-pdf": return <WordToPdfTool />;
    case "excel-to-pdf": return <ExcelToPdfTool />;
    case "html-to-pdf": return <HtmlToPdfTool />;
    case "txt-to-pdf": return <TxtToPdfTool />;
    case "protect": return <ProtectTool />;
    case "unlock": return <UnlockTool />;
    case "ocr": return <OcrTool />;
    case "scanner": return <ScannerTool />;
    default: return <div className="p-10 text-center text-sm text-muted-foreground">Tool not implemented yet.</div>;
  }
}