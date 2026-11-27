"use client";

import { FPS, OUTPUT_HEIGHT, OUTPUT_WIDTH, outputFrames, type EditState } from "@/lib/edit";
import { ClipComposition } from "@/remotion/ClipComposition";

/**
 * Exportación con plantilla: renderiza la composición Remotion en el propio
 * navegador (WebCodecs) con @remotion/web-renderer. Sin servidores de render.
 */
export async function exportWithRemotion(
  props: { src: string; edit: EditState; sourceWidth: number; sourceHeight: number },
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  if (typeof VideoEncoder === "undefined") {
    throw new Error("Este navegador no soporta WebCodecs. Usa la exportación rápida (FFmpeg) o Chrome/Edge/Safari reciente.");
  }
  const { renderMediaOnWeb } = await import("@remotion/web-renderer");
  const result = await renderMediaOnWeb({
    composition: {
      id: "Clip",
      component: ClipComposition,
      durationInFrames: outputFrames(props.edit),
      fps: FPS,
      width: OUTPUT_WIDTH,
      height: OUTPUT_HEIGHT,
      defaultProps: props,
    },
    inputProps: props,
    container: "mp4",
    videoBitrate: "high",
    muted: props.edit.muted,
    onProgress: ({ progress }) => onProgress(progress),
    signal,
    licenseKey: process.env.NEXT_PUBLIC_REMOTION_LICENSE_KEY || undefined,
  });
  return result.getBlob();
}
