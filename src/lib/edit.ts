import { z } from "zod";

/** Plantillas Remotion disponibles. */
export const TEMPLATES = ["none", "goal", "highlight", "save"] as const;
export type Template = (typeof TEMPLATES)[number];

/**
 * Modos de encuadre 9:16:
 * - cover: recorta al 9:16; `cropX` mueve el encuadre de izquierda (0) a derecha (1)
 * - blur:  vídeo completo centrado sobre un fondo desenfocado
 * - fit:   vídeo completo centrado con bandas negras
 */
export const CROP_MODES = ["cover", "blur", "fit"] as const;
export type CropMode = (typeof CROP_MODES)[number];

export const editSchema = z.object({
  trimStart: z.number().min(0),
  trimEnd: z.number().min(0),
  cropMode: z.enum(CROP_MODES),
  cropX: z.number().min(0).max(1),
  playbackRate: z.number().min(0.25).max(2),
  template: z.enum(TEMPLATES),
  headline: z.string().max(80),
  subtitle: z.string().max(120),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  muted: z.boolean(),
});

export type EditState = z.infer<typeof editSchema>;

export const FPS = 30;
export const OUTPUT_WIDTH = 1080;
export const OUTPUT_HEIGHT = 1920;

export function defaultEdit(durationSeconds: number, title = ""): EditState {
  return {
    trimStart: 0,
    trimEnd: Math.max(0.5, durationSeconds || 10),
    cropMode: "cover",
    cropX: 0.5,
    playbackRate: 1,
    template: "highlight",
    headline: title.slice(0, 80),
    subtitle: "",
    accentColor: "#22d3ee",
    muted: false,
  };
}

/** Duración de la salida en frames (tiene en cuenta el recorte y la velocidad). */
export function outputFrames(edit: EditState): number {
  const seconds = Math.max(0.1, edit.trimEnd - edit.trimStart) / edit.playbackRate;
  return Math.max(1, Math.round(seconds * FPS));
}

export const TEMPLATE_LABELS: Record<Template, string> = {
  none: "Sin plantilla",
  goal: "Gol",
  highlight: "Jugada destacada",
  save: "Parada",
};

export const CROP_LABELS: Record<CropMode, string> = {
  cover: "Recorte 9:16",
  blur: "Fondo desenfocado",
  fit: "Completo (bandas)",
};
