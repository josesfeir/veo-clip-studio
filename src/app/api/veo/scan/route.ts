import { z } from "zod";
import { json, requireUser, route } from "@/lib/api";
import { scanVeoPage } from "@/lib/veo";
import { loadVeoState } from "@/lib/veo-session";

export const runtime = "nodejs";
export const maxDuration = 120;

const body = z.object({ url: z.url() });

/** Lista los vídeos MP4 disponibles en una página de Veo. */
export const POST = route(async (req) => {
  const userId = await requireUser();
  const { url } = body.parse(await req.json());
  const result = await scanVeoPage(url, await loadVeoState(userId));
  return json(result);
});
