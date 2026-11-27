import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { HttpError, json, requireUser, route } from "@/lib/api";
import { db, schema } from "@/lib/db";
import { defaultEdit } from "@/lib/edit";
import { isOwnBlobUrl } from "@/lib/blob-url";

export const GET = route(async (req) => {
  const userId = await requireUser();
  const status = new URL(req.url).searchParams.get("status");
  const where = status
    ? and(eq(schema.clips.ownerId, userId), eq(schema.clips.status, status))
    : eq(schema.clips.ownerId, userId);
  const rows = await db()
    .select()
    .from(schema.clips)
    .where(where)
    .orderBy(desc(schema.clips.createdAt))
    .limit(200);
  return json({ clips: rows });
});

const createBody = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(5000).optional(),
  sourceUrl: z.url(),
  thumbnailUrl: z.url().optional(),
  durationSeconds: z.number().positive().optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  matchId: z.uuid().optional(),
  source: z.enum(["upload", "veo"]).default("upload"),
});

export const POST = route(async (req) => {
  const userId = await requireUser();
  const input = createBody.parse(await req.json());
  if (!isOwnBlobUrl(input.sourceUrl)) {
    throw new HttpError(400, "El vídeo debe estar alojado en el Blob de la app");
  }
  if (input.matchId) {
    const [match] = await db()
      .select({ id: schema.matches.id })
      .from(schema.matches)
      .where(and(eq(schema.matches.id, input.matchId), eq(schema.matches.ownerId, userId)));
    if (!match) throw new HttpError(404, "Partido no encontrado");
  }
  const [clip] = await db()
    .insert(schema.clips)
    .values({
      ...input,
      ownerId: userId,
      status: "imported",
      edit: defaultEdit(input.durationSeconds ?? 10, input.title),
    })
    .returning();
  return json({ clip }, { status: 201 });
});
