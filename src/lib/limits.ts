/**
 * Tamaño máximo de un vídeo importado o subido: 4 GB, para poder recortar
 * clips de un partido completo (rugby, fútbol…). Ojo con el disco del servidor.
 */
export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024 * 1024;

/** Tamaño máximo de un clip exportado: es el límite de Instagram para Reels. */
export const MAX_VIDEO_BYTES = 300 * 1024 * 1024;

/** Duración que admite Facebook en los Reels de páginas. */
export const FACEBOOK_REEL_MIN_SECONDS = 3;
export const FACEBOOK_REEL_MAX_SECONDS = 90;

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1).replace(".", ",")} GB`;
}

export const TOO_BIG_MESSAGE =
  `El vídeo supera ${formatBytes(MAX_UPLOAD_BYTES)}. ` + "Recórtalo o comprímelo antes de subirlo.";
