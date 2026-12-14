import { z } from "zod";

/** Plantillas Remotion disponibles. */
export const TEMPLATES = ["none", "goal", "highlight", "save", "revive"] as const;
export type Template = (typeof TEMPLATES)[number];

/**
 * Modos de encuadre 9:16:
 * - cover: recorta al 9:16; `cropX` mueve el encuadre de izquierda (0) a derecha (1)
 * - blur:  vídeo completo centrado sobre un fondo desenfocado
 * - fit:   vídeo completo centrado con bandas negras
 */
export const CROP_MODES = ["cover", "blur", "fit"] as const;
export type CropMode = (typeof CROP_MODES)[number];

/** Formatos de salida. El horizontal solo existe en la plantilla Revive Fútbol. */
export const FORMATS = ["youtube", "vertical"] as const;
export type Format = (typeof FORMATS)[number];

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const MAX_ZOOM = 3;

/** Datos del estilo Revive Fútbol: quién es, qué jugada es y cómo se repite. */
export const reviveSchema = z.object({
  format: z.enum(FORMATS),
  playerNumber: z.string().max(3),
  playerName: z.string().max(40),
  team: z.string().max(40),
  matchLine: z.string().max(80),
  /** Color secundario: equipo y contador (el principal es `accentColor`). */
  accent2: hexColor,
  play: z.string().max(24),
  minute: z.string().max(6),
  detail: z.string().max(60),
  /** Repetición a cámara lenta después de la jugada. */
  replay: z.boolean(),
  /** Segundo del vídeo original donde empieza la repetición (null = automático). */
  replayStart: z.number().min(0).nullable(),
  replaySeconds: z.number().min(1).max(15),
  replayZoom: z.number().min(1).max(3),
  zoomX: z.number().min(0).max(1),
  zoomY: z.number().min(0).max(1),
  /** Aclara las jugadas grabadas de noche. */
  night: z.boolean(),
  /** Carátula y cierre al exportar el clip suelto (el compilado siempre los lleva). */
  cards: z.boolean(),
});
export type ReviveState = z.infer<typeof reviveSchema>;

export const editSchema = z.object({
  trimStart: z.number().min(0),
  trimEnd: z.number().min(0),
  cropMode: z.enum(CROP_MODES),
  cropX: z.number().min(0).max(1),
  playbackRate: z.number().min(0.25).max(2),
  template: z.enum(TEMPLATES),
  headline: z.string().max(80),
  subtitle: z.string().max(120),
  accentColor: hexColor,
  muted: z.boolean(),
  revive: reviveSchema.optional(),
  /** Posición de la pelota marcada a mano: segundo del vídeo original y punto (0–1) dentro del fotograma original. */
  keyframes: z
    .array(
      z.object({
        t: z.number().min(0),
        x: z.number().min(0).max(1),
        y: z.number().min(0).max(1),
        /** Zoom en esa marca (sin él, el zoom general). */
        zoom: z.number().min(1).max(MAX_ZOOM).optional(),
      }),
    )
    .max(1000)
    .optional(),
  /** Zoom general cuando no hay marcas (1 = sin zoom). */
  zoom: z.number().min(1).max(MAX_ZOOM).optional(),
});

export type EditState = z.infer<typeof editSchema>;
export type Keyframe = NonNullable<EditState["keyframes"]>[number];

/**
 * Pelota y zoom en el segundo `t`: interpolación lineal entre marcas; antes de la primera y
 * después de la última se quedan quietos. `baseZoom` cubre las marcas sin zoom propio.
 */
export function ballAt(
  keyframes: Keyframe[] | undefined,
  t: number,
  baseZoom = 1,
): { x: number; y: number; zoom: number } | null {
  if (!keyframes?.length) return null;
  const full = (k: Keyframe) => ({ x: k.x, y: k.y, zoom: k.zoom ?? baseZoom });
  const next = keyframes.findIndex((k) => k.t >= t);
  if (next === 0) return full(keyframes[0]);
  if (next === -1) return full(keyframes[keyframes.length - 1]);
  const a = full(keyframes[next - 1]);
  const b = full(keyframes[next]);
  const ta = keyframes[next - 1].t;
  const tb = keyframes[next].t;
  const f = tb === ta ? 0 : (t - ta) / (tb - ta);
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, zoom: a.zoom + (b.zoom - a.zoom) * f };
}

/** Zoom que se ve en el segundo `t` del original. */
export function zoomAt(edit: EditState, t: number): number {
  return ballAt(edit.keyframes, t, edit.zoom ?? 1)?.zoom ?? edit.zoom ?? 1;
}

/** Añade o sustituye (si hay otra a menos de un fotograma) la marca del segundo `t`, manteniendo el orden. */
export function setKeyframe(keyframes: Keyframe[] | undefined, mark: Keyframe): Keyframe[] {
  const rest = (keyframes ?? []).filter((k) => Math.abs(k.t - mark.t) >= 1 / FPS / 2);
  return [...rest, mark].sort((a, b) => a.t - b.t);
}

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

/* ------------------------------------------------------------------ */
/* Estilo Revive Fútbol                                                */
/* ------------------------------------------------------------------ */

export const GOAL_PLAY = "¡GOL!";
export const REVIVE_PLAYS = [GOAL_PLAY, "REGATE", "DUELO", "ENTRADA", "INTERCEPCIÓN", "TIRO", "PASE", "ASISTENCIA", "ATAJADA"];
export const REVIVE_ACCENT = "#1d4ed8";

export function defaultRevive(): ReviveState {
  return {
    format: "youtube",
    playerNumber: "",
    playerName: "",
    team: "",
    matchLine: "",
    accent2: "#ffc400",
    play: "REGATE",
    minute: "",
    detail: "",
    replay: false,
    replayStart: null,
    replaySeconds: 6,
    replayZoom: 1,
    zoomX: 0.5,
    zoomY: 0.5,
    night: false,
    cards: false,
  };
}

/** Los goles llevan rótulo amarillo, más grande y más tiempo en pantalla. */
export function isGoal(play: string): boolean {
  return /^¡?gol/i.test(play.trim());
}

export function outputSize(edit: EditState): { width: number; height: number } {
  return edit.template === "revive" && edit.revive?.format === "youtube"
    ? { width: OUTPUT_HEIGHT, height: OUTPUT_WIDTH }
    : { width: OUTPUT_WIDTH, height: OUTPUT_HEIGHT };
}

export const TRANSITION_FRAMES = 10;
export const REPLAY_RATE = 0.5;
const INTRO_FRAMES = Math.round(3.8 * FPS);
const OUTRO_FRAMES = Math.round(3.2 * FPS);

export type ReviveTransition = "slide" | "white" | "black" | "zoom";
export type ReviveSegment = {
  kind: "intro" | "play" | "replay" | "outro";
  /** Jugada a la que pertenece (la primera, en carátula y cierre). */
  index: number;
  from: number;
  frames: number;
  /** Transición con la que entra; null en el primer segmento. */
  transition: ReviveTransition | null;
};

function playFrames(edit: EditState): number {
  const seconds = Math.max(0.1, edit.trimEnd - edit.trimStart) / edit.playbackRate;
  return Math.max(1, Math.round(seconds * FPS));
}

/** Tramo del vídeo original que se repite, siempre dentro del recorte. */
export function replayRange(edit: EditState): { start: number; end: number } {
  const r = edit.revive ?? defaultRevive();
  const length = edit.trimEnd - edit.trimStart;
  const seconds = Math.min(r.replaySeconds, length);
  const wanted = r.replayStart ?? edit.trimStart + length / 3;
  const start = Math.max(edit.trimStart, Math.min(wanted, edit.trimEnd - seconds));
  return { start, end: start + seconds };
}

/** Carátula → jugadas (cada una con su repetición) → cierre, solapadas por las transiciones. */
export function reviveTimeline(edits: EditState[], cards: boolean): { segments: ReviveSegment[]; frames: number } {
  const parts: Omit<ReviveSegment, "from" | "transition">[] = [];
  if (cards) parts.push({ kind: "intro", index: 0, frames: INTRO_FRAMES });
  edits.forEach((edit, index) => {
    parts.push({ kind: "play", index, frames: Math.max(TRANSITION_FRAMES * 2, playFrames(edit)) });
    if (edit.revive?.replay) {
      const { start, end } = replayRange(edit);
      const frames = Math.round(((end - start) / REPLAY_RATE) * FPS);
      parts.push({ kind: "replay", index, frames: Math.max(TRANSITION_FRAMES * 2, frames) });
    }
  });
  if (cards) parts.push({ kind: "outro", index: 0, frames: OUTRO_FRAMES });

  let end = 0;
  const segments = parts.map((part, i): ReviveSegment => {
    const previous = parts[i - 1];
    const transition: ReviveTransition | null = !previous
      ? null
      : previous.kind === "intro"
        ? "slide"
        : part.kind === "outro"
          ? "black"
          : part.kind === "replay"
            ? "zoom"
            : "white";
    const from = transition ? end - TRANSITION_FRAMES : 0;
    end = from + part.frames;
    return { ...part, from, transition };
  });
  return { segments, frames: Math.max(1, end) };
}

/** Duración de la salida en frames (recorte, velocidad y, en Revive, repetición y carátulas). */
export function outputFrames(edit: EditState): number {
  return edit.template === "revive" ? reviveTimeline([edit], !!edit.revive?.cards).frames : playFrames(edit);
}

export function outputSeconds(edit: EditState): number {
  return outputFrames(edit) / FPS;
}

/** Segundo del vídeo original que se ve en un frame de la salida. */
export function sourceTimeAt(edit: EditState, frame: number): number {
  if (edit.template !== "revive") return edit.trimStart + (frame / FPS) * edit.playbackRate;
  const { segments } = reviveTimeline([edit], !!edit.revive?.cards);
  const segment = segments.filter((s) => frame >= s.from).at(-1) ?? segments[0];
  const seconds = (frame - segment.from) / FPS;
  switch (segment.kind) {
    case "intro":
      return edit.trimStart;
    case "outro":
      return edit.trimEnd;
    case "replay":
      return replayRange(edit).start + seconds * REPLAY_RATE;
    case "play":
      return edit.trimStart + seconds * edit.playbackRate;
  }
}

export const TEMPLATE_LABELS: Record<Template, string> = {
  none: "Sin plantilla",
  goal: "Gol",
  highlight: "Jugada destacada",
  save: "Parada",
  revive: "Revive Fútbol",
};

export const FORMAT_LABELS: Record<Format, string> = {
  youtube: "YouTube 16:9",
  vertical: "Vertical 9:16",
};

export const CROP_LABELS: Record<CropMode, string> = {
  cover: "Recorte 9:16",
  blur: "Fondo desenfocado",
  fit: "Completo (bandas)",
};
