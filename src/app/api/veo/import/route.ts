import { put } from "@vercel/blob";
import { z } from "zod";
import { HttpError, json, requireUser, route } from "@/lib/api";

export const runtime = "nodejs";
export const maxDuration = 300;

const MAX_BYTES = 2 * 1024 * 1024 * 1024;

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
  if (length > MAX_BYTES) throw new HttpError(413, "El vídeo supera 2 GB");

  const blob = await put(`clips/${userId}/veo-${Date.now()}.mp4`, res.body, {
    access: "public",
    contentType: "video/mp4",
    addRandomSuffix: true,
    multipart: true,
  });
  return json({ url: blob.url }, { status: 201 });
});
