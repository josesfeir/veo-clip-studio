"use client";

export type VideoInfo = { duration: number; width: number; height: number; thumbnail: Blob | null };

function loadVideo(src: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;
    video.onloadedmetadata = () => resolve(video);
    video.onerror = () => reject(new Error("No se pudo leer el vídeo (formato no soportado por el navegador)"));
    video.src = src;
  });
}

function seek(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      video.removeEventListener("seeked", done);
      resolve();
    };
    video.addEventListener("seeked", done);
    video.currentTime = time;
  });
}

function capture(video: HTMLVideoElement, maxWidth: number, quality = 0.8): Promise<Blob | null> {
  const scale = Math.min(1, maxWidth / video.videoWidth);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(video.videoWidth * scale);
  canvas.height = Math.round(video.videoHeight * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(null);
  try {
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", quality));
  } catch {
    return Promise.resolve(null); // canvas "tainted" por CORS
  }
}

/** Lee duración, tamaño y una miniatura de un vídeo (archivo local o URL). */
export async function probeVideo(src: string): Promise<VideoInfo> {
  const video = await loadVideo(src);
  const duration = Number.isFinite(video.duration) ? video.duration : 0;
  let thumbnail: Blob | null = null;
  try {
    await seek(video, Math.min(1, duration / 2));
    thumbnail = await capture(video, 480);
  } catch {
    thumbnail = null;
  }
  const info = { duration, width: video.videoWidth, height: video.videoHeight, thumbnail };
  video.removeAttribute("src");
  video.load();
  return info;
}

/** Tira de fotogramas para la línea de tiempo (estilo react-video-editor). */
export async function filmstrip(src: string, count: number): Promise<string[]> {
  const video = await loadVideo(src);
  const frames: string[] = [];
  for (let i = 0; i < count; i++) {
    await seek(video, (video.duration * (i + 0.5)) / count);
    const blob = await capture(video, 160, 0.6);
    if (!blob) break;
    frames.push(URL.createObjectURL(blob));
  }
  video.removeAttribute("src");
  video.load();
  return frames;
}

export function formatTime(seconds: number) {
  const s = Math.max(0, seconds);
  const m = Math.floor(s / 60);
  return `${m}:${(s % 60).toFixed(1).padStart(4, "0")}`;
}
