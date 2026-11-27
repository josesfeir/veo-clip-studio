import { HttpError, json, requireUser, route } from "@/lib/api";
import { getAccount, validAccessToken } from "@/lib/social";
import { creatorInfo } from "@/lib/social/tiktok";

/** Opciones de privacidad y duración máxima de una cuenta de TikTok (obligatorio según sus normas). */
export const GET = route(async (req) => {
  const userId = await requireUser();
  const accountId = new URL(req.url).searchParams.get("accountId") ?? "";
  const account = await getAccount(userId, accountId).catch(() => null);
  if (!account || account.platform !== "tiktok") throw new HttpError(404, "Cuenta de TikTok no encontrada");
  return json(await creatorInfo(await validAccessToken(account)));
});
