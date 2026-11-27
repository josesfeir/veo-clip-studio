import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { HttpError, json, requireUser, route } from "@/lib/api";
import { db, schema } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

const body = z.object({
  action: z.enum(["approve", "reject"]),
  notes: z.string().max(2000).optional(),
});

/** Revisión manual: solo se aprueban clips ya exportados en 9:16. */
export const POST = route<Ctx>(async (req, { params }) => {
  const userId = await requireUser();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) throw new HttpError(404, "Clip no encontrado");
  const { action, notes } = body.parse(await req.json());

  const [clip] = await db()
    .select()
    .from(schema.clips)
    .where(and(eq(schema.clips.id, id), eq(schema.clips.ownerId, userId)));
  if (!clip) throw new HttpError(404, "Clip no encontrado");
  if (action === "approve" && !clip.processedUrl) {
    throw new HttpError(400, "Exporta el clip en 9:16 antes de aprobarlo");
  }

  const [updated] = await db()
    .update(schema.clips)
    .set({
      status: action === "approve" ? "approved" : "rejected",
      approvedAt: action === "approve" ? new Date() : null,
      reviewNotes: notes ?? clip.reviewNotes,
    })
    .where(eq(schema.clips.id, clip.id))
    .returning();
  return json({ clip: updated });
});
