import bcrypt from "bcryptjs";
import { count } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { HttpError, json, route } from "@/lib/api";
import { db, schema } from "@/lib/db";
import { SESSION_COOKIE, sessionCookieOptions, signSession } from "@/lib/session";

const body = z.object({
  email: z.email().transform((e) => e.toLowerCase().trim()),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres"),
  fullName: z.string().max(120).optional(),
});

/**
 * Registro. El estudio es privado: solo se permite crear la primera cuenta,
 * salvo que ALLOW_SIGNUP=true.
 */
export const POST = route(async (req) => {
  const input = body.parse(await req.json());
  const [{ value: existingUsers }] = await db().select({ value: count() }).from(schema.users);
  if (existingUsers > 0 && process.env.ALLOW_SIGNUP !== "true") {
    throw new HttpError(403, "El registro está cerrado. Pide acceso al administrador.");
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  const inserted = await db()
    .insert(schema.users)
    .values({ email: input.email, passwordHash, fullName: input.fullName })
    .onConflictDoNothing()
    .returning({ id: schema.users.id });
  if (inserted.length === 0) throw new HttpError(409, "Ese email ya está registrado");

  (await cookies()).set(SESSION_COOKIE, await signSession(inserted[0].id), sessionCookieOptions);
  return json({ ok: true }, { status: 201 });
});
