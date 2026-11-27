import { eq } from "drizzle-orm";
import { json, requireUser, route } from "@/lib/api";
import { db, schema } from "@/lib/db";

export const GET = route(async () => {
  const userId = await requireUser();
  const [user] = await db()
    .select({ id: schema.users.id, email: schema.users.email, fullName: schema.users.fullName })
    .from(schema.users)
    .where(eq(schema.users.id, userId));
  return json({ user: user ?? null });
});
