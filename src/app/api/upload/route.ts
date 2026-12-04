import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api";
import { MAX_VIDEO_BYTES } from "@/lib/limits";

/**
 * Subidas directas navegador -> Vercel Blob (evita el límite de 4,5 MB de las
 * funciones). Aquí solo se firma el token; el archivo nunca pasa por el servidor.
 */
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        const userId = await requireUser();
        if (!pathname.startsWith(`clips/${userId}/`)) {
          throw new Error("Ruta de subida no permitida");
        }
        return {
          allowedContentTypes: ["video/mp4", "video/quicktime", "video/webm", "image/jpeg", "image/png"],
          maximumSizeInBytes: MAX_VIDEO_BYTES,
          addRandomSuffix: true,
        };
      },
    });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error de subida";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
