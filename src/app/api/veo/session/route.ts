import { eq } from "drizzle-orm";
import { z } from "zod";
import { json, requireUser, route } from "@/lib/api";
import { db, schema } from "@/lib/db";
import { loginVeo } from "@/lib/veo";
import { saveVeoState } from "@/lib/veo-session";

export const runtime = "nodejs";
export const maxDuration = 120;

export const GET = route(async () => {
  const userId = await requireUser();
  const [row] = await db()
    .select({ email: schema.veoSessions.email, valid: schema.veoSessions.valid, updatedAt: schema.veoSessions.updatedAt })
    .from(schema.veoSessions)
    .where(eq(schema.veoSessions.ownerId, userId));
  return json({ session: row ?? null });
});

const body = z.object({ email: z.email(), password: z.string().min(1) });

/** Conecta la cuenta de Veo: guarda solo las cookies (cifradas), nunca la contraseña. */
export const POST = route(async (req) => {
  const userId = await requireUser();
  const { email, password } = body.parse(await req.json());
  const state = await loginVeo(email, password);
  await saveVeoState(userId, email, state);
  return json({ ok: true });
});

export const DELETE = route(async () => {
  const userId = await requireUser();
  await db().delete(schema.veoSessions).where(eq(schema.veoSessions.ownerId, userId));
  return json({ ok: true });
});
