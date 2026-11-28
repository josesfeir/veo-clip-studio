import "server-only";
import { HttpError } from "@/lib/api";

export const PLATFORMS = ["youtube", "tiktok", "instagram"] as const;
export type Platform = (typeof PLATFORMS)[number];

export function isPlatform(value: string): value is Platform {
  return (PLATFORMS as readonly string[]).includes(value);
}

/**
 * URL pública de la app, usada en las redirect URI de OAuth (deben coincidir
 * exactamente con las registradas en cada portal de desarrolladores).
 */
export function appUrl(req?: Request): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (req) return new URL(req.url).origin;
  return "http://localhost:3000";
}

export function redirectUri(platform: Platform, req?: Request) {
  return `${appUrl(req)}/api/social/${platform}/callback`;
}

/** Tokens y perfil que devuelve cada red tras el OAuth. */
export type ConnectedAccount = {
  externalId: string;
  name: string;
  avatarUrl: string | null;
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  scopes: string | null;
};

export type RefreshedToken = {
  accessToken: string;
  refreshToken?: string | null;
  expiresAt: Date | null;
};

export type PublishInput = {
  accessToken: string;
  externalId: string;
  video: { url: string; bytes: Buffer };
  title: string;
  caption: string;
  scheduledAt?: Date;
  options: {
    tiktokPrivacy?: string;
    tiktokMode?: "direct" | "draft";
    tiktokAllowComments?: boolean;
    youtubeVisibility?: "public" | "unlisted" | "private";
    instagramFormat?: "reel" | "story";
  };
};

export type PublishResult = {
  /** published: ya visible · processing: la red aún lo procesa · scheduled: la red lo publicará sola */
  status: "published" | "processing" | "scheduled";
  externalPostId: string | null;
  externalUrl: string | null;
};

export function requireEnv(...names: string[]): string[] {
  const values = names.map((n) => process.env[n]);
  const missing = names.filter((_, i) => !values[i]);
  if (missing.length) throw new HttpError(503, `Faltan variables de entorno: ${missing.join(", ")}`);
  return values as string[];
}

export async function readJson<T>(res: Response, what: string): Promise<T> {
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* respuesta no JSON */
  }
  if (!res.ok) {
    const detail =
      (data as { error?: { message?: string } | string; error_description?: string } | null) ?? null;
    const msg =
      (typeof detail?.error === "object" ? detail.error?.message : undefined) ??
      detail?.error_description ??
      (typeof detail?.error === "string" ? detail.error : undefined) ??
      text.slice(0, 300);
    throw new HttpError(502, `${what} respondió ${res.status}: ${msg}`);
  }
  return data as T;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
