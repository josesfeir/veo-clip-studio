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
 * TikTok Content Posting API (Login Kit web + Direct Post / Inbox).
 * Docs: developers.tiktok.com/doc/content-posting-api-reference-direct-post
 *
 * Hasta que TikTok audite tu app, las publicaciones directas solo pueden ser
 * privadas (SELF_ONLY). El modo "borrador" (Inbox) no tiene esa limitación:
 * el vídeo llega a la app de TikTok y lo publicas desde el móvil.
 */
const SCOPES = "user.info.basic,video.publish,video.upload";
const API = "https://open.tiktokapis.com/v2";

export function authorizeUrl(state: string, req: Request) {
  const [clientKey] = requireEnv("TIKTOK_CLIENT_KEY");
  const params = new URLSearchParams({
    client_key: clientKey,
    scope: SCOPES,
    response_type: "code",
    redirect_uri: redirectUri("tiktok", req),
    state,
  });
  return `https://www.tiktok.com/v2/auth/authorize/?${params}`;
}

type TokenResponse = {
  access_token: string;
  expires_in: number;
  refresh_token: string;
  refresh_expires_in: number;
  open_id: string;
  scope: string;
  error?: string;
  error_description?: string;
};

async function token(body: Record<string, string>) {
  const [clientKey, clientSecret] = requireEnv("TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET");
  const res = await fetch(`${API}/oauth/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_key: clientKey, client_secret: clientSecret, ...body }),
  });
  const t = await readJson<TokenResponse>(res, "TikTok OAuth");
  if (t.error) throw new HttpError(502, `TikTok OAuth: ${t.error_description ?? t.error}`);
  return t;
}

type Envelope<T> = { data: T; error: { code: string; message: string } };

async function api<T>(path: string, accessToken: string, body?: unknown, method = "POST"): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json; charset=UTF-8" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await readJson<Envelope<T>>(res, "TikTok");
  if (json.error && json.error.code !== "ok") {
    const hint =
      json.error.code === "unaudited_client_can_only_post_to_private_accounts"
        ? " (tu app de TikTok no está auditada: usa privacidad «Solo yo» o el modo borrador)"
        : "";
    throw new HttpError(502, `TikTok: ${json.error.code} ${json.error.message}${hint}`);
  }
  return json.data;
}

export async function exchangeCode(code: string, req: Request): Promise<ConnectedAccount> {
  const t = await token({ code, grant_type: "authorization_code", redirect_uri: redirectUri("tiktok", req) });
  const info = await api<{ user: { open_id: string; display_name?: string; avatar_url?: string } }>(
    "/user/info/?fields=open_id,avatar_url,display_name",
    t.access_token,
    undefined,
    "GET",
  );
  return {
    externalId: t.open_id,
    name: info.user.display_name ?? "TikTok",
    avatarUrl: info.user.avatar_url ?? null,
    accessToken: t.access_token,
    refreshToken: t.refresh_token,
    expiresAt: new Date(Date.now() + t.expires_in * 1000),
    scopes: t.scope,
  };
}

export async function refresh(refreshToken: string): Promise<RefreshedToken> {
  // TikTok rota el refresh token: hay que guardar siempre el nuevo.
  const t = await token({ grant_type: "refresh_token", refresh_token: refreshToken });
  return { accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: new Date(Date.now() + t.expires_in * 1000) };
}

export type CreatorInfo = {
  creator_nickname: string;
  creator_username: string;
  privacy_level_options: string[];
  comment_disabled: boolean;
  max_video_post_duration_sec: number;
};

export function creatorInfo(accessToken: string) {
  return api<CreatorInfo>("/post/publish/creator_info/query/", accessToken, {});
}

/** Reparte el vídeo en trozos según las reglas de TikTok (5–64 MB; el último absorbe el resto). */
function chunking(size: number) {
  const MAX_SINGLE = 64 * 1024 * 1024;
  if (size <= MAX_SINGLE) return { chunkSize: size, count: 1 };
  const chunkSize = 10 * 1024 * 1024;
  return { chunkSize, count: Math.floor(size / chunkSize) };
}

export async function publish(input: PublishInput): Promise<PublishResult> {
  const size = input.video.bytes.length;
  const { chunkSize, count } = chunking(size);
  const sourceInfo = { source: "FILE_UPLOAD", video_size: size, chunk_size: chunkSize, total_chunk_count: count };
  const draft = input.options.tiktokMode === "draft";

  let init: { publish_id: string; upload_url: string };
  if (draft) {
    init = await api("/post/publish/inbox/video/init/", input.accessToken, { source_info: sourceInfo });
  } else {
    const creator = await creatorInfo(input.accessToken);
    const privacy = input.options.tiktokPrivacy;
    if (!privacy || !creator.privacy_level_options.includes(privacy)) {
      throw new HttpError(400, `Elige una privacidad válida para TikTok (${creator.privacy_level_options.join(", ")})`);
    }
    init = await api("/post/publish/video/init/", input.accessToken, {
      post_info: {
        title: input.caption.slice(0, 2200),
        privacy_level: privacy,
        disable_comment: creator.comment_disabled || !input.options.tiktokAllowComments,
        disable_duet: true,
        disable_stitch: true,
        video_cover_timestamp_ms: 1000,
      },
      source_info: sourceInfo,
    });
  }

  for (let i = 0; i < count; i++) {
    const start = i * chunkSize;
    const end = i === count - 1 ? size : start + chunkSize; // el último trozo incluye el resto
    const res = await fetch(init.upload_url, {
      method: "PUT",
      headers: {
        "Content-Type": "video/mp4",
        "Content-Length": String(end - start),
        "Content-Range": `bytes ${start}-${end - 1}/${size}`,
      },
      body: new Uint8Array(input.video.bytes.subarray(start, end)),
    });
    if (res.status !== 201 && res.status !== 206) {
      throw new HttpError(502, `TikTok rechazó el trozo ${i + 1}/${count} (${res.status}): ${(await res.text()).slice(0, 200)}`);
    }
  }

  // Esperar un poco a que TikTok procese; si tarda, se revisa más tarde.
  for (let attempt = 0; attempt < 8; attempt++) {
    await sleep(5000);
    const s = await fetchStatus(input.accessToken, init.publish_id);
    if (s.status === "FAILED") throw new HttpError(502, `TikTok no pudo publicar: ${s.fail_reason ?? "desconocido"}`);
    if (s.status === "PUBLISH_COMPLETE" || s.status === "SEND_TO_USER_INBOX") {
      return { status: "published", externalPostId: init.publish_id, externalUrl: null };
    }
  }
  return { status: "processing", externalPostId: init.publish_id, externalUrl: null };
}

export function fetchStatus(accessToken: string, publishId: string) {
  return api<{ status: string; fail_reason?: string }>("/post/publish/status/fetch/", accessToken, { publish_id: publishId });
}
