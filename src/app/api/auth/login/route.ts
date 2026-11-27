import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { HttpError, json, route } from "@/lib/api";
import { db, schema } from "@/lib/db";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/session";

const body = z.object({
  email: z.string().transform((e) => e.toLowerCase().trim()),
  password: z.string().min(1),
});

export const POST = route(async (req) => {
  const { email, password } = body.parse(await req.json());
  const [user] = await db().select().from(schema.users).where(eq(schema.users.email, email));
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new HttpError(401, "Email o contraseña incorrectos");
  }
  (await cookies()).set(SESSION_COOKIE, await signSession(user.id), sessionCookieOptions);
  return json({ ok: true });
});
