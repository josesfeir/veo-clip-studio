"use client";

/**
 * Sube un archivo al servidor de la app (se guarda en su disco). Se usa
 * XMLHttpRequest en lugar de fetch porque es lo único que da progreso de subida.
 */
export function uploadToBlob(file: Blob, filename: string, onProgress?: (percentage: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/upload?filename=${encodeURIComponent(filename)}`);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.((e.loaded / e.total) * 100);
    };
    xhr.onload = () => {
      let data: { url?: string; error?: string } = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* respuesta no JSON (p. ej. un proxy) */
      }
      if (xhr.status === 401) {
        window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
        return reject(new Error("Sesión caducada"));
      }
      if (xhr.status >= 200 && xhr.status < 300 && data.url) resolve(data.url);
      else reject(new Error(data.error ?? `Error ${xhr.status} al subir el archivo`));
    };
    xhr.onerror = () => reject(new Error("No se pudo conectar con el servidor para subir el archivo"));
    xhr.send(file);
  });
}
