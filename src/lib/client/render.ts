"use client";

import type { ComponentType } from "react";
import { FPS, outputFrames, outputSize, reviveTimeline, type EditState } from "@/lib/edit";
import { MAX_VIDEO_BYTES } from "@/lib/limits";
import { ClipComposition } from "@/remotion/ClipComposition";
import { ReviveComposition, type RevivePlay } from "@/remotion/ReviveComposition";

type RenderOptions<P extends Record<string, unknown>> = {
  id: string;
  component: ComponentType<P>;
  props: P;
  frames: number;
  size: { width: number; height: number };
  muted: boolean;
  videoBitrate: number | "high";
  onProgress: (fraction: number) => void;
  signal?: AbortSignal;
};

async function render<P extends Record<string, unknown>>(o: RenderOptions<P>): Promise<Blob> {
  if (typeof VideoEncoder === "undefined") {
    throw new Error("Este navegador no soporta WebCodecs. Usa la exportación rápida (FFmpeg) o Chrome/Edge/Safari reciente.");
  }
  const { renderMediaOnWeb } = await import("@remotion/web-renderer");
  const result = await renderMediaOnWeb({
    composition: {
      id: o.id,
      component: o.component,
      durationInFrames: o.frames,
      fps: FPS,
      width: o.size.width,
      height: o.size.height,
      defaultProps: o.props,
    },
    inputProps: o.props,
    container: "mp4",
    videoBitrate: o.videoBitrate,
    muted: o.muted,
    onProgress: ({ progress }) => o.onProgress(progress),
    signal: o.signal,
    licenseKey: process.env.NEXT_PUBLIC_REMOTION_LICENSE_KEY || undefined,
  });
  return result.getBlob();
}

/**
 * Exportación con plantilla: renderiza la composición Remotion en el propio
 * navegador (WebCodecs) con @remotion/web-renderer. Sin servidores de render.
 */
export function exportWithRemotion(
  props: { src: string; edit: EditState; sourceWidth: number; sourceHeight: number },
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  return render({
    id: "Clip",
    component: ClipComposition,
    props,
    frames: outputFrames(props.edit),
    size: outputSize(props.edit),
    muted: props.edit.muted,
    videoBitrate: "high",
    onProgress,
    signal,
  });
}

/** Compilado Revive Fútbol: carátula, todas las jugadas con sus transiciones y cierre. */
export function exportCompilation(plays: RevivePlay[], onProgress: (fraction: number) => void, signal?: AbortSignal): Promise<Blob> {
  const edits = plays.map((p) => p.edit);
  const { frames } = reviveTimeline(edits, true);
  // Un compilado dura minutos: la calidad se ajusta para no pasar del límite de subida.
  const maxBitrate = (MAX_VIDEO_BYTES * 8 * 0.85) / (frames / FPS);
  return render({
    id: "Compilado",
    component: ReviveComposition,
    props: { plays, cards: true },
    frames,
    size: outputSize(edits[0]),
    muted: edits.every((e) => e.muted),
    videoBitrate: Math.round(Math.min(10_000_000, maxBitrate)),
    onProgress,
    signal,
  });
}
