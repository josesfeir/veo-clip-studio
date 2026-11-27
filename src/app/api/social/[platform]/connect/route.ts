import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { HttpError, requireUser, route } from "@/lib/api";
import { providers } from "@/lib/social";
import { isPlatform } from "@/lib/social/common";

type Ctx = { params: Promise<{ platform: string }> };

/** Inicia el OAuth: redirige a la pantalla de permisos de la red social. */
export const GET = route<Ctx>(async (req, { params }) => {
  await requireUser();
  const { platform } = await params;
  if (!isPlatform(platform)) throw new HttpError(404, "Red social no soportada");

  const state = randomBytes(24).toString("base64url");
  (await cookies()).set("oauth_state", `${platform}.${state}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/social",
    maxAge: 600,
  });
  return NextResponse.redirect(providers[platform].authorizeUrl(state, req));
});
