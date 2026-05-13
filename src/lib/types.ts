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
  | "link"
  | "stamp"
  | "form-text"
  | "form-check"
  | "measure"
  | "redact";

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

export type StampPreset =
  | "approved"
  | "rejected"
  | "confidential"
  | "draft"
  | "reviewed"
  | "paid"
  | "void"
  | "received"
  | "custom";

export interface StampAnnotation extends BaseAnnotation {
  type: "stamp";
  preset: StampPreset;
  label: string; // visible text (e.g., "APPROVED" or custom)
  showDate?: boolean;
  dateText?: string; // pre-rendered date string at insert-time
}

export interface FormTextAnnotation extends BaseAnnotation {
  type: "form-text";
  name: string; // PDF field name
  defaultValue?: string;
  placeholder?: string;
  fontSize: number;
  multiline?: boolean;
  required?: boolean;
}

export interface FormCheckAnnotation extends BaseAnnotation {
  type: "form-check";
  name: string;
  checked?: boolean;
}

export type MeasureUnit = "pt" | "in" | "cm" | "mm" | "px";

export interface MeasureAnnotation extends BaseAnnotation {
  type: "measure";
  strokeWidth: number;
  dir: 1 | -1;
  unit: MeasureUnit;
  // user-units per PDF point. 1 = raw points. For inches: 1/72.
  scale: number;
  precision?: number; // decimals
}

export interface RedactAnnotation extends BaseAnnotation {
  type: "redact";
  // Optional overlay label rendered in white on top of the black box.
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
  | LinkAnnotation
  | StampAnnotation
  | FormTextAnnotation
  | FormCheckAnnotation
  | MeasureAnnotation
  | RedactAnnotation;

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
  | "stamp"
  | "form-text"
  | "form-check"
  | "measure"
  | "redact"
  | "pages";