import "server-only";
import { and, eq } from "drizzle-orm";
import { HttpError } from "@/lib/api";
import { decrypt, encrypt } from "@/lib/crypto";
import { db, schema } from "@/lib/db";
import type { SocialAccount } from "@/lib/db/schema";
import type { ConnectedAccount, Platform, PublishInput, PublishResult, RefreshedToken } from "@/lib/social/common";
import * as facebook from "@/lib/social/facebook";
import * as instagram from "@/lib/social/instagram";
import * as tiktok from "@/lib/social/tiktok";
import * as youtube from "@/lib/social/youtube";

type Provider = {
  label: string;
  envVars: string[];
  authorizeUrl(state: string, req: Request): string;
  /** Facebook devuelve varias: una por cada página marcada. */
  exchangeCode(code: string, req: Request): Promise<ConnectedAccount | ConnectedAccount[]>;
  refresh(token: string): Promise<RefreshedToken>;
  publish(input: PublishInput): Promise<PublishResult>;
};

export const providers: Record<Platform, Provider> = {
  youtube: { label: "YouTube", envVars: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"], ...youtube },
  tiktok: { label: "TikTok", envVars: ["TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET"], ...tiktok },
  instagram: { label: "Instagram", envVars: ["INSTAGRAM_APP_ID", "INSTAGRAM_APP_SECRET"], ...instagram },
  facebook: { label: "Facebook", envVars: ["INSTAGRAM_APP_ID", "INSTAGRAM_APP_SECRET", "FACEBOOK_CONFIG_ID"], ...facebook },
};

export function isConfigured(platform: Platform) {
  return providers[platform].envVars.every((v) => !!process.env[v]);
}

export async function saveAccount(ownerId: string, platform: Platform, acc: ConnectedAccount) {
  const values = {
    name: acc.name,
    avatarUrl: acc.avatarUrl,
    accessToken: encrypt(acc.accessToken),
    refreshToken: acc.refreshToken ? encrypt(acc.refreshToken) : null,
    expiresAt: acc.expiresAt,
    tokenIssuedAt: new Date(),
    scopes: acc.scopes,
  };
  await db()
    .insert(schema.socialAccounts)
    .values({ ownerId, platform, externalId: acc.externalId, ...values })
    .onConflictDoUpdate({
      target: [schema.socialAccounts.ownerId, schema.socialAccounts.platform, schema.socialAccounts.externalId],
      set: { ...values, updatedAt: new Date() },
    });
}

export async function getAccount(ownerId: string, accountId: string) {
  const [acc] = await db()
    .select()
    .from(schema.socialAccounts)
    .where(and(eq(schema.socialAccounts.id, accountId), eq(schema.socialAccounts.ownerId, ownerId)));
  return acc ?? null;
}

/** Devuelve un access token válido, renovándolo si está a punto de caducar. */
export async function validAccessToken(acc: SocialAccount): Promise<string> {
  const platform = acc.platform as Platform;
  const now = Date.now();
  const expires = acc.expiresAt?.getTime() ?? Infinity;
  const access = decrypt(acc.accessToken);

  let needsRefresh = false;
  let refreshWith: string | null = null;
  if (platform === "instagram") {
    // Token largo: se renueva a sí mismo si quedan < 7 días y tiene > 24 h.
    if (expires < now) throw new HttpError(401, `La conexión con ${acc.name} caducó: vuelve a conectarla en Ajustes`);
    needsRefresh = expires - now < 7 * 86_400_000 && now - acc.tokenIssuedAt.getTime() > 86_400_000;
    refreshWith = access;
  } else {
    needsRefresh = expires - now < 5 * 60_000;
    refreshWith = acc.refreshToken ? decrypt(acc.refreshToken) : null;
    if (needsRefresh && !refreshWith) {
      throw new HttpError(401, `La conexión con ${acc.name} caducó: vuelve a conectarla en Ajustes`);
    }
  }
  if (!needsRefresh || !refreshWith) return access;

  let t: RefreshedToken;
  try {
    t = await providers[platform].refresh(refreshWith);
  } catch (err) {
    if (platform === "instagram" && expires > now) return access; // aún válido: se reintentará otro día
    throw new HttpError(401, `No se pudo renovar la conexión con ${acc.name}: vuelve a conectarla en Ajustes (${(err as Error).message})`);
  }
  await db()
    .update(schema.socialAccounts)
    .set({
      accessToken: encrypt(t.accessToken),
      ...(t.refreshToken ? { refreshToken: encrypt(t.refreshToken) } : {}),
      expiresAt: t.expiresAt,
      tokenIssuedAt: new Date(),
    })
    .where(eq(schema.socialAccounts.id, acc.id));
  return t.accessToken;
}
