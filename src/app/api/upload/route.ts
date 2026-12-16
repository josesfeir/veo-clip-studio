import { HttpError, json, requireUser, route } from "@/lib/api";
import { MAX_UPLOAD_BYTES, TOO_BIG_MESSAGE } from "@/lib/limits";
import { newKey, saveStream } from "@/lib/storage";

export const runtime = "nodejs";

const ALLOWED_TYPES = ["video/mp4", "video/quicktime", "video/webm", "image/jpeg", "image/png"];

/**
 * Subida desde el navegador: el cuerpo de la petición es el archivo tal cual
 * (sin multipart) y se escribe en disco en streaming, sin cargarlo en memoria.
 * `?filename=` da el nombre; el tipo va en Content-Type.
 */
export const POST = route(async (req) => {
  const userId = await requireUser();
  const type = (req.headers.get("content-type") ?? "").split(";")[0].trim();
  if (!ALLOWED_TYPES.includes(type)) throw new HttpError(415, `Tipo de archivo no admitido (${type || "desconocido"})`);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES) throw new HttpError(413, TOO_BIG_MESSAGE);
  if (!req.body) throw new HttpError(400, "La petición no trae ningún archivo");

  const filename = new URL(req.url).searchParams.get("filename") ?? "archivo";
  const { url } = await saveStream(newKey(userId, filename), req.body);
  return json({ url }, { status: 201 });
});
