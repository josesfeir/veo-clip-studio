import "server-only";
import { randomBytes } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { HttpError } from "@/lib/api";
import { MAX_UPLOAD_BYTES, TOO_BIG_MESSAGE } from "@/lib/limits";
import { appUrl } from "@/lib/social/common";

/**
 * Almacenamiento de vídeos y miniaturas en el disco del servidor.
 *
 * En EasyPanel, STORAGE_DIR es un volumen montado (por defecto /data/storage),
 * así que los archivos sobreviven a los redespliegues. La app los sirve en
 * `${APP_URL}/files/<clave>` (server.mjs, con Content-Length y Range): el editor
 * los reproduce e Instagram los descarga desde ahí.
 */
const ROOT = resolve(process.env.STORAGE_DIR || "./storage");
const FILES_PREFIX = "/files/";

/** Ruta absoluta de una clave, sin permitir salir de la carpeta raíz. */
export function pathForKey(key: string): string {
  const full = resolve(ROOT, key);
  if (!full.startsWith(ROOT + sep)) throw new HttpError(400, "Ruta de archivo no válida");
  return full;
}

export function publicUrl(key: string): string {
  return `${appUrl()}${FILES_PREFIX}${key.split("/").map(encodeURIComponent).join("/")}`;
}

/** Clave de un archivo propio a partir de su URL pública, o null si no es nuestra. */
export function keyFromUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.origin !== new URL(appUrl()).origin || !u.pathname.startsWith(FILES_PREFIX)) return null;
    const key = decodeURIComponent(u.pathname.slice(FILES_PREFIX.length));
    pathForKey(key);
    return key;
  } catch {
    return null;
  }
}

export function isOwnFileUrl(url: string): boolean {
  return keyFromUrl(url) !== null;
}

/** Clave nueva dentro de la carpeta del usuario: clips/<userId>/<aleatorio>-<nombre>. */
export function newKey(userId: string, filename: string): string {
  const safe = filename.replace(/[^\w.-]+/g, "_").slice(-80) || "archivo";
  return `clips/${userId}/${randomBytes(8).toString("hex")}-${safe}`;
}

/**
 * Guarda un stream en disco. Se escribe primero a un temporal y se renombra al
 * final, para que nunca quede servido un archivo a medias; si pasa del límite,
 * se corta y se borra.
 */
export async function saveStream(key: string, body: ReadableStream<Uint8Array>, maxBytes = MAX_UPLOAD_BYTES) {
  const target = pathForKey(key);
  const tmp = `${target}.part-${randomBytes(4).toString("hex")}`;
  await mkdir(dirname(target), { recursive: true });

  let size = 0;
  const limit = new Transform({
    transform(chunk: Buffer, _enc, done) {
      size += chunk.length;
      if (size > maxBytes) done(new HttpError(413, TOO_BIG_MESSAGE));
      else done(null, chunk);
    },
  });
  try {
    await pipeline(Readable.fromWeb(body as never), limit, createWriteStream(tmp));
    await rename(tmp, target);
  } catch (err) {
    await rm(tmp, { force: true });
    throw err;
  }
  return { key, url: publicUrl(key), size };
}

/** Lee un archivo propio entero (para subirlo a TikTok o YouTube). */
export function readOwnFile(url: string): Promise<Buffer> | null {
  const key = keyFromUrl(url);
  return key ? readFile(pathForKey(key)) : null;
}

/** Borra archivos propios; ignora los que no son nuestros o ya no existen. */
export async function deleteFiles(urls: (string | null | undefined)[]) {
  for (const url of urls) {
    const key = url ? keyFromUrl(url) : null;
    if (key) await rm(pathForKey(key), { force: true }).catch(() => {});
  }
}

/** Comprueba que la carpeta de almacenamiento existe y se puede escribir. */
export async function storageWritable(): Promise<boolean> {
  try {
    await mkdir(ROOT, { recursive: true });
    const probe = resolve(ROOT, `.probe-${randomBytes(4).toString("hex")}`);
    await writeFile(probe, "");
    await rm(probe, { force: true });
    return true;
  } catch {
    return false;
  }
}
