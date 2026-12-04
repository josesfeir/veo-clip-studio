import { z } from "zod";
import { json, requireUser, route } from "@/lib/api";
import { probeSize, scanVeoPage } from "@/lib/veo";
import { loadVeoState } from "@/lib/veo-session";

export const runtime = "nodejs";
export const maxDuration = 120;

const body = z.object({ url: z.url() });

/** Lista los vídeos MP4 disponibles en una página de Veo. */
export const POST = route(async (req) => {
  const userId = await requireUser();
  const { url } = body.parse(await req.json());
  const result = await scanVeoPage(url, await loadVeoState(userId));
  // El peso de cada vídeo, para avisar antes de importar el partido completo.
  const sizes = await Promise.all(result.videos.map((v) => probeSize(v.url)));
  return json({ ...result, videos: result.videos.map((v, i) => ({ ...v, size: sizes[i] })) });
});
