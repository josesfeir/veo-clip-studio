// Servidor de la app: Next.js + los archivos guardados en disco.
//
// /files/<clave> se sirve aquí y no con un route handler porque Next quita la
// cabecera Content-Length de sus respuestas, y Instagram (que descarga los
// vídeos desde esta URL) y los reproductores la necesitan. Admite Range.
//
//   node server.mjs         producción (tras `next build`)
//   node server.mjs --dev   desarrollo
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import next from "next";

const dev = process.argv.includes("--dev");
const port = Number(process.env.PORT) || 3000;
const hostname = process.env.HOSTNAME_BIND || "0.0.0.0";
const ROOT = resolve(process.env.STORAGE_DIR || "./storage");

const TYPES = {
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
};

async function serveFile(req, res, pathname) {
  let key;
  try {
    key = decodeURIComponent(pathname.slice("/files/".length));
  } catch {
    return notFound(res);
  }
  const path = resolve(ROOT, key);
  if (!path.startsWith(ROOT + sep) || key.split("/").some((p) => p.startsWith(".part-"))) return notFound(res);
  const info = await stat(path).catch(() => null);
  if (!info?.isFile()) return notFound(res);

  const headers = {
    "Content-Type": TYPES[extname(path).toLowerCase()] ?? "application/octet-stream",
    "Accept-Ranges": "bytes",
    // Las claves llevan un sufijo aleatorio y nunca se reescriben.
    "Cache-Control": "public, max-age=31536000, immutable",
    "Last-Modified": info.mtime.toUTCString(),
    "X-Content-Type-Options": "nosniff",
  };

  let start = 0;
  let end = info.size - 1;
  let status = 200;
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
  if (range && info.size > 0 && (range[1] !== "" || range[2] !== "")) {
    if (range[1] === "") {
      start = Math.max(0, info.size - Number(range[2])); // bytes=-N: los últimos N
    } else {
      start = Number(range[1]);
      if (range[2] !== "") end = Math.min(end, Number(range[2]));
    }
    if (start > end || start >= info.size) {
      res.writeHead(416, { "Content-Range": `bytes */${info.size}` });
      return res.end();
    }
    status = 206;
    headers["Content-Range"] = `bytes ${start}-${end}/${info.size}`;
  }
  headers["Content-Length"] = info.size === 0 ? 0 : end - start + 1;
  res.writeHead(status, headers);
  if (req.method === "HEAD" || info.size === 0) return res.end();

  const stream = createReadStream(path, { start, end });
  stream.on("error", () => res.destroy());
  res.on("close", () => stream.destroy());
  stream.pipe(res);
}

function notFound(res) {
  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("No encontrado");
}

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();
await app.prepare();

const server = createServer((req, res) => {
  const pathname = (req.url ?? "/").split("?")[0];
  if (pathname.startsWith("/files/") && (req.method === "GET" || req.method === "HEAD")) {
    serveFile(req, res, pathname).catch((err) => {
      console.error("[files]", err);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
    return;
  }
  handle(req, res);
});
// Node corta por defecto las peticiones de más de 5 min: una subida de 4 GB tarda más.
server.requestTimeout = 0;
server.listen(port, hostname, () => {
  console.log(`> Veo Clip Studio en http://${hostname}:${port}${dev ? " (desarrollo)" : ""}`);
});
