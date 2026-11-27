import { del } from "@vercel/blob";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { HttpError, json, requireUser, route } from "@/lib/api";
import { db, schema } from "@/lib/db";
import { editSchema } from "@/lib/edit";
import { isOwnBlobUrl } from "@/lib/blob-url";

type Ctx = { params: Promise<{ id: string }> };

async function getOwnedClip(id: string, userId: string) {
  if (!z.uuid().safeParse(id).success) throw new HttpError(404, "Clip no encontrado");
  const [clip] = await db()
    .select()
    .from(schema.clips)
    .where(and(eq(schema.clips.id, id), eq(schema.clips.ownerId, userId)));
  if (!clip) throw new HttpError(404, "Clip no encontrado");
  return clip;
}

export const GET = route<Ctx>(async (_req, { params }) => {
  const userId = await requireUser();
  const clip = await getOwnedClip((await params).id, userId);
  return json({ clip });
});

/** El estado no se puede cambiar aquí (la aprobación va por /review). */
const patchBody = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(5000).nullable().optional(),
  edit: editSchema.optional(),
  processedUrl: z.url().optional(),
  thumbnailUrl: z.url().optional(),
});

export const PATCH = route<Ctx>(async (req, { params }) => {
  const userId = await requireUser();
  const clip = await getOwnedClip((await params).id, userId);
  const input = patchBody.parse(await req.json());

  for (const url of [input.processedUrl, input.thumbnailUrl]) {
    if (url && !isOwnBlobUrl(url)) throw new HttpError(400, "URL de archivo no válida");
  }

  const update: Partial<typeof schema.clips.$inferInsert> = { ...input };
  // Exportar de nuevo invalida la revisión anterior.
  if (input.processedUrl) {
    update.status = "processed";
    update.approvedAt = null;
  }
  const [updated] = await db()
    .update(schema.clips)
    .set(update)
    .where(eq(schema.clips.id, clip.id))
    .returning();
  return json({ clip: updated });
});

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const userId = await requireUser();
  const clip = await getOwnedClip((await params).id, userId);
  const files = [clip.sourceUrl, clip.processedUrl, clip.thumbnailUrl].filter(
    (u): u is string => !!u && isOwnBlobUrl(u),
  );
  if (files.length) await del(files).catch((e) => console.warn("No se pudo borrar del Blob", e));
  await db().delete(schema.clips).where(eq(schema.clips.id, clip.id));
  return json({ ok: true });
});
