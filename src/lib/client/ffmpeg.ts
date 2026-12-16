"use client";

import type { FFmpeg } from "@ffmpeg/ffmpeg";
import { CROP_MODES, FPS, OUTPUT_HEIGHT as H, OUTPUT_WIDTH as W, type EditState } from "@/lib/edit";
import { formatBytes } from "@/lib/limits";

/** shortcut: tope práctico de memoria de ffmpeg.wasm; si se pasa a núcleo multihilo/WASM64, revisarlo. */
const MAX_FFMPEG_BYTES = 1.5 * 1024 * 1024 * 1024;

/**
 * FFmpeg en el navegador (ffmpeg.wasm, núcleo monohilo: no exige cabeceras
 * COOP/COEP y funciona sin configuración). Se usa para la
 * "exportación rápida" 9:16: recorte temporal, encuadre, velocidad y H.264.
 *
 * La librería y el núcleo se sirven desde /ffmpeg/ (los copia
 * scripts/copy-ffmpeg.mjs): el worker tiene que ser del mismo origen y
 * Turbopack no puede empaquetarlo.
 */
const LIB_URL = "/ffmpeg/esm/index.js";
const CORE_BASE = process.env.NEXT_PUBLIC_FFMPEG_CORE_URL || "/ffmpeg/core";

let instance: Promise<FFmpeg> | null = null;

async function getFFmpeg(): Promise<FFmpeg> {
  instance ??= (async () => {
    const { FFmpeg } = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ LIB_URL)) as typeof import("@ffmpeg/ffmpeg");
    const ffmpeg = new FFmpeg();
    const base = new URL(CORE_BASE, window.location.href).href;
    await ffmpeg.load({ coreURL: `${base}/ffmpeg-core.js`, wasmURL: `${base}/ffmpeg-core.wasm` });
    return ffmpeg;
  })().catch((err) => {
    instance = null;
    throw err;
  });
  return instance;
}

/** Filtro de vídeo para cada modo de encuadre (equivalente al de la composición Remotion). */
export function videoFilter(edit: EditState): string {
  if (!CROP_MODES.includes(edit.cropMode)) throw new Error("Modo de encuadre no válido");
  const speed = edit.playbackRate !== 1 ? `,setpts=PTS/${edit.playbackRate}` : "";
  const fps = `,fps=${FPS},format=yuv420p`;
  switch (edit.cropMode) {
    case "cover":
      return (
        `[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase,` +
        `crop=${W}:${H}:(iw-${W})*${edit.cropX.toFixed(3)}:(ih-${H})/2${speed}${fps}[v]`
      );
    case "fit":
      return (
        `[0:v]scale=${W}:${H}:force_original_aspect_ratio=decrease,` +
        `pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:black${speed}${fps}[v]`
      );
    case "blur":
      return (
        `[0:v]split=2[bg][fg];` +
        `[bg]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=24:2,eq=brightness=-0.12[bgb];` +
        `[fg]scale=${W}:${H}:force_original_aspect_ratio=decrease[fgs];` +
        `[bgb][fgs]overlay=(W-w)/2:(H-h)/2${speed}${fps}[v]`
      );
  }
}

/** atempo solo admite 0.5–2: se encadena para velocidades menores. */
export function audioFilter(rate: number): string | null {
  if (rate === 1) return null;
  const parts: string[] = [];
  let r = rate;
  while (r < 0.5) {
    parts.push("atempo=0.5");
    r /= 0.5;
  }
  parts.push(`atempo=${r}`);
  return parts.join(",");
}

export async function exportWithFFmpeg(
  src: string,
  edit: EditState,
  onProgress: (fraction: number) => void,
  onLog?: (line: string) => void,
): Promise<Blob> {
  const ffmpeg = await getFFmpeg();
  const { fetchFile } = await import("@ffmpeg/util");

  const progress = ({ progress }: { progress: number }) => onProgress(Math.max(0, Math.min(1, progress)));
  const log = ({ message }: { message: string }) => onLog?.(message);
  ffmpeg.on("progress", progress);
  ffmpeg.on("log", log);

  try {
    // ffmpeg.wasm carga el vídeo entero en la memoria del navegador.
    const size = Number((await fetch(src, { method: "HEAD" })).headers.get("content-length") ?? 0);
    if (size > MAX_FFMPEG_BYTES) {
      throw new Error(`El vídeo original pesa ${formatBytes(size)}: es demasiado para la exportación rápida. Usa «Exportar con plantilla (Remotion)».`);
    }
    await ffmpeg.writeFile("input", await fetchFile(src));
    const duration = Math.max(0.1, edit.trimEnd - edit.trimStart);
    const args = [
      "-ss", edit.trimStart.toFixed(3),
      "-t", duration.toFixed(3),
      "-i", "input",
      "-filter_complex", videoFilter(edit),
      "-map", "[v]",
    ];
    if (edit.muted) {
      args.push("-an");
    } else {
      args.push("-map", "0:a?");
      const af = audioFilter(edit.playbackRate);
      if (af) args.push("-af", af);
      args.push("-c:a", "aac", "-b:a", "128k");
    }
    args.push("-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-movflags", "+faststart", "output.mp4");

    const code = await ffmpeg.exec(args);
    if (code !== 0) throw new Error(`FFmpeg terminó con código ${code}`);
    const data = await ffmpeg.readFile("output.mp4");
    if (typeof data === "string") throw new Error("Salida de FFmpeg inesperada");
    return new Blob([new Uint8Array(data)], { type: "video/mp4" });
  } finally {
    ffmpeg.off("progress", progress);
    ffmpeg.off("log", log);
    await ffmpeg.deleteFile("input").catch(() => {});
    await ffmpeg.deleteFile("output.mp4").catch(() => {});
  }
}
