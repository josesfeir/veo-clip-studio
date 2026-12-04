import { put } from "@vercel/blob";
import { z } from "zod";
import { HttpError, json, requireUser, route } from "@/lib/api";
import { MAX_VIDEO_BYTES, TOO_BIG_MESSAGE } from "@/lib/limits";

export const runtime = "nodejs";
export const maxDuration = 300;


const body = z.object({ videoUrl: z.url() });

/**
 * Copia un MP4 encontrado en Veo a Vercel Blob en streaming (sin cargarlo en
 * memoria). Devuelve la URL del Blob; el navegador crea luego el clip con sus
 * metadatos (duración, miniatura).
 */
export const POST = route(async (req) => {
  const userId = await requireUser();
  const { videoUrl } = body.parse(await req.json());
  if (!videoUrl.startsWith("https://")) throw new HttpError(400, "Solo se admiten URLs https");

  const res = await fetch(videoUrl, { redirect: "follow" });
  if (!res.ok || !res.body) throw new HttpError(502, `Veo respondió ${res.status} al descargar el vídeo`);
  const type = res.headers.get("content-type") ?? "";
  if (type && !type.startsWith("video/") && !type.includes("octet-stream")) {
    throw new HttpError(400, `El enlace no es un vídeo (${type})`);
  }
  const length = Number(res.headers.get("content-length") ?? 0);
  if (length > MAX_VIDEO_BYTES) {
    await res.body.cancel();
    throw new HttpError(413, TOO_BIG_MESSAGE);
  }

  // Sin Content-Length no se sabe el tamaño de antemano: se cuenta mientras se
  // copia y se corta en cuanto pasa del límite, antes de gastar más cuota.
  let copied = 0;
  const limited = res.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        copied += chunk.byteLength;
        if (copied > MAX_VIDEO_BYTES) controller.error(new HttpError(413, TOO_BIG_MESSAGE));
        else controller.enqueue(chunk);
      },
    }),
  );

  try {
    const blob = await put(`clips/${userId}/veo-${Date.now()}.mp4`, limited, {
      access: "public",
      contentType: "video/mp4",
      addRandomSuffix: true,
      multipart: true,
    });
    return json({ url: blob.url }, { status: 201 });
  } catch (err) {
    // El SDK de Blob puede envolver el error del stream: se devuelve el aviso claro.
    if (copied > MAX_VIDEO_BYTES) throw new HttpError(413, TOO_BIG_MESSAGE);
    throw err;
  }
});
