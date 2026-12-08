import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/session";

/** Protege las páginas del estudio: sin sesión, redirige a /login. */
export async function proxy(req: NextRequest) {
  const userId = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!userId) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // Todo salvo /login, las API (que validan la sesión por su cuenta), los
  // vídeos de /files (públicos: Instagram los descarga) y los estáticos.
  matcher: ["/((?!login|api|files/|ffmpeg/|_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
