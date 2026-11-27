/** Comprueba que una URL apunta a Vercel Blob (evita guardar URLs arbitrarias). */
export function isOwnBlobUrl(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" && hostname.endsWith(".blob.vercel-storage.com");
  } catch {
    return false;
  }
}
