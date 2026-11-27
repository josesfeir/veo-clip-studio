import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { HttpError, json, requireUser, route } from "@/lib/api";
import { db, schema } from "@/lib/db";
import { createPost, listIntegrations, uploadVideoFromUrl } from "@/lib/postiz";

// Subir el vídeo a Postiz puede tardar: margen amplio en Vercel.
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
  integrationIds: z.array(z.string().min(1)).min(1),
  content: z.string().min(1).max(5000),
  title: z.string().max(100).optional(),
  scheduledAt: z.iso.datetime({ offset: true }).optional(),
  tiktokPrivacy: z
    .enum(["PUBLIC_TO_EVERYONE", "MUTUAL_FOLLOW_FRIENDS", "FOLLOWER_OF_CREATOR", "SELF_ONLY"])
    .optional(),
  tiktokMethod: z.enum(["DIRECT_POST", "UPLOAD"]).optional(),
  youtubeVisibility: z.enum(["public", "unlisted", "private"]).optional(),
  instagramPostType: z.enum(["post", "story"]).optional(),
});

/** Publica (o programa) un clip aprobado en uno o varios canales de Postiz. */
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

  const all = await listIntegrations();
  const targets = all.filter((i) => input.integrationIds.includes(i.id));
  if (targets.length !== input.integrationIds.length) {
    throw new HttpError(400, "Algún canal no existe en Postiz");
  }

  const scheduledAt = input.scheduledAt ? new Date(input.scheduledAt) : undefined;
  const media = await uploadVideoFromUrl(clip.processedUrl, `${clip.id}.mp4`);

  const results = [];
  for (const integration of targets) {
    const [pub] = await db()
      .insert(schema.publications)
      .values({
        ownerId: userId,
        clipId: clip.id,
        integrationId: integration.id,
        integrationName: integration.name,
        platform: integration.identifier,
        content: input.content,
        scheduledAt,
        status: "pending",
      })
      .returning();
    try {
      const postId = await createPost({
        integration,
        content: input.content,
        media,
        scheduledAt,
        options: { ...input, title: input.title ?? clip.title },
      });
      const [done] = await db()
        .update(schema.publications)
        .set({ status: scheduledAt ? "scheduled" : "published", postizPostId: postId })
        .where(eq(schema.publications.id, pub.id))
        .returning();
      results.push(done);
    } catch (err) {
      const [failed] = await db()
        .update(schema.publications)
        .set({ status: "error", errorMessage: err instanceof Error ? err.message : String(err) })
        .where(eq(schema.publications.id, pub.id))
        .returning();
      results.push(failed);
    }
  }

  if (results.some((r) => r.status !== "error")) {
    await db().update(schema.clips).set({ status: "published" }).where(eq(schema.clips.id, clip.id));
  }
  return json({ publications: results }, { status: 201 });
});
