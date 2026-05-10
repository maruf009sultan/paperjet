import type { StampPreset } from "./types";

export interface StampStyle {
  label: string;
  color: string; // border + text color (hex)
  /** Default rotation in degrees applied at insert time. */
  rotation: number;
}

export const STAMP_PRESETS: Record<Exclude<StampPreset, "custom">, StampStyle> = {
  approved:     { label: "APPROVED",     color: "#16a34a", rotation: -8 },
  rejected:     { label: "REJECTED",     color: "#dc2626", rotation: -8 },
  confidential: { label: "CONFIDENTIAL", color: "#dc2626", rotation: -6 },
  draft:        { label: "DRAFT",        color: "#6b7280", rotation: -10 },
  reviewed:     { label: "REVIEWED",     color: "#2563eb", rotation: -6 },
  paid:         { label: "PAID",         color: "#16a34a", rotation: -10 },
  void:         { label: "VOID",         color: "#7c3aed", rotation: -10 },
  received:     { label: "RECEIVED",     color: "#0891b2", rotation: -6 },
};

export function stampStyle(preset: StampPreset): StampStyle {
  if (preset === "custom") return { label: "STAMP", color: "#dc2626", rotation: -8 };
  return STAMP_PRESETS[preset];
}

export function todayStr(): string {
  const d = new Date();
  return d.toISOString().slice(0, 10); // YYYY-MM-DD
}
