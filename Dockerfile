# Veo Clip Studio: imagen para EasyPanel (o cualquier servidor con Docker).
# Persistencia: monta un volumen en /data (ahí se guardan los vídeos).

FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    STORAGE_DIR=/data/storage \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
# Chromium sin interfaz para importar desde Veo (con sus librerías del sistema).
RUN npx playwright-core install --with-deps chromium \
    && rm -rf /var/lib/apt/lists/*

COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/next.config.ts /app/server.mjs ./

RUN mkdir -p /data/storage
VOLUME ["/data"]
EXPOSE 3000

# Aplica las migraciones y arranca (exec: node recibe las señales de parada).
CMD ["sh", "-c", "node scripts/migrate.mjs && exec node server.mjs"]
