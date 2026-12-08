import { NextResponse } from "next/server";
import { runDuePublications } from "@/lib/publisher";

export const runtime = "nodejs";

/**
 * Publica lo programado en TikTok e Instagram. Lo llama cada pocos minutos el
 * programador interno (src/instrumentation.ts) con `Authorization: Bearer <CRON_SECRET>`.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  return NextResponse.json(await runDuePublications(undefined, 10));
}
