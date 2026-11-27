import "server-only";
import { and, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { Publication } from "@/lib/db/schema";
import type { Platform } from "@/lib/social/common";
import { providers, validAccessToken } from "@/lib/social";
import { fetchStatus } from "@/lib/social/tiktok";

// account_id es texto (compatibilidad con la tabla anterior); el id de la cuenta es uuid.
const accountJoin = sql`${schema.socialAccounts.id}::text = ${schema.publications.accountId}`;

const MAX_VIDEO_BYTES = 300 * 1024 * 1024; // límite de Instagram para Reels; de sobra para clips

async function downloadVideo(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`No se pudo leer el vídeo exportado (${res.status})`);
  const length = Number(res.headers.get("content-length") ?? 0);
  if (length > MAX_VIDEO_BYTES) throw new Error("El vídeo supera 300 MB");
  return Buffer.from(await res.arrayBuffer());
}

/**
 * Publica una publicación concreta. La "reclama" primero (scheduled -> sending)
 * para que el cron y el botón no la publiquen dos veces.
 */
export async function runPublication(id: string): Promise<Publication> {
  const [claimed] = await db()
    .update(schema.publications)
    .set({ status: "sending", errorMessage: null })
    .where(and(eq(schema.publications.id, id), eq(schema.publications.status, "scheduled")))
    .returning();
  if (!claimed) {
    const [current] = await db().select().from(schema.publications).where(eq(schema.publications.id, id));
    return current;
  }

  try {
    const [row] = await db()
      .select({ clip: schema.clips, account: schema.socialAccounts })
      .from(schema.clips)
      .innerJoin(schema.socialAccounts, sql`${schema.socialAccounts.id}::text = ${claimed.accountId}`)
      .where(and(eq(schema.clips.id, claimed.clipId), eq(schema.socialAccounts.ownerId, claimed.ownerId)));
    if (!row) throw new Error("El clip o la cuenta conectada ya no existen");
    if (!row.clip.processedUrl) throw new Error("El clip no tiene vídeo exportado");

    const platform = row.account.platform as Platform;
    const accessToken = await validAccessToken(row.account);
    const bytes = platform === "instagram" ? Buffer.alloc(0) : await downloadVideo(row.clip.processedUrl);

    const result = await providers[platform].publish({
      accessToken,
      externalId: row.account.externalId,
      video: { url: row.clip.processedUrl, bytes },
      title: claimed.title ?? row.clip.title,
      caption: claimed.content,
      scheduledAt: claimed.scheduledAt ?? undefined,
      options: claimed.options ?? {},
    });

    const [done] = await db()
      .update(schema.publications)
      .set({ status: result.status, externalPostId: result.externalPostId, externalUrl: result.externalUrl })
      .where(eq(schema.publications.id, id))
      .returning();
    await db().update(schema.clips).set({ status: "published" }).where(eq(schema.clips.id, claimed.clipId));
    return done;
  } catch (err) {
    const [failed] = await db()
      .update(schema.publications)
      .set({ status: "error", errorMessage: err instanceof Error ? err.message : String(err) })
      .where(eq(schema.publications.id, id))
      .returning();
    return failed;
  }
}

/** Publica lo programado que ya toca y revisa los vídeos de TikTok en proceso. */
export async function runDuePublications(ownerId?: string, limit = 5) {
  const due = await db()
    .select({ id: schema.publications.id })
    .from(schema.publications)
    .where(
      and(
        eq(schema.publications.status, "scheduled"),
        or(isNull(schema.publications.scheduledAt), lte(schema.publications.scheduledAt, new Date())),
        ownerId ? eq(schema.publications.ownerId, ownerId) : undefined,
      ),
    )
    .limit(limit);
  const results = [];
  for (const { id } of due) results.push(await runPublication(id));

  const processing = await db()
    .select({ publication: schema.publications, account: schema.socialAccounts })
    .from(schema.publications)
    .innerJoin(schema.socialAccounts, accountJoin)
    .where(
      and(
        eq(schema.publications.status, "processing"),
        inArray(schema.publications.platform, ["tiktok"]),
        ownerId ? eq(schema.publications.ownerId, ownerId) : undefined,
      ),
    )
    .limit(10);
  for (const { publication, account } of processing) {
    if (!publication.externalPostId) continue;
    try {
      const s = await fetchStatus(await validAccessToken(account), publication.externalPostId);
      if (s.status === "PUBLISH_COMPLETE" || s.status === "SEND_TO_USER_INBOX") {
        await db().update(schema.publications).set({ status: "published" }).where(eq(schema.publications.id, publication.id));
      } else if (s.status === "FAILED") {
        await db()
          .update(schema.publications)
          .set({ status: "error", errorMessage: `TikTok: ${s.fail_reason ?? "falló"}` })
          .where(eq(schema.publications.id, publication.id));
      }
    } catch {
      /* se reintentará en la próxima pasada */
    }
  }
  return { published: results.length, checked: processing.length };
}
