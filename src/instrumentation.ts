/**
 * Programador interno: cada pocos minutos llama a /api/cron/publish para
 * publicar lo programado y terminar los vídeos de TikTok e Instagram que
 * siguen en proceso. Sustituye al cron de Vercel; el servidor está siempre
 * encendido, así que no hace falta un servicio externo.
 *
 * Si no hay CRON_SECRET se genera uno al arrancar (solo lo usa este proceso).
 * Se desactiva con DISABLE_INTERNAL_CRON=1 (por ejemplo, si se usa un cron externo).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NODE_ENV !== "production" || process.env.DISABLE_INTERNAL_CRON === "1") return;

  if (!process.env.CRON_SECRET) process.env.CRON_SECRET = `${crypto.randomUUID()}${crypto.randomUUID()}`;

  const minutes = Math.max(1, Number(process.env.CRON_INTERVAL_MINUTES) || 5);
  const url = `http://127.0.0.1:${process.env.PORT || 3000}/api/cron/publish`;
  let running = false;
  let firstRun = true;

  const tick = async () => {
    if (running) return; // una pasada larga no se solapa con la siguiente
    running = true;
    try {
      const res = await fetch(url, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
      if (!res.ok) console.warn(`[cron] /api/cron/publish respondió ${res.status}`);
      else if (firstRun) console.log(`[cron] Publicaciones programadas: se revisan cada ${minutes} min`);
      firstRun = false;
    } catch (err) {
      console.warn("[cron] No se pudo ejecutar la pasada de publicaciones", err);
    } finally {
      running = false;
    }
  };

  setTimeout(tick, 60_000).unref();
  setInterval(tick, minutes * 60_000).unref();
}
