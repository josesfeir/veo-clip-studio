import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Paquetes con binarios nativos (Chromium para Playwright): no se empaquetan,
  // se cargan desde node_modules en la función serverless de Vercel.
  serverExternalPackages: ["@sparticuz/chromium", "playwright-core"],
  // Archivos que se leen en tiempo de ejecución con rutas dinámicas y que el
  // trazado de Vercel no detecta: el binario comprimido de Chromium y los
  // recursos de playwright-core (browsers.json, package.json, webp_codec.wasm…).
  outputFileTracingIncludes: {
    "/api/veo/**": [
      "./node_modules/@sparticuz/chromium/bin/**",
      "./node_modules/playwright-core/**",
    ],
  },
  images: { unoptimized: true },
  experimental: {
    // Las subidas de vídeo van directas del navegador a Vercel Blob; esto solo
    // cubre los formularios pequeños.
    serverActions: { bodySizeLimit: "2mb" },
  },
};

export default nextConfig;
