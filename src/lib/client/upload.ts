"use client";

import { upload } from "@vercel/blob/client";
import { api } from "@/lib/client/http";

let me: Promise<string> | null = null;
function userId() {
  me ??= api<{ user: { id: string } | null }>("/api/auth/me").then((r) => {
    if (!r.user) throw new Error("Sesión caducada");
    return r.user.id;
  });
  return me;
}

/** Sube un archivo directamente desde el navegador a Vercel Blob. */
export async function uploadToBlob(
  file: Blob,
  filename: string,
  onProgress?: (percentage: number) => void,
): Promise<string> {
  const safe = filename.replace(/[^\w.-]+/g, "_").slice(-80) || "archivo";
  const result = await upload(`clips/${await userId()}/${safe}`, file, {
    access: "public",
    handleUploadUrl: "/api/upload",
    contentType: file.type || undefined,
    multipart: file.size > 50 * 1024 * 1024,
    onUploadProgress: ({ percentage }) => onProgress?.(percentage),
  });
  return result.url;
}
