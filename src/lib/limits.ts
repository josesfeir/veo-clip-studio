/**
 * Tamaño máximo de un vídeo importado o subido. El plan Hobby de Vercel Blob
 * solo admite 1 GB en total, y un partido completo lo llena él solo (y, si la
 * subida falla a medias, los trozos siguen ocupando cuota). Los highlights
 * pesan unos pocos MB, así que 300 MB sobra para clips.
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
