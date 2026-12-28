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
 * Páginas de Facebook: publica Reels e historias. Usa la misma app de Meta que
 * Instagram (INSTAGRAM_APP_ID/SECRET) con su propia configuración de inicio de
 * sesión (FACEBOOK_CONFIG_ID), que pide los permisos de páginas.
 */
const VERSION = "v27.0";
const GRAPH = `https://graph.facebook.com/${VERSION}`;

function get(path: string, accessToken: string, fields: string, extra?: Record<string, string>) {
  return fetch(`${GRAPH}/${path}?${new URLSearchParams({ fields, access_token: accessToken, ...extra })}`);
}

function post(path: string, accessToken: string, body: Record<string, string>) {
  return fetch(`${GRAPH}/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify(body),
  });
}

export function authorizeUrl(state: string, req: Request) {
  const [appId, configId] = requireEnv("INSTAGRAM_APP_ID", "FACEBOOK_CONFIG_ID");
  return `https://www.facebook.com/${VERSION}/dialog/oauth?${new URLSearchParams({
    client_id: appId,
    config_id: configId,
    redirect_uri: redirectUri("facebook", req),
    response_type: "code",
    override_default_response_type: "true",
    state,
  })}`;
}

type Page = { id: string; name: string; access_token?: string; picture?: { data?: { url?: string } } };

/** Devuelve todas las páginas marcadas al conectar, cada una con su propio token. */
export async function exchangeCode(code: string, req: Request): Promise<ConnectedAccount[]> {
  const [appId, appSecret] = requireEnv("INSTAGRAM_APP_ID", "INSTAGRAM_APP_SECRET");
  const token = await readJson<{ access_token: string; expires_in?: number }>(
    await fetch(
      `${GRAPH}/oauth/access_token?${new URLSearchParams({
        client_id: appId,
        client_secret: appSecret,
        redirect_uri: redirectUri("facebook", req),
        code: code.replace(/#_$/, ""),
      })}`,
    ),
    "Facebook OAuth",
  );
  const { data = [] } = await readJson<{ data?: Page[] }>(
    await get("me/accounts", token.access_token, "id,name,access_token,picture{url}", { limit: "100" }),
    "Facebook (páginas)",
  );
  const pages = data.filter((p) => p.access_token);
  if (!pages.length) {
    throw new HttpError(
      400,
      "Meta no devolvió ninguna página de Facebook. Al conectar, marca tu página y acepta todos los permisos.",
    );
  }
  return pages.map((p) => ({
    externalId: p.id,
    name: p.name,
    avatarUrl: p.picture?.data?.url ?? null,
    accessToken: p.access_token!,
    refreshToken: null,
    // Con un token de usuario del sistema sin caducidad, el de la página tampoco caduca.
    expiresAt: token.expires_in ? new Date(Date.now() + token.expires_in * 1000) : null,
    scopes: "pages_show_list,pages_read_engagement,pages_manage_posts",
  }));
}

/** Los tokens de página no se renuevan: si caducan hay que volver a conectar. */
export async function refresh(): Promise<RefreshedToken> {
  throw new HttpError(401, "Vuelve a conectar la página de Facebook en Ajustes");
}

/**
 * Sube el vídeo y lo publica como Reel o historia. Facebook lo procesa después
 * de aceptarlo; se espera ~30 s y, si no ha terminado, `checkVideo` lo revisa
 * más tarde (al abrir Publicar o con el cron).
 */
export async function publish(input: PublishInput): Promise<PublishResult> {
  const story = input.options.facebookFormat === "story";
  const edge = `${input.externalId}/${story ? "video_stories" : "video_reels"}`;
  const what = story ? "Facebook (historia)" : "Facebook (Reel)";

  const { video_id: videoId, upload_url: uploadUrl } = await readJson<{ video_id: string; upload_url: string }>(
    await post(edge, input.accessToken, { upload_phase: "start" }),
    what,
  );
  await readJson(
    await fetch(uploadUrl, {
      method: "POST",
      headers: {
        Authorization: `OAuth ${input.accessToken}`,
        "Content-Type": "application/octet-stream",
        offset: "0",
        file_size: String(input.video.bytes.length),
      },
      body: new Uint8Array(input.video.bytes),
    }),
    "Facebook (subir vídeo)",
  );
  await readJson(
    await post(edge, input.accessToken, {
      upload_phase: "finish",
      video_id: videoId,
      ...(story ? {} : { video_state: "PUBLISHED", description: input.caption }),
    }),
    what,
  );

  for (let attempt = 0; attempt < 3; attempt++) {
    await sleep(10_000);
    const result = await checkVideo(input.accessToken, input.externalId, videoId, story);
    if (result) return result;
  }
  return { status: "processing", externalPostId: videoId, externalUrl: null };
}

type Phase = { status?: string; publish_status?: string; error?: { message?: string } };
type VideoStatus = { video_status?: string; uploading_phase?: Phase; processing_phase?: Phase; publishing_phase?: Phase };

/**
 * Revisa un vídeo ya enviado: resultado si está publicado, null si sigue en
 * proceso, error si Facebook lo rechazó. Un fallo al consultar cuenta como "en
 * proceso": Facebook ya aceptó el vídeo y darlo por fallido invitaría a duplicarlo.
 */
export async function checkVideo(accessToken: string, pageId: string, videoId: string, story: boolean): Promise<PublishResult | null> {
  const s = await get(videoId, accessToken, "status")
    .then((r) => (r.ok ? (r.json() as Promise<{ status?: VideoStatus }>) : null))
    .then((d) => d?.status)
    .catch(() => undefined);
  if (!s) return null;

  const phases = [s.uploading_phase, s.processing_phase, s.publishing_phase];
  const failed = phases.find((p) => p?.error || p?.status === "error");
  if (failed || ["error", "expired", "upload_failed"].includes(s.video_status ?? "")) {
    throw new HttpError(502, `Facebook no pudo publicar el vídeo: ${failed?.error?.message ?? s.video_status}`);
  }
  // La documentación usa "complete" y "completed" indistintamente.
  if (!s.publishing_phase?.status?.startsWith("complete")) return null;

  return {
    status: "published",
    externalPostId: videoId,
    externalUrl: story ? await storyUrl(accessToken, pageId, videoId) : `https://www.facebook.com/reel/${videoId}`,
  };
}

function storyUrl(accessToken: string, pageId: string, videoId: string): Promise<string | null> {
  return get(`${pageId}/stories`, accessToken, "media_id,url")
    .then((r) => (r.ok ? (r.json() as Promise<{ data?: { media_id?: string; url?: string }[] }>) : null))
    .then((d) => d?.data?.find((x) => String(x.media_id) === videoId)?.url ?? null)
    .catch(() => null);
}
