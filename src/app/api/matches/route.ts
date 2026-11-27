import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { json, requireUser, route } from "@/lib/api";
import { db, schema } from "@/lib/db";

export const GET = route(async () => {
  const userId = await requireUser();
  const rows = await db()
    .select()
    .from(schema.matches)
    .where(eq(schema.matches.ownerId, userId))
    .orderBy(desc(schema.matches.createdAt))
    .limit(100);
  return json({ matches: rows });
});

const body = z.object({
  name: z.string().min(1).max(200),
  competition: z.string().max(120).optional(),
  matchDate: z.iso.datetime({ offset: true }).optional(),
  veoUrl: z.url().optional(),
});

export const POST = route(async (req) => {
  const userId = await requireUser();
  const input = body.parse(await req.json());
  const [match] = await db()
    .insert(schema.matches)
    .values({
      ...input,
      matchDate: input.matchDate ? new Date(input.matchDate) : undefined,
      ownerId: userId,
    })
    .returning();
  return json({ match }, { status: 201 });
});
