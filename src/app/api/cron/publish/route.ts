import { NextResponse } from "next/server";
import { runDuePublications } from "@/lib/publisher";

export const maxDuration = 300;

/**
 * Cron de Vercel (vercel.json): publica lo programado en TikTok e Instagram.
 * Vercel envía `Authorization: Bearer <CRON_SECRET>`.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  return NextResponse.json(await runDuePublications(undefined, 10));
}
