// Copia ffmpeg.wasm a public/ffmpeg para servirlo desde el mismo dominio.
// El worker de @ffmpeg/ffmpeg debe ser same-origin y Turbopack no puede
// empaquetarlo, así que se carga en tiempo de ejecución desde /ffmpeg/.
import { cpSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "public", "ffmpeg");

const copies = [
  [join(root, "node_modules", "@ffmpeg", "ffmpeg", "dist", "esm"), join(out, "esm")],
  [join(root, "node_modules", "@ffmpeg", "core", "dist", "esm"), join(out, "core")],
];

for (const [from, to] of copies) {
  if (!existsSync(from)) {
    console.error(`[copy-ffmpeg] Falta ${from}. ¿Has ejecutado npm install?`);
    process.exit(1);
  }
  mkdirSync(to, { recursive: true });
  for (const file of readdirSync(from)) {
    if (file.endsWith(".d.ts") || file.endsWith(".d.mts")) continue;
    cpSync(join(from, file), join(to, file));
  }
}
console.log("[copy-ffmpeg] ffmpeg.wasm copiado a public/ffmpeg");
