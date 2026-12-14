import type { CSSProperties } from "react";
import { ballAt, type EditState } from "@/lib/edit";

export type Box = { left: number; top: number; width: number; height: number };

/**
 * Caja del vídeo principal en el segundo `sourceTime` del original. En modo recorte, si hay
 * marcas de la pelota, el encuadre la sigue (centrada en horizontal, sin salirse del vídeo).
 */
export function videoBox(edit: EditState, aspect: number, sourceTime: number, canvasWidth: number, canvasHeight: number): Box {
  const ball = ballAt(edit.keyframes, sourceTime, edit.zoom ?? 1);
  const zoom = ball?.zoom ?? edit.zoom ?? 1;
  const cover = edit.cropMode === "cover";
  const base = cover ? coverBox(aspect, edit.cropX, canvasWidth, canvasHeight) : fitBox(aspect, canvasWidth, canvasHeight);
  if (!ball && zoom === 1) return base;
  const width = base.width * zoom;
  const height = base.height * zoom;
  // Sin marcas, el recorte mantiene su posición horizontal y el resto acerca hacia el centro.
  const fx = ball?.x ?? (cover ? cropFocus(base, canvasWidth) : 0.5);
  const fy = ball?.y ?? 0.5;
  // Centra el punto enfocado sin dejar ver bordes negros cuando el vídeo es más grande que el lienzo.
  const place = (size: number, canvas: number, focus: number) =>
    size <= canvas ? (canvas - size) / 2 : Math.min(0, Math.max(canvas - size, canvas / 2 - focus * size));
  return { width, height, left: place(width, canvasWidth, fx), top: place(height, canvasHeight, fy) };
}

/** Punto (0–1) del vídeo que queda en el centro del lienzo con el recorte fijo `cropX`. */
function cropFocus(box: Box, canvasWidth: number): number {
  return box.width <= canvasWidth ? 0.5 : (canvasWidth / 2 - box.left) / box.width;
}

/** Caja que cubre todo el lienzo, desplazable en horizontal con `cropX`. */
export function coverBox(aspect: number, cropX: number, canvasWidth: number, canvasHeight: number): Box {
  let height = canvasHeight;
  let width = canvasHeight * aspect;
  if (width < canvasWidth) {
    width = canvasWidth;
    height = canvasWidth / aspect;
  }
  return { width, height, left: -(width - canvasWidth) * cropX, top: (canvasHeight - height) / 2 };
}

/** Caja que muestra el vídeo completo dentro del lienzo. */
export function fitBox(aspect: number, canvasWidth: number, canvasHeight: number): Box {
  let width = canvasWidth;
  let height = canvasWidth / aspect;
  if (height > canvasHeight) {
    height = canvasHeight;
    width = canvasHeight * aspect;
  }
  return { width, height, left: (canvasWidth - width) / 2, top: (canvasHeight - height) / 2 };
}

export function boxStyle(b: Box, extra?: CSSProperties): CSSProperties {
  return { position: "absolute", left: b.left, top: b.top, width: b.width, height: b.height, ...extra };
}
