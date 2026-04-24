import type { LucideIcon } from "lucide-react";
import {
  Combine, Scissors, RotateCw, Trash2, FileOutput, LayoutGrid, Hash, Crop,
  FileText, FileSpreadsheet, Presentation, Image as ImageIcon, FileType,
  FileCode, FileSignature, PenTool, Highlighter, ScanLine, Eye, Edit3,
  Lock, Unlock, Layers, Droplets, EyeOff, Share2, Minimize2, FilePlus,
  Camera, FileImage, ScrollText,
} from "lucide-react";

export type ToolCategory =
  | "compress"
  | "convert-from"
  | "convert-to"
  | "organize"
  | "edit"
  | "security"
  | "scan";

export interface ToolDef {
  slug: string;
  name: string;
  short: string;
  description: string;
  icon: LucideIcon;
  category: ToolCategory;
  accent: string; // tailwind hue token
  accept: string; // input accept
  multiple?: boolean;
}

export const CATEGORY_LABELS: Record<ToolCategory, string> = {
  compress: "Compress",
  "convert-from": "Convert from PDF",
  "convert-to": "Convert to PDF",
  organize: "Organize",
  edit: "View & Edit",
  security: "Security",
  scan: "Scan & OCR",
};

export const TOOLS: ToolDef[] = [
  // Compress
  {
    slug: "compress",
    name: "Compress PDF",
    short: "Shrink file size",
    description: "Reduce PDF file size while keeping the best quality possible.",
    icon: Minimize2,
    category: "compress",
    accent: "from-emerald-500 to-teal-500",
    accept: "application/pdf,.pdf",
  },

  // Organize
  {
    slug: "merge",
    name: "Merge PDF",
    short: "Combine files",
    description: "Combine multiple PDFs into a single document, in any order.",
    icon: Combine,
    category: "organize",
    accent: "from-blue-500 to-indigo-500",
    accept: "application/pdf,.pdf",
    multiple: true,
  },
  {
    slug: "split",
    name: "Split PDF",
    short: "Pick page ranges",
    description: "Extract pages or split a PDF into multiple files by range.",
    icon: Scissors,
    category: "organize",
    accent: "from-rose-500 to-pink-500",
    accept: "application/pdf,.pdf",
  },
  {
    slug: "rotate",
    name: "Rotate PDF",
    short: "Reorient pages",
    description: "Rotate one or all pages 90, 180 or 270 degrees.",
    icon: RotateCw,
    category: "organize",
    accent: "from-amber-500 to-orange-500",
    accept: "application/pdf,.pdf",
  },
  {
    slug: "delete-pages",
    name: "Delete Pages",
    short: "Remove pages",
    description: "Quickly delete the pages you don't need.",
    icon: Trash2,
    category: "organize",
    accent: "from-red-500 to-rose-500",
    accept: "application/pdf,.pdf",
  },
  {
    slug: "extract-pages",
    name: "Extract Pages",
    short: "Save selected pages",
    description: "Pick specific pages and save them as a new PDF.",
    icon: FileOutput,
    category: "organize",
    accent: "from-sky-500 to-cyan-500",
    accept: "application/pdf,.pdf",
  },
  {
    slug: "organize",
    name: "Organize PDF",
    short: "Reorder, rotate, delete",
    description: "Drag and drop pages to reorder, rotate, or remove them.",
    icon: LayoutGrid,
    category: "organize",
    accent: "from-violet-500 to-purple-500",
    accept: "application/pdf,.pdf",
  },
  {
    slug: "page-numbers",
    name: "Number Pages",
    short: "Add numbering",
    description: "Add page numbers anywhere on every page.",
    icon: Hash,
    category: "organize",
    accent: "from-fuchsia-500 to-pink-500",
    accept: "application/pdf,.pdf",
  },
  {
    slug: "crop",
    name: "Crop PDF",
    short: "Trim margins",
    description: "Crop pages to a custom area or remove white margins.",
    icon: Crop,
    category: "organize",
    accent: "from-lime-500 to-emerald-500",
    accept: "application/pdf,.pdf",
  },

  // Edit & view
  {
    slug: "edit",
    name: "Edit PDF",
    short: "Full editor",
    description: "Add text, images, shapes and more in our full editor.",
    icon: Edit3,
    category: "edit",
    accent: "from-blue-600 to-sky-500",
    accept: "application/pdf,.pdf",
  },
  {
    slug: "annotate",
    name: "Annotate PDF",
    short: "Highlight & comment",
    description: "Highlight, draw and add notes to any PDF.",
    icon: Highlighter,
    category: "edit",
    accent: "from-yellow-400 to-amber-500",
    accept: "application/pdf,.pdf",
  },
  {
    slug: "read",
    name: "PDF Reader",
    short: "Smooth viewer",
    description: "A beautiful PDF reader, right in your browser.",
    icon: Eye,
    category: "edit",
    accent: "from-slate-500 to-gray-500",
    accept: "application/pdf,.pdf",
  },
  {
    slug: "watermark",
    name: "Watermark PDF",
    short: "Add a stamp",
    description: "Stamp text or an image watermark across every page.",
    icon: Droplets,
    category: "edit",
    accent: "from-cyan-500 to-blue-500",
    accept: "application/pdf,.pdf",
  },
  {
    slug: "redact",
    name: "Redact PDF",
    short: "Black out content",
    description: "Permanently black out sensitive information.",
    icon: EyeOff,
    category: "edit",
    accent: "from-zinc-700 to-slate-900",
    accept: "application/pdf,.pdf",
  },
  {
    slug: "form-filler",
    name: "Form Filler",
    short: "Fill any PDF",
    description: "Fill in PDF forms or any flat document with text.",
    icon: FileSignature,
    category: "edit",
    accent: "from-teal-500 to-emerald-500",
    accept: "application/pdf,.pdf",
  },
  {
    slug: "share",
    name: "Share PDF",
    short: "Get a quick link",
    description: "Generate a temporary in-browser link to share a PDF.",
    icon: Share2,
    category: "edit",
    accent: "from-indigo-500 to-violet-500",
    accept: "application/pdf,.pdf",
  },
  {
    slug: "sign",
    name: "Sign PDF",
    short: "Draw or type",
    description: "Sign any PDF by drawing, typing or uploading a signature.",
    icon: PenTool,
    category: "edit",
    accent: "from-blue-500 to-indigo-600",
    accept: "application/pdf,.pdf",
  },

  // Convert from PDF
  {
    slug: "pdf-to-jpg",
    name: "PDF to JPG",
    short: "Pages → images",
    description: "Convert each page to a high-quality JPG image.",
    icon: ImageIcon,
    category: "convert-from",
    accent: "from-orange-500 to-red-500",
    accept: "application/pdf,.pdf",
  },
  {
    slug: "pdf-to-png",
    name: "PDF to PNG",
    short: "Lossless images",
    description: "Convert each page to a crisp, lossless PNG image.",
    icon: FileImage,
    category: "convert-from",
    accent: "from-pink-500 to-rose-500",
    accept: "application/pdf,.pdf",
  },
  {
    slug: "pdf-to-text",
    name: "PDF to Text",
    short: "Extract content",
    description: "Extract all text content as a plain .txt file.",
    icon: ScrollText,
    category: "convert-from",
    accent: "from-stone-500 to-zinc-600",
    accept: "application/pdf,.pdf",
  },
  {
    slug: "pdf-to-word",
    name: "PDF to Word",
    short: ".pdf → .docx",
    description: "Turn your PDF into an editable Word document.",
    icon: FileText,
    category: "convert-from",
    accent: "from-blue-600 to-blue-800",
    accept: "application/pdf,.pdf",
  },
  {
    slug: "pdf-to-excel",
    name: "PDF to Excel",
    short: ".pdf → .xlsx",
    description: "Pull data and tables from a PDF into an Excel sheet.",
    icon: FileSpreadsheet,
    category: "convert-from",
    accent: "from-green-600 to-emerald-700",
    accept: "application/pdf,.pdf",
  },
  {
    slug: "pdf-to-ppt",
    name: "PDF to PPT",
    short: ".pdf → .pptx",
    description: "Convert each page into a slide of a PowerPoint deck.",
    icon: Presentation,
    category: "convert-from",
    accent: "from-orange-600 to-red-600",
    accept: "application/pdf,.pdf",
  },

  // Convert to PDF
  {
    slug: "jpg-to-pdf",
    name: "JPG to PDF",
    short: "Images → PDF",
    description: "Combine images into a single PDF, in any order.",
    icon: FileImage,
    category: "convert-to",
    accent: "from-orange-500 to-amber-500",
    accept: "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp",
    multiple: true,
  },
  {
    slug: "word-to-pdf",
    name: "Word to PDF",
    short: ".docx → .pdf",
    description: "Convert a Word document into a PDF.",
    icon: FileText,
    category: "convert-to",
    accent: "from-blue-600 to-indigo-600",
    accept: ".docx",
  },
  {
    slug: "excel-to-pdf",
    name: "Excel to PDF",
    short: ".xlsx → .pdf",
    description: "Convert an Excel spreadsheet into a PDF document.",
    icon: FileSpreadsheet,
    category: "convert-to",
    accent: "from-emerald-600 to-green-700",
    accept: ".xlsx,.xls,.csv",
  },
  {
    slug: "html-to-pdf",
    name: "HTML to PDF",
    short: "Webpage → PDF",
    description: "Paste HTML or a URL and download it as a PDF.",
    icon: FileCode,
    category: "convert-to",
    accent: "from-violet-500 to-fuchsia-500",
    accept: ".html,.htm",
  },
  {
    slug: "txt-to-pdf",
    name: "TXT to PDF",
    short: "Text → PDF",
    description: "Turn a plain text file into a beautifully typeset PDF.",
    icon: FileType,
    category: "convert-to",
    accent: "from-slate-500 to-zinc-600",
    accept: ".txt,text/plain",
  },

  // Security
  {
    slug: "protect",
    name: "Protect PDF",
    short: "Add a password",
    description: "Encrypt your PDF with a password.",
    icon: Lock,
    category: "security",
    accent: "from-red-500 to-rose-600",
    accept: "application/pdf,.pdf",
  },
  {
    slug: "unlock",
    name: "Unlock PDF",
    short: "Remove protection",
    description: "Remove password protection from a PDF you own.",
    icon: Unlock,
    category: "security",
    accent: "from-amber-500 to-yellow-500",
    accept: "application/pdf,.pdf",
  },
  {
    slug: "flatten",
    name: "Flatten PDF",
    short: "Bake annotations",
    description: "Flatten form fields and annotations into the page content.",
    icon: Layers,
    category: "security",
    accent: "from-stone-500 to-zinc-700",
    accept: "application/pdf,.pdf",
  },

  // Scan & OCR
  {
    slug: "ocr",
    name: "PDF OCR",
    short: "Make searchable",
    description: "Extract text from scanned PDFs and images with OCR.",
    icon: ScanLine,
    category: "scan",
    accent: "from-purple-500 to-indigo-600",
    accept: "application/pdf,.pdf,image/*",
  },
  {
    slug: "scanner",
    name: "PDF Scanner",
    short: "Use your camera",
    description: "Use your camera or images to scan documents into a PDF.",
    icon: Camera,
    category: "scan",
    accent: "from-cyan-500 to-sky-600",
    accept: "image/*",
    multiple: true,
  },
];

export function getTool(slug: string): ToolDef | undefined {
  return TOOLS.find((t) => t.slug === slug);
}

export function toolsByCategory() {
  const map = new Map<ToolCategory, ToolDef[]>();
  for (const t of TOOLS) {
    if (!map.has(t.category)) map.set(t.category, []);
    map.get(t.category)!.push(t);
  }
  return map;
}