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
 * Instagram (cuentas profesionales). Publica Reels e historias a partir de la
 * URL pública del vídeo (/files/... en la app). Dos formas de conectar:
 *
 * - Inicio de sesión unificado (apps de Meta creadas desde finales de 2026):
 *   se activa con INSTAGRAM_CONFIG_ID. INSTAGRAM_APP_ID/SECRET son el
 *   identificador y la clave secreta de la app (Configuración de la app → Básica).
 *   El login pasa por facebook.com/dialog/oauth con la configuración, el token
 *   es de usuario del sistema (no caduca) y la API es graph.facebook.com.
 * - Instagram Login (apps anteriores): sin INSTAGRAM_CONFIG_ID, con el
 *   "Instagram app ID/secret"; token de 60 días que se renueva solo y API en
 *   graph.instagram.com.
 */
const VERSION = "v27.0";
const unified = () => !!process.env.INSTAGRAM_CONFIG_ID;
const graph = () => (unified() ? `https://graph.facebook.com/${VERSION}` : `https://graph.instagram.com/${VERSION}`);
const SCOPES = "instagram_business_basic,instagram_business_content_publish";

/** Llamada a la API con el token como parámetro (vale para los dos hosts). */
function api(path: string, accessToken: string, init?: { method?: string; body?: unknown; fields?: string }) {
  const params = new URLSearchParams({ access_token: accessToken });
  if (init?.fields) params.set("fields", init.fields);
  return fetch(`${graph()}/${path}?${params}`, {
    method: init?.method ?? "GET",
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
}

export function authorizeUrl(state: string, req: Request) {
  const [appId] = requireEnv("INSTAGRAM_APP_ID");
  if (unified()) {
    const params = new URLSearchParams({
      client_id: appId,
      config_id: process.env.INSTAGRAM_CONFIG_ID!,
      redirect_uri: redirectUri("instagram", req),
      response_type: "code",
      override_default_response_type: "true",
      state,
    });
    return `https://www.facebook.com/${VERSION}/dialog/oauth?${params}`;
  }
  const params = new URLSearchParams({
    client_id: appId,
    redirect_uri: redirectUri("instagram", req),
    response_type: "code",
    scope: SCOPES,
    state,
  });
  return `https://www.instagram.com/oauth/authorize?${params}`;
}

export async function exchangeCode(rawCode: string, req: Request): Promise<ConnectedAccount> {
  const code = rawCode.replace(/#_$/, "");
  return unified() ? exchangeUnified(code, req) : exchangeInstagramLogin(code, req);
}

type IgAccount = { id: string; username?: string; profile_picture_url?: string };

async function exchangeUnified(code: string, req: Request): Promise<ConnectedAccount> {
  const [appId, appSecret] = requireEnv("INSTAGRAM_APP_ID", "INSTAGRAM_APP_SECRET");
  const token = await readJson<{ access_token: string; expires_in?: number }>(
    await fetch(
      `https://graph.facebook.com/${VERSION}/oauth/access_token?${new URLSearchParams({
        client_id: appId,
        client_secret: appSecret,
        redirect_uri: redirectUri("instagram", req),
        code,
      })}`,
    ),
    "Instagram OAuth",
  );

  const fields = "id,username,profile_picture_url";
  // Cuentas de Instagram elegidas en la pantalla de permisos de la configuración.
  let accounts = await api("me/assigned_instagram_accounts", token.access_token, { fields })
    .then((r) => (r.ok ? (r.json() as Promise<{ data?: IgAccount[] }>) : null))
    .then((d) => d?.data ?? [])
    .catch(() => [] as IgAccount[]);
  if (!accounts.length) {
    // Alternativa: cuentas de Instagram vinculadas a páginas de Facebook.
    const pages = await readJson<{ data?: { instagram_business_account?: IgAccount }[] }>(
      await api("me/accounts", token.access_token, { fields: `instagram_business_account{${fields}}` }),
      "Instagram (cuentas)",
    );
    accounts = (pages.data ?? []).flatMap((p) => (p.instagram_business_account ? [p.instagram_business_account] : []));
  }
  const ig = accounts[0];
  if (!ig) {
    throw new HttpError(
      400,
      "Meta no devolvió ninguna cuenta de Instagram. Al conectar, marca tu cuenta profesional en la pantalla de permisos.",
    );
  }
  if (!ig.username) {
    const profile = await readJson<IgAccount>(await api(ig.id, token.access_token, { fields }), "Instagram (perfil)");
    Object.assign(ig, profile);
  }

  return {
    externalId: ig.id,
    name: `@${ig.username ?? ig.id}`,
    avatarUrl: ig.profile_picture_url ?? null,
    accessToken: token.access_token,
    refreshToken: null,
    // El token de usuario del sistema no caduca (expires_in ausente o 0).
    expiresAt: token.expires_in ? new Date(Date.now() + token.expires_in * 1000) : null,
    scopes: "instagram_basic,instagram_content_publish",
  };
}

type LongLived = { access_token: string; expires_in: number };
type Me = { user_id: string; username: string; profile_picture_url?: string; account_type?: string };

async function exchangeInstagramLogin(code: string, req: Request): Promise<ConnectedAccount> {
  const [appId, appSecret] = requireEnv("INSTAGRAM_APP_ID", "INSTAGRAM_APP_SECRET");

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
    await api("me", long.access_token, { fields: "user_id,username,profile_picture_url,account_type" }),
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

/**
 * El token largo de Instagram Login se renueva con él mismo (debe tener más de
 * 24 h y no haber caducado). Los del inicio de sesión unificado no caducan y
 * nunca llegan aquí.
 */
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
    await api(`${input.externalId}/media`, input.accessToken, {
      method: "POST",
      body: story
        ? { media_type: "STORIES", video_url: input.video.url }
        : {
            media_type: "REELS",
            video_url: input.video.url,
            caption: input.caption.slice(0, 2200),
            share_to_feed: true,
            thumb_offset: 1000,
          },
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
  const s = await readJson<{ status_code: string; status?: string }>(
    await api(containerId, accessToken, { fields: "status_code,status" }),
    "Instagram (estado)",
  );
  if (s.status_code === "ERROR" || s.status_code === "EXPIRED") {
    throw new HttpError(502, `Instagram no pudo procesar el vídeo: ${s.status ?? s.status_code}`);
  }
  if (s.status_code !== "FINISHED") return null;

  const media = await readJson<{ id: string }>(
    await api(`${externalId}/media_publish`, accessToken, { method: "POST", body: { creation_id: containerId } }),
    "Instagram (publicar)",
  );
  const link = await api(media.id, accessToken, { fields: "permalink" })
    .then((r) => (r.ok ? (r.json() as Promise<{ permalink?: string }>) : null))
    .catch(() => null);

  return { status: "published", externalPostId: media.id, externalUrl: link?.permalink ?? null };
}
