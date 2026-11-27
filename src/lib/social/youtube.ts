import "server-only";
import { HttpError } from "@/lib/api";
import {
  readJson,
  redirectUri,
  requireEnv,
  type ConnectedAccount,
  type PublishInput,
  type PublishResult,
  type RefreshedToken,
} from "@/lib/social/common";

/**
 * YouTube Data API v3 (Google OAuth 2.0 + subida reanudable).
 * Docs: developers.google.com/youtube/v3/guides/using_resumable_upload_protocol
 * Los vídeos verticales de hasta 3 minutos se publican como Shorts.
 */
const SCOPES = ["https://www.googleapis.com/auth/youtube.upload", "https://www.googleapis.com/auth/youtube.readonly"];

export function authorizeUrl(state: string, req: Request) {
  const [clientId] = requireEnv("GOOGLE_CLIENT_ID");
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri("youtube", req),
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent", // garantiza refresh_token aunque ya se hubiera autorizado
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

type TokenResponse = { access_token: string; expires_in: number; refresh_token?: string; scope?: string };

async function token(body: Record<string, string>) {
  const [clientId, clientSecret] = requireEnv("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...body }),
  });
  return readJson<TokenResponse>(res, "Google OAuth");
}

export async function exchangeCode(code: string, req: Request): Promise<ConnectedAccount> {
  const t = await token({ code, grant_type: "authorization_code", redirect_uri: redirectUri("youtube", req) });
  const res = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", {
    headers: { Authorization: `Bearer ${t.access_token}` },
  });
  const data = await readJson<{ items?: { id: string; snippet?: { title?: string; thumbnails?: { default?: { url?: string } } } }[] }>(
    res,
    "YouTube",
  );
  const channel = data.items?.[0];
  if (!channel) throw new HttpError(400, "Esta cuenta de Google no tiene canal de YouTube. Créalo en youtube.com y vuelve a conectar.");
  return {
    externalId: channel.id,
    name: channel.snippet?.title ?? "YouTube",
    avatarUrl: channel.snippet?.thumbnails?.default?.url ?? null,
    accessToken: t.access_token,
    refreshToken: t.refresh_token ?? null,
    expiresAt: new Date(Date.now() + t.expires_in * 1000),
    scopes: t.scope ?? null,
  };
}

export async function refresh(refreshToken: string): Promise<RefreshedToken> {
  const t = await token({ grant_type: "refresh_token", refresh_token: refreshToken });
  // Google no rota el refresh token: se conserva el anterior.
  return { accessToken: t.access_token, refreshToken: t.refresh_token ?? null, expiresAt: new Date(Date.now() + t.expires_in * 1000) };
}

export async function publish(input: PublishInput): Promise<PublishResult> {
  const scheduled = input.scheduledAt && input.scheduledAt.getTime() > Date.now() + 60_000;
  const body = {
    snippet: {
      title: (input.title.replace(/[<>]/g, "").trim() || "Clip").slice(0, 100),
      description: input.caption.slice(0, 4900),
      categoryId: "17", // Deportes
    },
    status: {
      // publishAt exige privacyStatus "private": YouTube lo hace público a esa hora.
      privacyStatus: scheduled ? "private" : (input.options.youtubeVisibility ?? "public"),
      ...(scheduled ? { publishAt: input.scheduledAt!.toISOString() } : {}),
      selfDeclaredMadeForKids: false,
      embeddable: true,
    },
  };

  const init = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Length": String(input.video.bytes.length),
      "X-Upload-Content-Type": "video/mp4",
    },
    body: JSON.stringify(body),
  });
  if (!init.ok) await readJson(init, "YouTube (inicio de subida)");
  const uploadUrl = init.headers.get("location");
  if (!uploadUrl) throw new HttpError(502, "YouTube no devolvió la URL de subida");

  const put = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": "video/mp4", "Content-Length": String(input.video.bytes.length) },
    body: new Uint8Array(input.video.bytes),
  });
  const video = await readJson<{ id: string }>(put, "YouTube (subida)");
  return {
    status: scheduled ? "scheduled" : "published",
    externalPostId: video.id,
    externalUrl: `https://www.youtube.com/shorts/${video.id}`,
  };
}
