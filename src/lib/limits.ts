/**
 * Tamaño máximo de un vídeo importado o subido. Un partido completo ocupa
 * varios GB y llenaría el disco del servidor; los highlights pesan unos pocos
 * MB, así que 300 MB sobra para clips (y es el límite de Instagram para Reels).
 */
export const MAX_VIDEO_BYTES = 300 * 1024 * 1024;

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${Math.round(bytes / (1024 * 1024))} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1).replace(".", ",")} GB`;
}

export const TOO_BIG_MESSAGE =
  `El vídeo supera ${formatBytes(MAX_VIDEO_BYTES)}: probablemente es el partido completo. ` +
  "Elige un highlight o recórtalo antes de subirlo.";
