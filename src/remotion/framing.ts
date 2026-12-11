import type { CSSProperties } from "react";

export type Box = { left: number; top: number; width: number; height: number };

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
