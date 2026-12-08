import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Paquetes de Node que no se empaquetan: se cargan desde node_modules
  // (Playwright lee sus recursos con rutas dinámicas; pg tiene partes nativas opcionales).
  serverExternalPackages: ["playwright-core", "pg"],
  images: { unoptimized: true },
  experimental: {
    // Las subidas de vídeo van por /api/upload en streaming; esto solo cubre
    // los formularios pequeños.
    serverActions: { bodySizeLimit: "2mb" },
  },
};

export default nextConfig;
