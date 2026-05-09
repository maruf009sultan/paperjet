export type AnnotationType =
  | "text"
  | "highlight"
  | "draw"
  | "rect"
  | "ellipse"
  | "image"
  | "signature"
  | "note"
  | "line"
  | "link";

export interface BaseAnnotation {
  id: string;
  pageIndex: number; // 0-based
  type: AnnotationType;
  x: number; // 0..1 normalized to page width
  y: number; // 0..1 normalized to page height
  w: number; // 0..1
  h: number; // 0..1
  color?: string; // hex
  opacity?: number; // 0..1
  rotation?: number; // degrees
}

export interface TextAnnotation extends BaseAnnotation {
  type: "text";
  text: string;
  fontSize: number; // pt at base scale
  fontFamily: string;
  bold?: boolean;
  italic?: boolean;
  align?: "left" | "center" | "right";
}

export interface HighlightAnnotation extends BaseAnnotation {
  type: "highlight";
}

export interface DrawAnnotation extends BaseAnnotation {
  type: "draw";
  // points stored normalized to bounding box (0..1 of w/h)
  points: { x: number; y: number }[];
  strokeWidth: number;
}

export interface ShapeAnnotation extends BaseAnnotation {
  type: "rect" | "ellipse";
  strokeWidth: number;
  fill?: string;
}

export interface ImageAnnotation extends BaseAnnotation {
  type: "image" | "signature";
  dataUrl: string; // png/jpg data url
}

export interface NoteAnnotation extends BaseAnnotation {
  type: "note";
  body: string;
  author?: string;
  createdAt: number;
}

export interface LineAnnotation extends BaseAnnotation {
  type: "line";
  strokeWidth: number;
  arrow?: boolean;
  // Direction of the diagonal inside the bounding box: 1 = top-left → bottom-right, -1 = top-right → bottom-left
  dir: 1 | -1;
}

export interface LinkAnnotation extends BaseAnnotation {
  type: "link";
  url: string;
  label?: string;
}

export type Annotation =
  | TextAnnotation
  | HighlightAnnotation
  | DrawAnnotation
  | ShapeAnnotation
  | ImageAnnotation
  | NoteAnnotation
  | LineAnnotation
  | LinkAnnotation;

export interface PageMeta {
  id: string;
  sourceId: string; // key into PdfDoc.sources; "blank" for blank pages
  originalIndex: number; // index into the source pdf (ignored for blank)
  rotation: 0 | 90 | 180 | 270;
  width: number;
  height: number;
}

export interface PdfDoc {
  fileName: string;
  fileBytes: Uint8Array; // original (kept for back-compat; same as sources[primarySourceId])
  primarySourceId: string;
  sources: Record<string, Uint8Array>; // sourceId → original PDF bytes
  pages: PageMeta[];
  annotations: Annotation[];
}

export type Tool =
  | "select"
  | "text"
  | "highlight"
  | "draw"
  | "rect"
  | "ellipse"
  | "image"
  | "signature"
  | "note"
  | "line"
  | "link"
  | "pages";