import { createContext, useCallback, useContext, useMemo, useReducer, useRef } from "react";
import type { Annotation, PageMeta, PdfDoc, Tool } from "./types";

interface State {
  doc: PdfDoc | null;
  tool: Tool;
  color: string;
  strokeWidth: number;
  fontSize: number;
  selectedId: string | null;
  zoom: number; // 1 = fit
  currentPage: number; // 0-based
  history: { past: PdfDoc[]; future: PdfDoc[] };
}

type Action =
  | { type: "SET_DOC"; doc: PdfDoc }
  | { type: "CLEAR_DOC" }
  | { type: "SET_TOOL"; tool: Tool }
  | { type: "SET_COLOR"; color: string }
  | { type: "SET_STROKE"; v: number }
  | { type: "SET_FONT_SIZE"; v: number }
  | { type: "SET_ZOOM"; v: number }
  | { type: "SET_PAGE"; v: number }
  | { type: "SELECT"; id: string | null }
  | { type: "ADD_ANNOT"; annotation: Annotation }
  | { type: "UPDATE_ANNOT"; id: string; patch: Partial<Annotation> }
  | { type: "DELETE_ANNOT"; id: string }
  | { type: "REORDER_ANNOT"; id: string; dir: "front" | "back" | "forward" | "backward" }
  | { type: "ADD_ANNOTS"; annotations: Annotation[]; selectId?: string }
  | { type: "REPLACE_PAGES"; pages: PdfDoc["pages"] }
  | { type: "ROTATE_PAGE"; pageId: string; delta: 90 | -90 }
  | { type: "DELETE_PAGE"; pageId: string }
  | { type: "INSERT_PAGES"; at: number; pages: PageMeta[]; addSource?: { id: string; bytes: Uint8Array } }
  | { type: "UNDO" }
  | { type: "REDO" };

const initial: State = {
  doc: null,
  tool: "select",
  color: "#3b82f6",
  strokeWidth: 3,
  fontSize: 16,
  selectedId: null,
  zoom: 1,
  currentPage: 0,
  history: { past: [], future: [] },
};

function snapshot(state: State): State {
  if (!state.doc) return state;
  return {
    ...state,
    history: {
      past: [...state.history.past.slice(-30), state.doc],
      future: [],
    },
  };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "SET_DOC":
      return { ...initial, doc: action.doc };
    case "CLEAR_DOC":
      return { ...initial };
    case "SET_TOOL":
      return { ...state, tool: action.tool, selectedId: null };
    case "SET_COLOR":
      return { ...state, color: action.color };
    case "SET_STROKE":
      return { ...state, strokeWidth: action.v };
    case "SET_FONT_SIZE":
      return { ...state, fontSize: action.v };
    case "SET_ZOOM":
      return { ...state, zoom: Math.max(0.25, Math.min(4, action.v)) };
    case "SET_PAGE":
      return { ...state, currentPage: action.v };
    case "SELECT":
      return { ...state, selectedId: action.id };
    case "ADD_ANNOT": {
      if (!state.doc) return state;
      const s = snapshot(state);
      return {
        ...s,
        doc: { ...s.doc!, annotations: [...s.doc!.annotations, action.annotation] },
        selectedId: action.annotation.id,
      };
    }
    case "UPDATE_ANNOT": {
      if (!state.doc) return state;
      return {
        ...state,
        doc: {
          ...state.doc,
          annotations: state.doc.annotations.map((a) =>
            a.id === action.id ? ({ ...a, ...action.patch } as Annotation) : a,
          ),
        },
      };
    }
    case "DELETE_ANNOT": {
      if (!state.doc) return state;
      const s = snapshot(state);
      return {
        ...s,
        doc: {
          ...s.doc!,
          annotations: s.doc!.annotations.filter((a) => a.id !== action.id),
        },
        selectedId: null,
      };
    }
    case "REORDER_ANNOT": {
      if (!state.doc) return state;
      const list = [...state.doc.annotations];
      const idx = list.findIndex((a) => a.id === action.id);
      if (idx === -1) return state;
      const s = snapshot(state);
      const [item] = list.splice(idx, 1);
      let newIdx = idx;
      if (action.dir === "front") newIdx = list.length;
      else if (action.dir === "back") newIdx = 0;
      else if (action.dir === "forward") newIdx = Math.min(list.length, idx + 1);
      else newIdx = Math.max(0, idx - 1);
      list.splice(newIdx, 0, item);
      return { ...s, doc: { ...s.doc!, annotations: list } };
    }
    case "ADD_ANNOTS": {
      if (!state.doc) return state;
      const s = snapshot(state);
      return {
        ...s,
        doc: { ...s.doc!, annotations: [...s.doc!.annotations, ...action.annotations] },
        selectedId: action.selectId ?? s.selectedId,
      };
    }
    case "REPLACE_PAGES": {
      if (!state.doc) return state;
      const s = snapshot(state);
      return { ...s, doc: { ...s.doc!, pages: action.pages } };
    }
    case "ROTATE_PAGE": {
      if (!state.doc) return state;
      const s = snapshot(state);
      return {
        ...s,
        doc: {
          ...s.doc!,
          pages: s.doc!.pages.map((p) =>
            p.id === action.pageId
              ? { ...p, rotation: ((p.rotation + action.delta + 360) % 360) as 0 | 90 | 180 | 270 }
              : p,
          ),
        },
      };
    }
    case "DELETE_PAGE": {
      if (!state.doc) return state;
      const s = snapshot(state);
      const idx = s.doc!.pages.findIndex((p) => p.id === action.pageId);
      const newPages = s.doc!.pages.filter((p) => p.id !== action.pageId);
      return {
        ...s,
        doc: {
          ...s.doc!,
          pages: newPages,
          annotations: s.doc!.annotations.filter((a) => a.pageIndex !== idx).map((a) =>
            a.pageIndex > idx ? { ...a, pageIndex: a.pageIndex - 1 } : a,
          ),
        },
        currentPage: Math.min(s.currentPage, Math.max(0, newPages.length - 1)),
      };
    }
    case "INSERT_PAGES": {
      if (!state.doc) return state;
      const s = snapshot(state);
      const insertCount = action.pages.length;
      const at = Math.max(0, Math.min(action.at, s.doc!.pages.length));
      const pages = [
        ...s.doc!.pages.slice(0, at),
        ...action.pages,
        ...s.doc!.pages.slice(at),
      ];
      const sources = action.addSource
        ? { ...s.doc!.sources, [action.addSource.id]: action.addSource.bytes }
        : s.doc!.sources;
      // shift annotations on existing pages at/after `at`
      const annotations = s.doc!.annotations.map((a) =>
        a.pageIndex >= at ? { ...a, pageIndex: a.pageIndex + insertCount } : a,
      );
      return {
        ...s,
        doc: { ...s.doc!, pages, sources, annotations },
        currentPage: at,
      };
    }
    case "UNDO": {
      const past = state.history.past;
      if (!past.length || !state.doc) return state;
      const prev = past[past.length - 1];
      return {
        ...state,
        doc: prev,
        history: { past: past.slice(0, -1), future: [state.doc, ...state.history.future] },
      };
    }
    case "REDO": {
      const fut = state.history.future;
      if (!fut.length || !state.doc) return state;
      const next = fut[0];
      return {
        ...state,
        doc: next,
        history: { past: [...state.history.past, state.doc], future: fut.slice(1) },
      };
    }
    default:
      return state;
  }
}

interface Ctx extends State {
  dispatch: React.Dispatch<Action>;
  pageRefs: React.MutableRefObject<Record<number, HTMLDivElement | null>>;
}

const EditorContext = createContext<Ctx | null>(null);

export function EditorProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initial);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const value = useMemo(() => ({ ...state, dispatch, pageRefs }), [state]);
  return <EditorContext.Provider value={value}>{children}</EditorContext.Provider>;
}

export function useEditor() {
  const ctx = useContext(EditorContext);
  if (!ctx) throw new Error("useEditor outside provider");
  return ctx;
}

export function useEditorActions() {
  const { dispatch } = useEditor();
  return useMemo(
    () => ({
      setTool: (tool: Tool) => dispatch({ type: "SET_TOOL", tool }),
      setColor: (color: string) => dispatch({ type: "SET_COLOR", color }),
      setStroke: (v: number) => dispatch({ type: "SET_STROKE", v }),
      setFontSize: (v: number) => dispatch({ type: "SET_FONT_SIZE", v }),
      setZoom: (v: number) => dispatch({ type: "SET_ZOOM", v }),
      setPage: (v: number) => dispatch({ type: "SET_PAGE", v }),
      select: (id: string | null) => dispatch({ type: "SELECT", id }),
      add: (a: Annotation) => dispatch({ type: "ADD_ANNOT", annotation: a }),
      update: (id: string, patch: Partial<Annotation>) =>
        dispatch({ type: "UPDATE_ANNOT", id, patch }),
      remove: (id: string) => dispatch({ type: "DELETE_ANNOT", id }),
      reorder: (id: string, dir: "front" | "back" | "forward" | "backward") =>
        dispatch({ type: "REORDER_ANNOT", id, dir }),
      addMany: (annotations: Annotation[], selectId?: string) =>
        dispatch({ type: "ADD_ANNOTS", annotations, selectId }),
      replacePages: (pages: PdfDoc["pages"]) => dispatch({ type: "REPLACE_PAGES", pages }),
      rotatePage: (pageId: string, delta: 90 | -90) =>
        dispatch({ type: "ROTATE_PAGE", pageId, delta }),
      deletePage: (pageId: string) => dispatch({ type: "DELETE_PAGE", pageId }),
      insertPages: (
        at: number,
        pages: PageMeta[],
        addSource?: { id: string; bytes: Uint8Array },
      ) => dispatch({ type: "INSERT_PAGES", at, pages, addSource }),
      undo: () => dispatch({ type: "UNDO" }),
      redo: () => dispatch({ type: "REDO" }),
      load: (doc: PdfDoc) => dispatch({ type: "SET_DOC", doc }),
      reset: () => dispatch({ type: "CLEAR_DOC" }),
    }),
    [dispatch],
  );
}

export function uid() {
  return Math.random().toString(36).slice(2, 10);
}