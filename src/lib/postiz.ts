import "server-only";
import { HttpError } from "@/lib/api";

/**
 * Cliente de la API pública de Postiz (https://docs.postiz.com/public-api).
 * - Cloud:       https://api.postiz.com/public/v1
 * - Self-hosted: https://<tu-dominio>/api/public/v1
 * Autenticación: cabecera `Authorization: <API_KEY>` (sin "Bearer").
 */
function config() {
  const apiKey = process.env.POSTIZ_API_KEY;
  if (!apiKey) throw new HttpError(503, "POSTIZ_API_KEY no está configurada");
  const baseUrl = (process.env.POSTIZ_API_URL || "https://api.postiz.com/public/v1").replace(/\/$/, "");
  return { apiKey, baseUrl };
}

async function postiz<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { apiKey, baseUrl } = config();
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: { Authorization: apiKey, ...(init.headers ?? {}) },
    cache: "no-store",
  });
  const text = await res.text();
  if (!res.ok) {
    throw new HttpError(502, `Postiz respondió ${res.status}: ${text.slice(0, 300)}`);
  }
  return (text ? JSON.parse(text) : null) as T;
}

export type PostizIntegration = {
  id: string;
  name: string;
  identifier: string; // tiktok | youtube | instagram | instagram-standalone | x | ...
  picture?: string;
  disabled: boolean;
};

type RawIntegration = {
  id: string;
  name?: string;
  identifier?: string;
  providerIdentifier?: string;
  picture?: string;
  disabled?: boolean;
};

export async function listIntegrations(): Promise<PostizIntegration[]> {
  const data = await postiz<RawIntegration[] | { integrations?: RawIntegration[] }>("/integrations");
  const list = Array.isArray(data) ? data : (data?.integrations ?? []);
  return list.map((i) => ({
    id: i.id,
    name: i.name ?? i.id,
    identifier: i.providerIdentifier ?? i.identifier ?? "unknown",
    picture: i.picture,
    disabled: !!i.disabled,
  }));
}

export type PostizMedia = { id: string; path: string };

/** Descarga el vídeo exportado (Vercel Blob) y lo sube a Postiz. */
export async function uploadVideoFromUrl(url: string, filename = "clip.mp4"): Promise<PostizMedia> {
  const video = await fetch(url);
  if (!video.ok) throw new HttpError(502, `No se pudo leer el vídeo (${video.status})`);
  const form = new FormData();
  form.append("file", new Blob([await video.arrayBuffer()], { type: "video/mp4" }), filename);
  const media = await postiz<PostizMedia>("/upload", { method: "POST", body: form });
  if (!media?.id || !media?.path) throw new HttpError(502, "Postiz no devolvió el archivo subido");
  return { id: media.id, path: media.path };
}

export type PlatformOptions = {
  /** Título (YouTube obligatorio 2-100 caracteres; TikTok opcional, máx. 90). */
  title?: string;
  tiktokPrivacy?: "PUBLIC_TO_EVERYONE" | "MUTUAL_FOLLOW_FRIENDS" | "FOLLOWER_OF_CREATOR" | "SELF_ONLY";
  tiktokMethod?: "DIRECT_POST" | "UPLOAD";
  youtubeVisibility?: "public" | "unlisted" | "private";
  instagramPostType?: "post" | "story";
};

/** Ajustes específicos de cada proveedor (`settings.__type`). */
export function providerSettings(identifier: string, opts: PlatformOptions): Record<string, unknown> {
  switch (identifier) {
    case "tiktok":
      return {
        __type: "tiktok",
        title: (opts.title ?? "").slice(0, 90),
        privacy_level: opts.tiktokPrivacy ?? "PUBLIC_TO_EVERYONE",
        duet: false,
        stitch: false,
        comment: true,
        autoAddMusic: "no",
        brand_content_toggle: false,
        brand_organic_toggle: false,
        video_made_with_ai: false,
        content_posting_method: opts.tiktokMethod ?? "DIRECT_POST",
      };
    case "youtube": {
      const title = (opts.title ?? "Clip").padEnd(2, " ").slice(0, 100);
      return {
        __type: "youtube",
        title,
        type: opts.youtubeVisibility ?? "public",
        selfDeclaredMadeForKids: "no",
        made_with_ai: false,
      };
    }
    case "instagram":
    case "instagram-standalone":
      // Un único vídeo con post_type "post" se publica como Reel.
      return {
        __type: identifier,
        post_type: opts.instagramPostType ?? "post",
        is_trial_reel: false,
        collaborators: [],
        made_with_ai: false,
      };
    default:
      return { __type: identifier };
  }
}

export type CreatePostInput = {
  integration: PostizIntegration;
  content: string;
  media: PostizMedia;
  scheduledAt?: Date;
  options: PlatformOptions;
};

type CreatePostResponse = Array<{ postId?: string; id?: string; integration?: string }> | { id?: string };

export async function createPost(input: CreatePostInput): Promise<string | null> {
  const body = {
    type: input.scheduledAt ? "schedule" : "now",
    date: (input.scheduledAt ?? new Date()).toISOString(),
    shortLink: false,
    tags: [],
    posts: [
      {
        integration: { id: input.integration.id },
        value: [{ content: input.content, image: [input.media] }],
        settings: providerSettings(input.integration.identifier, input.options),
      },
    ],
  };
  const res = await postiz<CreatePostResponse>("/posts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (Array.isArray(res)) return res[0]?.postId ?? res[0]?.id ?? null;
  return res?.id ?? null;
}
