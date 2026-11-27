import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Devuelve el id del usuario autenticado o lanza 401. */
export async function requireUser(): Promise<string> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const userId = await verifySession(token);
  if (!userId) throw new HttpError(401, "No autenticado");
  return userId;
}

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/** Envuelve un route handler: convierte errores en respuestas JSON coherentes. */
export function route<C = unknown>(handler: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      return await handler(req, ctx);
    } catch (err) {
      if (err instanceof HttpError) {
        return NextResponse.json({ error: err.message }, { status: err.status });
      }
      if (err instanceof ZodError) {
        return NextResponse.json(
          { error: "Datos no válidos", issues: err.issues },
          { status: 422 },
        );
      }
      console.error(err);
      const message = err instanceof Error ? err.message : "Error interno";
      return NextResponse.json({ error: message }, { status: 500 });
    }
  };
}

export function json(data: unknown, init?: ResponseInit) {
  return NextResponse.json(data, init);
}
