import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { HttpError, json, requireUser, route } from "@/lib/api";
import { suggestCuts, suggestEdit, writeCopy, type ClipContext } from "@/lib/claude";
import { db, schema } from "@/lib/db";

export const maxDuration = 60;

const body = z.object({
  action: z.enum(["cuts", "copy", "edit"]),
  clipId: z.uuid(),
  platform: z.string().max(40).default("tiktok"),
});

/** Asistente de IA (requiere sesión: cada llamada consume créditos de Anthropic). */
export const POST = route(async (req) => {
  const userId = await requireUser();
  const { action, clipId, platform } = body.parse(await req.json());

  const [row] = await db()
    .select({ clip: schema.clips, match: schema.matches })
    .from(schema.clips)
    .leftJoin(schema.matches, eq(schema.matches.id, schema.clips.matchId))
    .where(and(eq(schema.clips.id, clipId), eq(schema.clips.ownerId, userId)));
  if (!row) throw new HttpError(404, "Clip no encontrado");

  const ctx: ClipContext = {
    title: row.clip.title,
    description: row.clip.description,
    durationSeconds: row.clip.durationSeconds ?? 15,
    matchName: row.match?.name,
    competition: row.match?.competition,
  };

  switch (action) {
    case "cuts":
      return json(await suggestCuts(ctx));
    case "copy":
      return json(await writeCopy(ctx, platform));
    case "edit":
      return json(await suggestEdit(ctx));
  }
});
