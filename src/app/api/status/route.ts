import { json, requireUser, route } from "@/lib/api";

/** Qué servicios están configurados (solo booleanos, nunca los valores). */
export const GET = route(async () => {
  await requireUser();
  return json({
    database: !!process.env.DATABASE_URL,
    blob: !!process.env.BLOB_READ_WRITE_TOKEN,
    anthropic: !!process.env.ANTHROPIC_API_KEY,
    encryption: !!process.env.ENCRYPTION_KEY,
    cron: !!process.env.CRON_SECRET,
  });
});
