import "server-only";
import { HttpError } from "@/lib/api";
import {
  readJson,
  redirectUri,
  requireEnv,
  sleep,
  type ConnectedAccount,
  type PublishInput,
  type PublishResult,
  type RefreshedToken,
} from "@/lib/social/common";

/**
 * Instagram API con Instagram Login (cuentas profesionales, sin página de Facebook).
 * Docs: developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login
 * Publica Reels a partir de la URL pública del vídeo (/files/... en la app).
 */
const GRAPH = "https://graph.instagram.com/v27.0";
const SCOPES = "instagram_business_basic,instagram_business_content_publish";

export function authorizeUrl(state: string, req: Request) {
  const [appId] = requireEnv("INSTAGRAM_APP_ID");
  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirectUri("instagram", req),
    response_type: "code",
    scope: SCOPES,
    state,
  });
  return `https://www.instagram.com/oauth/authorize?${params}`;
}

type LongLived = { access_token: string; expires_in: number };

export async function exchangeCode(rawCode: string, req: Request): Promise<ConnectedAccount> {
  const [appId, appSecret] = requireEnv("INSTAGRAM_APP_ID", "INSTAGRAM_APP_SECRET");
  const code = rawCode.replace(/#_$/, "");

  // 1) Token corto (1 hora)
  const res = await fetch("https://api.instagram.com/oauth/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: appId,
      client_secret: appSecret,
      grant_type: "authorization_code",
      redirect_uri: redirectUri("instagram", req),
      code,
    }),
  });
  const raw = await readJson<
    { access_token: string; permissions?: string } | { data: { access_token: string; permissions?: string }[] }
  >(res, "Instagram OAuth");
  const short = "data" in raw ? raw.data[0] : raw;

  // 2) Token largo (60 días)
  const long = await readJson<LongLived>(
    await fetch(
      `https://graph.instagram.com/access_token?${new URLSearchParams({
        grant_type: "ig_exchange_token",
        client_secret: appSecret,
        access_token: short.access_token,
      })}`,
    ),
    "Instagram (token largo)",
  );

  // 3) Perfil
  const meRaw = await readJson<Me | { data: Me[] }>(
    await fetch(`${GRAPH}/me?${new URLSearchParams({ fields: "user_id,username,profile_picture_url,account_type", access_token: long.access_token })}`),
    "Instagram (perfil)",
  );
  const me = "data" in meRaw ? meRaw.data[0] : meRaw;

  return {
    externalId: me.user_id,
    name: `@${me.username}`,
    avatarUrl: me.profile_picture_url ?? null,
    accessToken: long.access_token,
    refreshToken: null,
    expiresAt: new Date(Date.now() + long.expires_in * 1000),
    scopes: short.permissions ?? SCOPES,
  };
}

type Me = { user_id: string; username: string; profile_picture_url?: string; account_type?: string };

/** El token largo se renueva con él mismo (debe tener más de 24 h y no haber caducado). */
export async function refresh(accessToken: string): Promise<RefreshedToken> {
  const t = await readJson<LongLived>(
    await fetch(
      `https://graph.instagram.com/refresh_access_token?${new URLSearchParams({ grant_type: "ig_refresh_token", access_token: accessToken })}`,
    ),
    "Instagram (renovar token)",
  );
  return { accessToken: t.access_token, expiresAt: new Date(Date.now() + t.expires_in * 1000) };
}

/** Duración máxima de una historia publicada por API. */
export const STORY_MAX_SECONDS = 60;

const headers = (accessToken: string) => ({ Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" });

/**
 * Publica un Reel o una historia. Instagram descarga el vídeo de la URL pública
 * y lo procesa; se espera como mucho ~30 s. Si aún no ha terminado, se devuelve
 * "processing" con el id del contenedor y `checkContainer` lo termina después
 * (al abrir Publicar o con el cron), sin agotar el tiempo de la función.
 */
export async function publish(input: PublishInput): Promise<PublishResult> {
  const story = input.options.instagramFormat === "story";

  // 1) Contenedor. Las historias no admiten texto ni las opciones de los Reels.
  const container = await readJson<{ id: string }>(
    await fetch(`${GRAPH}/${input.externalId}/media`, {
      method: "POST",
      headers: headers(input.accessToken),
      body: JSON.stringify(
        story
          ? { media_type: "STORIES", video_url: input.video.url }
          : {
              media_type: "REELS",
              video_url: input.video.url,
              caption: input.caption.slice(0, 2200),
              share_to_feed: true,
              thumb_offset: 1000,
            },
      ),
    }),
    story ? "Instagram (crear historia)" : "Instagram (crear Reel)",
  );

  // 2) Espera corta: los clips cortos suelen estar listos en unos segundos.
  for (let attempt = 0; attempt < 3; attempt++) {
    await sleep(10_000);
    const result = await checkContainer(input.accessToken, input.externalId, container.id);
    if (result) return result;
  }
  return { status: "processing", externalPostId: container.id, externalUrl: null };
}

/**
 * Revisa un contenedor: si ya está procesado, lo publica y devuelve el
 * resultado; si sigue en proceso, devuelve null; si falló, lanza un error.
 */
export async function checkContainer(accessToken: string, externalId: string, containerId: string): Promise<PublishResult | null> {
  const auth = headers(accessToken);
  const s = await readJson<{ status_code: string; status?: string }>(
    await fetch(`${GRAPH}/${containerId}?fields=status_code,status`, { headers: auth }),
    "Instagram (estado)",
  );
  if (s.status_code === "ERROR" || s.status_code === "EXPIRED") {
    throw new HttpError(502, `Instagram no pudo procesar el vídeo: ${s.status ?? s.status_code}`);
  }
  if (s.status_code !== "FINISHED") return null;

  const media = await readJson<{ id: string }>(
    await fetch(`${GRAPH}/${externalId}/media_publish`, {
      method: "POST",
      headers: auth,
      body: JSON.stringify({ creation_id: containerId }),
    }),
    "Instagram (publicar)",
  );
  const link = await fetch(`${GRAPH}/${media.id}?fields=permalink`, { headers: auth })
    .then((r) => (r.ok ? (r.json() as Promise<{ permalink?: string }>) : null))
    .catch(() => null);

  return { status: "published", externalPostId: media.id, externalUrl: link?.permalink ?? null };
}
