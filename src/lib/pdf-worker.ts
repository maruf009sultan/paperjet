import * as pdfjsLib from "pdfjs-dist";
// Vite-friendly worker URL import
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - worker is a static asset URL
import workerSrc from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

export { pdfjsLib };