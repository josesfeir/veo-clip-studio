import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { json, requireUser, route } from "@/lib/api";
import { db, schema } from "@/lib/db";
import { isConfigured, providers } from "@/lib/social";
import { PLATFORMS, redirectUri } from "@/lib/social/common";

/** Cuentas conectadas + estado de configuración de cada red (sin tokens). */
export const GET = route(async (req) => {
  const userId = await requireUser();
  const accounts = await db()
    .select({
      id: schema.socialAccounts.id,
      platform: schema.socialAccounts.platform,
      name: schema.socialAccounts.name,
      avatarUrl: schema.socialAccounts.avatarUrl,
      expiresAt: schema.socialAccounts.expiresAt,
    })
    .from(schema.socialAccounts)
    .where(eq(schema.socialAccounts.ownerId, userId));
  const platforms = PLATFORMS.map((p) => ({
    platform: p,
    label: providers[p].label,
    configured: isConfigured(p),
    envVars: providers[p].envVars,
    redirectUri: redirectUri(p, req),
  }));
  return json({ accounts, platforms });
});

const del = z.object({ id: z.uuid() });

export const DELETE = route(async (req) => {
  const userId = await requireUser();
  const { id } = del.parse(await req.json());
  await db()
    .delete(schema.socialAccounts)
    .where(and(eq(schema.socialAccounts.id, id), eq(schema.socialAccounts.ownerId, userId)));
  return json({ ok: true });
});
