import { json, requireUser, route } from "@/lib/api";
import { storageWritable } from "@/lib/storage";

/** Qué servicios están configurados (solo booleanos, nunca los valores). */
export const GET = route(async () => {
  await requireUser();
  return json({
    database: !!process.env.DATABASE_URL,
    storage: await storageWritable(),
    appUrl: !!process.env.APP_URL,
    anthropic: !!process.env.ANTHROPIC_API_KEY,
    encryption: !!process.env.ENCRYPTION_KEY,
    // El programador interno genera su propio secreto si no hay uno.
    cron: process.env.NODE_ENV === "production" && process.env.DISABLE_INTERNAL_CRON !== "1",
  });
});
