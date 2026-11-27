import { json, requireUser, route } from "@/lib/api";
import { runDuePublications } from "@/lib/publisher";

export const maxDuration = 300;

/**
 * Publica lo programado que ya toca (del usuario actual). La app lo llama al
 * abrir la página Publicar, así no depende solo de la frecuencia del cron.
 */
export const POST = route(async () => {
  const userId = await requireUser();
  return json(await runDuePublications(userId, 3));
});
