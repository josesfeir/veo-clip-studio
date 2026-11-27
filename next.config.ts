import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Paquetes con binarios nativos (Chromium para Playwright): no se empaquetan,
  // se cargan desde node_modules en la función serverless de Vercel.
  serverExternalPackages: ["@sparticuz/chromium", "playwright-core"],
  // El binario comprimido de Chromium se lee en tiempo de ejecución: hay que
  // incluirlo explícitamente en las funciones de Veo.
  outputFileTracingIncludes: {
    "/api/veo/**": ["./node_modules/@sparticuz/chromium/bin/**"],
  },
  images: { unoptimized: true },
  experimental: {
    // Las subidas de vídeo van directas del navegador a Vercel Blob; esto solo
    // cubre los formularios pequeños.
    serverActions: { bodySizeLimit: "2mb" },
  },
};

export default nextConfig;
