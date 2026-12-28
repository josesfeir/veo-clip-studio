import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { HttpError, json, requireUser, route } from "@/lib/api";
import { db, schema } from "@/lib/db";
import { outputSeconds } from "@/lib/edit";
import { FACEBOOK_REEL_MAX_SECONDS, FACEBOOK_REEL_MIN_SECONDS } from "@/lib/limits";
import { runPublication } from "@/lib/publisher";
import { STORY_MAX_SECONDS } from "@/lib/social/instagram";

// Subir el vídeo a las redes puede tardar.
export const maxDuration = 300;

export const GET = route(async () => {
  const userId = await requireUser();
  const rows = await db()
    .select({
      publication: schema.publications,
      clipTitle: schema.clips.title,
      thumbnailUrl: schema.clips.thumbnailUrl,
    })
    .from(schema.publications)
    .innerJoin(schema.clips, eq(schema.clips.id, schema.publications.clipId))
    .where(eq(schema.publications.ownerId, userId))
    .orderBy(desc(schema.publications.createdAt))
    .limit(200);
  return json({ publications: rows });
});

const body = z.object({
  clipId: z.uuid(),
  accountIds: z.array(z.uuid()).min(1),
  content: z.string().min(1).max(2200),
  title: z.string().max(100).optional(),
  scheduledAt: z.iso.datetime({ offset: true }).optional(),
  tiktokPrivacy: z.string().max(40).optional(),
  tiktokMode: z.enum(["direct", "draft"]).optional(),
  tiktokAllowComments: z.boolean().optional(),
  youtubeVisibility: z.enum(["public", "unlisted", "private"]).optional(),
  instagramFormat: z.enum(["reel", "story", "both"]).default("reel"),
  facebookFormat: z.enum(["reel", "story", "both"]).default("reel"),
});

/**
 * Publica (o programa) un clip aprobado en las cuentas elegidas.
 * - Sin fecha: se publica ahora.
 * - YouTube con fecha: se sube ya y YouTube lo publica a esa hora (publishAt).
 * - TikTok/Instagram/Facebook con fecha: se guarda y lo publica el cron (/api/cron/publish).
 */
export const POST = route(async (req) => {
  const userId = await requireUser();
  const input = body.parse(await req.json());

  const [clip] = await db()
    .select()
    .from(schema.clips)
    .where(and(eq(schema.clips.id, input.clipId), eq(schema.clips.ownerId, userId)));
  if (!clip) throw new HttpError(404, "Clip no encontrado");
  if (!["approved", "published"].includes(clip.status) || !clip.processedUrl) {
    throw new HttpError(400, "El clip debe estar exportado y aprobado antes de publicarse");
  }

  const accounts = await db()
    .select()
    .from(schema.socialAccounts)
    .where(and(eq(schema.socialAccounts.ownerId, userId), inArray(schema.socialAccounts.id, input.accountIds)));
  if (accounts.length !== input.accountIds.length) throw new HttpError(400, "Alguna cuenta ya no está conectada");

  const scheduledAt = input.scheduledAt ? new Date(input.scheduledAt) : null;
  if (scheduledAt && scheduledAt.getTime() < Date.now() - 60_000) throw new HttpError(400, "La fecha programada ya pasó");

  // Cada cuenta de Instagram o Facebook puede llevar un Reel, una historia o ambos.
  type Job = { account: (typeof accounts)[number]; format?: "reel" | "story" };
  const jobs = accounts.flatMap((account): Job[] => {
    if (account.platform !== "instagram" && account.platform !== "facebook") return [{ account }];
    const chosen = account.platform === "instagram" ? input.instagramFormat : input.facebookFormat;
    return chosen === "both" ? [{ account, format: "reel" }, { account, format: "story" }] : [{ account, format: chosen }];
  });

  if (clip.edit) {
    const seconds = outputSeconds(clip.edit);
    if (jobs.some((j) => j.format === "story") && seconds > STORY_MAX_SECONDS + 0.5) {
      throw new HttpError(400, `Las historias admiten hasta ${STORY_MAX_SECONDS} s y este clip dura ${Math.round(seconds)} s`);
    }
    if (
      jobs.some((j) => j.account.platform === "facebook" && j.format === "reel") &&
      (seconds < FACEBOOK_REEL_MIN_SECONDS || seconds > FACEBOOK_REEL_MAX_SECONDS + 0.5)
    ) {
      throw new HttpError(
        400,
        `Los Reels de Facebook duran entre ${FACEBOOK_REEL_MIN_SECONDS} y ${FACEBOOK_REEL_MAX_SECONDS} s y este clip dura ${Math.round(seconds)} s`,
      );
    }
  }

  const results = [];
  for (const { account, format } of jobs) {
    const [pub] = await db()
      .insert(schema.publications)
      .values({
        ownerId: userId,
        clipId: clip.id,
        accountId: account.id,
        accountName: account.name,
        platform: account.platform,
        title: input.title ?? clip.title,
        content: input.content,
        options: {
          tiktokPrivacy: input.tiktokPrivacy,
          tiktokMode: input.tiktokMode,
          tiktokAllowComments: input.tiktokAllowComments,
          youtubeVisibility: input.youtubeVisibility,
          instagramFormat: account.platform === "instagram" ? format : undefined,
          facebookFormat: account.platform === "facebook" ? format : undefined,
        },
        scheduledAt,
        status: "scheduled",
      })
      .returning();
    const publishNow = !scheduledAt || account.platform === "youtube";
    results.push(publishNow ? await runPublication(pub.id) : pub);
  }
  return json({ publications: results }, { status: 201 });
});
