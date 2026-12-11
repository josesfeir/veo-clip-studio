import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { HttpError } from "@/lib/api";
import { CROP_MODES, TEMPLATES } from "@/lib/edit";

/**
 * Asistente de edición con Claude. Usa salidas estructuradas (Zod) para que
 * cada respuesta llegue validada, y el fallback del servidor por si un modelo
 * rechaza la petición.
 */
const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

let client: Anthropic | null = null;
function anthropic() {
  if (!process.env.ANTHROPIC_API_KEY) throw new HttpError(503, "ANTHROPIC_API_KEY no está configurada");
  client ??= new Anthropic();
  return client;
}

const SYSTEM =
  "Eres editor de vídeo deportivo y community manager para redes verticales (TikTok, Reels, Shorts). " +
  "Respondes en español, con propuestas concretas y breves.";

async function ask<T extends z.ZodType>(schema: T, prompt: string): Promise<z.infer<T>> {
  const response = await anthropic().beta.messages.parse({
    model: MODEL,
    max_tokens: 4096,
    system: SYSTEM,
    output_config: { effort: "low", format: betaZodOutputFormat(schema) },
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    messages: [{ role: "user", content: prompt }],
  });
  if (response.stop_reason === "refusal") {
    throw new HttpError(422, "La IA no ha podido atender esta petición");
  }
  if (!response.parsed_output) throw new HttpError(502, "La IA devolvió una respuesta no válida");
  return response.parsed_output as z.infer<T>;
}

export type ClipContext = {
  title: string;
  description?: string | null;
  durationSeconds: number;
  matchName?: string | null;
  competition?: string | null;
};

function describe(clip: ClipContext) {
  return [
    `Título del clip: ${clip.title}`,
    clip.description ? `Descripción: ${clip.description}` : null,
    `Duración: ${clip.durationSeconds.toFixed(1)} s`,
    clip.matchName ? `Partido: ${clip.matchName}` : null,
    clip.competition ? `Competición: ${clip.competition}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

export const cutsSchema = z.object({
  cuts: z
    .array(
      z.object({
        start: z.number().describe("segundo de inicio"),
        end: z.number().describe("segundo final"),
        reason: z.string(),
      }),
    )
    .describe("entre 1 y 3 cortes"),
});

export function suggestCuts(clip: ClipContext) {
  return ask(
    cutsSchema,
    `${describe(clip)}\n\nNo puedes ver el vídeo: deduce del título y la duración dónde suele estar la acción ` +
      "(en clips de Veo la jugada clave suele estar en el tercio central). Propón entre 1 y 3 cortes de 6 a 30 s " +
      `dentro de [0, ${clip.durationSeconds.toFixed(1)}].`,
  ).then(({ cuts }) => ({
    cuts: cuts
      .map((c) => ({
        ...c,
        start: Math.max(0, Math.min(c.start, clip.durationSeconds)),
        end: Math.max(0, Math.min(c.end, clip.durationSeconds)),
      }))
      .filter((c) => c.end - c.start >= 0.5),
  }));
}

export const copySchema = z.object({
  headline: z.string().describe("texto corto para el vídeo, máx. 40 caracteres"),
  title: z.string().describe("título para la publicación, máx. 90 caracteres"),
  description: z.string().describe("descripción con emojis y 3-6 hashtags"),
});

export function writeCopy(clip: ClipContext, platform: string) {
  return ask(copySchema, `${describe(clip)}\nPlataforma: ${platform}\n\nEscribe el texto para publicar este clip.`);
}

export const editSuggestionSchema = z.object({
  // Revive Fútbol pide datos que la IA no conoce (jugador, minuto): se elige a mano.
  template: z.enum(TEMPLATES).exclude(["revive"]),
  cropMode: z.enum(CROP_MODES),
  slowMotion: z.boolean(),
  headline: z.string(),
  subtitle: z.string(),
  reasoning: z.string(),
});

export function suggestEdit(clip: ClipContext) {
  return ask(
    editSuggestionSchema,
    `${describe(clip)}\n\nElige la plantilla (goal = gol, save = parada del portero, highlight = jugada; none = sin plantilla), ` +
      "el encuadre (cover = recorte 9:16, blur = fondo desenfocado, fit = bandas), si conviene cámara lenta, " +
      "y un titular (máx. 40 caracteres) y subtítulo (máx. 60) para la plantilla.",
  );
}
