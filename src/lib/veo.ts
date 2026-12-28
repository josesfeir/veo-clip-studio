import "server-only";
import { chromium as playwright, type Browser, type BrowserContext } from "playwright-core";
import { HttpError } from "@/lib/api";

/**
 * Importación desde Veo con Playwright.
 *
 * Veo no tiene API pública de descarga, así que se abre la página del partido o
 * del clip en un Chromium sin interfaz y se recogen los MP4 que la propia web
 * carga (tráfico de red, respuestas JSON y etiquetas <video>/<a>).
 *
 * - En el servidor (Docker/Linux) se usa el Chromium de Playwright, instalado
 *   en la imagen con `playwright-core install chromium`.
 * - En local (Windows/macOS) se usa el Chrome instalado.
 * - CHROME_EXECUTABLE_PATH fuerza un navegador concreto en cualquier caso.
 *
 * Los selectores de login son genéricos (input email/password): si Veo cambia
 * su formulario habrá que ajustarlos aquí.
 */
const VEO_BASE_URL = process.env.VEO_BASE_URL || "https://app.veo.co";

export type StorageState = Awaited<ReturnType<BrowserContext["storageState"]>>;

async function launch(): Promise<Browser> {
  const executablePath = process.env.CHROME_EXECUTABLE_PATH;
  if (executablePath) return playwright.launch({ executablePath });
  if (process.platform === "linux") {
    // En el contenedor se ejecuta como root sin sandbox de usuario; /dev/shm es pequeño.
    return playwright.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  }
  return playwright.launch({ channel: "chrome" });
}

async function withContext<T>(
  state: StorageState | undefined,
  fn: (ctx: BrowserContext) => Promise<T>,
): Promise<T> {
  const browser = await launch();
  try {
    const context = await browser.newContext({
      storageState: state,
      locale: "es-ES", // Veo traduce los nombres de los clips ("Gol", "Tiro a puerta")
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36",
      viewport: { width: 1366, height: 900 },
    });
    return await fn(context);
  } finally {
    await browser.close();
  }
}

export function assertVeoUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new HttpError(400, "URL no válida");
  }
  const host = url.hostname;
  if (url.protocol !== "https:" || !(host === "veo.co" || host.endsWith(".veo.co"))) {
    throw new HttpError(400, "Solo se admiten enlaces de veo.co");
  }
  return url;
}

/** Inicia sesión en Veo y devuelve las cookies. La contraseña no se guarda. */
export async function loginVeo(email: string, password: string): Promise<StorageState> {
  return withContext(undefined, async (context) => {
    const page = await context.newPage();
    await page.goto(VEO_BASE_URL, { waitUntil: "domcontentloaded", timeout: 45_000 });

    const emailInput = page.locator('input[type="email"], input[name="email"], input[name="username"]').first();
    await emailInput.waitFor({ timeout: 30_000 });
    await emailInput.fill(email);

    const passwordInput = page.locator('input[type="password"]').first();
    if (!(await passwordInput.isVisible().catch(() => false))) {
      // Formularios en dos pasos: email -> continuar -> contraseña
      await emailInput.press("Enter");
      await passwordInput.waitFor({ timeout: 20_000 });
    }
    await passwordInput.fill(password);
    await passwordInput.press("Enter");

    await page
      .waitForURL((u) => !/login|signin|sign-in|auth/i.test(u.pathname), { timeout: 45_000 })
      .catch(() => {
        throw new HttpError(401, "No se pudo iniciar sesión en Veo (revisa credenciales o 2FA)");
      });
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
    return context.storageState();
  });
}

export type VeoVideo = { url: string; title: string | null; size?: number | null };

/**
 * Peso de un vídeo sin descargarlo: HEAD, y si el servidor no da la longitud,
 * un GET de un solo byte (Content-Range: bytes 0-0/TOTAL). null si no se sabe.
 */
export async function probeSize(url: string): Promise<number | null> {
  const signal = AbortSignal.timeout(8000);
  try {
    const head = await fetch(url, { method: "HEAD", redirect: "follow", signal });
    const length = Number(head.headers.get("content-length"));
    if (head.ok && length > 0) return length;
  } catch {
    /* algunos CDN no aceptan HEAD */
  }
  try {
    const res = await fetch(url, { headers: { Range: "bytes=0-0" }, redirect: "follow", signal });
    await res.body?.cancel();
    const total = Number(res.headers.get("content-range")?.split("/")[1]);
    return total > 0 ? total : null;
  } catch {
    return null;
  }
}

const MP4_RE = /https:\/\/[^\s"'<>\\]+?\.mp4(\?[^\s"'<>\\]*)?/gi;

/** Título de un highlight de Veo: su comentario o, si no tiene, sus etiquetas ("Gol"). */
function highlightTitle(obj: Record<string, unknown>): string | null {
  if (!Array.isArray(obj.tags) || !Array.isArray(obj.videos)) return null;
  if (typeof obj.comment === "string" && obj.comment.trim()) return obj.comment.trim().slice(0, 100);
  const names = obj.tags.map((t) => (t as { name?: unknown } | null)?.name).filter((n) => typeof n === "string" && n);
  return names.join(" · ") || null;
}

/** Busca enlaces MP4 (y un título cercano) dentro de cualquier JSON. */
export function collectFromJson(value: unknown, out: Map<string, VeoVideo>, title: string | null = null) {
  if (typeof value === "string") {
    for (const [url] of value.matchAll(MP4_RE)) {
      // El MP4 puede haberse visto antes en la red, todavía sin título.
      if (!out.get(url)?.title) out.set(url, { url, title });
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((v) => collectFromJson(v, out, title));
    return;
  }
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const localTitle =
      highlightTitle(obj) ||
      (typeof obj.title === "string" && obj.title) ||
      (typeof obj.name === "string" && obj.name) ||
      (typeof obj.tag === "string" && obj.tag) ||
      title;
    Object.values(obj).forEach((v) => collectFromJson(v, out, localTitle || null));
  }
}

/** Abre una página de Veo (partido o clip) y lista los MP4 que carga. */
export async function scanVeoPage(rawUrl: string, state?: StorageState) {
  const url = assertVeoUrl(rawUrl);
  return withContext(state, async (context) => {
    const found = new Map<string, VeoVideo>();
    const page = await context.newPage();

    page.on("response", async (res) => {
      try {
        const type = res.headers()["content-type"] ?? "";
        const resUrl = res.url();
        if (type.startsWith("video/mp4") || /\.mp4(\?|$)/i.test(resUrl)) {
          if (!found.has(resUrl)) found.set(resUrl, { url: resUrl, title: null });
        } else if (type.includes("application/json")) {
          collectFromJson(await res.json(), found);
        }
      } catch {
        /* respuestas sin cuerpo o ya liberadas */
      }
    });

    await page.goto(url.toString(), { waitUntil: "domcontentloaded", timeout: 45_000 });
    await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => {});
    // Desplazar para cargar listas perezosas de highlights.
    for (let i = 0; i < 4; i++) {
      await page.mouse.wheel(0, 2000);
      await page.waitForTimeout(800);
    }

    const domLinks = await page.evaluate(() => {
      const urls = new Set<string>();
      document.querySelectorAll("video, video source").forEach((el) => {
        const src = (el as HTMLVideoElement).currentSrc || el.getAttribute("src");
        if (src) urls.add(src);
      });
      document.querySelectorAll("a[href]").forEach((a) => {
        const href = (a as HTMLAnchorElement).href;
        if (/\.mp4(\?|$)/i.test(href) || a.hasAttribute("download")) urls.add(href);
      });
      return [...urls];
    });
    for (const link of domLinks) {
      if (link.startsWith("https://") && /\.mp4(\?|$)/i.test(link) && !found.has(link)) {
        found.set(link, { url: link, title: null });
      }
    }

    const pageTitle = (await page.title()).replace(/^Veo \| /, "") || null;
    const loggedOut = /login|signin|auth/i.test(new URL(page.url()).pathname);
    return {
      pageTitle,
      loggedOut,
      videos: [...found.values()].map((v) => ({ ...v, title: v.title ?? pageTitle })).slice(0, 100),
    };
  });
}
