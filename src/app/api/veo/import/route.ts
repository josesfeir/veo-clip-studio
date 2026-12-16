import { z } from "zod";
import { HttpError, json, requireUser, route } from "@/lib/api";
import { MAX_UPLOAD_BYTES, TOO_BIG_MESSAGE } from "@/lib/limits";
import { newKey, saveStream } from "@/lib/storage";

export const runtime = "nodejs";

const body = z.object({ videoUrl: z.url() });

/**
 * Copia un MP4 encontrado en Veo al disco del servidor en streaming (sin
 * cargarlo en memoria). Devuelve su URL pública; el navegador crea luego el
 * clip con sus metadatos (duración, miniatura).
 */
export const POST = route(async (req) => {
  const userId = await requireUser();
  const { videoUrl } = body.parse(await req.json());
  if (!videoUrl.startsWith("https://")) throw new HttpError(400, "Solo se admiten URLs https");

  const res = await fetch(videoUrl, { redirect: "follow" });
  if (!res.ok || !res.body) throw new HttpError(502, `Veo respondió ${res.status} al descargar el vídeo`);
  const type = res.headers.get("content-type") ?? "";
  if (type && !type.startsWith("video/") && !type.includes("octet-stream")) {
    await res.body.cancel();
    throw new HttpError(400, `El enlace no es un vídeo (${type})`);
  }
  if (Number(res.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES) {
    await res.body.cancel();
    throw new HttpError(413, TOO_BIG_MESSAGE);
  }

  // saveStream también corta la copia si pasa del límite (por si no hay Content-Length).
  const { url } = await saveStream(newKey(userId, "veo.mp4"), res.body);
  return json({ url }, { status: 201 });
});
