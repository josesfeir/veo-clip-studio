import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/api";
import { providers, saveAccount } from "@/lib/social";
import { appUrl, isPlatform } from "@/lib/social/common";

export const maxDuration = 60;

type Ctx = { params: Promise<{ platform: string }> };

/** Vuelta del OAuth: valida el state, cambia el código por tokens y guarda la cuenta. */
export async function GET(req: Request, { params }: Ctx) {
  const { platform } = await params;
  const back = (query: Record<string, string>) =>
    NextResponse.redirect(`${appUrl(req)}/settings?${new URLSearchParams(query)}#redes`);

  const jar = await cookies();
  const expected = jar.get("oauth_state")?.value;
  jar.delete({ name: "oauth_state", path: "/api/social" });

  try {
    const userId = await requireUser();
    if (!isPlatform(platform)) return back({ error: "Red social no soportada" });

    const url = new URL(req.url);
    const error = url.searchParams.get("error_description") ?? url.searchParams.get("error");
    if (error) return back({ error: `${providers[platform].label}: ${error}` });

    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    if (!code || !state || expected !== `${platform}.${state}`) {
      return back({ error: "La conexión caducó o no es válida. Vuelve a intentarlo." });
    }

    const accounts = [await providers[platform].exchangeCode(code, req)].flat();
    for (const account of accounts) await saveAccount(userId, platform, account);
    return back({ connected: `${providers[platform].label}: ${accounts.map((a) => a.name).join(", ")}` });
  } catch (err) {
    return back({ error: err instanceof Error ? err.message : "No se pudo conectar la cuenta" });
  }
}
