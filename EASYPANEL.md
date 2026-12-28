# Desplegar Veo Clip Studio en EasyPanel

La app corre en un solo contenedor Docker. Los vídeos se guardan en un volumen del servidor (no hay límite de 1 GB: el límite es tu disco) y la base de datos es un Postgres de EasyPanel.

## 1. Proyecto y base de datos

1. En EasyPanel, **Create project** → por ejemplo `veo-clip-studio`.
2. **+ Service → Postgres**. Nombre: `db`. Al crearlo, copia la **Internal connection URL** (algo como `postgres://postgres:xxxx@veo-clip-studio_db:5432/veo-clip-studio`).

> ¿Prefieres seguir con Neon? Vale igual: usa su URL con `?sslmode=require` y sáltate este servicio. Los datos que ya tienes (cuentas, clips) están en Neon; los vídeos de Vercel Blob no se pueden recuperar mientras el store esté suspendido.

## 2. Servicio de la app

1. **+ Service → App**. Nombre: `app`.
2. **Source → GitHub**: elige el repositorio y la rama `main`. **Build → Dockerfile** (ruta `Dockerfile`).
3. **Mounts → Add volume**: nombre `data`, **Mount path `/data`**. Aquí se guardan los vídeos; sin el volumen se borran en cada despliegue.
4. **Domains**: añade tu dominio (o el `*.easypanel.host` que te da EasyPanel) con **HTTPS** y puerto **3000**.
5. **Environment** (ver `.env.example`):

   ```
   APP_URL=https://TU-DOMINIO            # el de Domains, sin barra final
   DATABASE_URL=postgres://...           # la Internal connection URL del paso 1
   AUTH_SECRET=...                       # openssl rand -base64 48
   ENCRYPTION_KEY=...                    # openssl rand -base64 32
   ANTHROPIC_API_KEY=...
   GOOGLE_CLIENT_ID=...
   GOOGLE_CLIENT_SECRET=...
   TIKTOK_CLIENT_KEY=...
   TIKTOK_CLIENT_SECRET=...
   INSTAGRAM_APP_ID=...
   INSTAGRAM_APP_SECRET=...
   INSTAGRAM_CONFIG_ID=...
   FACEBOOK_CONFIG_ID=...
   ```

   Una variable por línea. Si aún no tienes las claves de una red, no pongas sus líneas. Para Instagram y Facebook, mira sus secciones del README.

   Si quieres conservar la misma sesión y las cuentas conectadas de antes, copia `AUTH_SECRET` y `ENCRYPTION_KEY` de Vercel tal cual (los tokens de las redes están cifrados con `ENCRYPTION_KEY`).

6. **Deploy**. Al arrancar, el contenedor crea o actualiza las tablas (`scripts/migrate.mjs`) y levanta la app.

## 3. Redes sociales: nuevas URL de redirección

El dominio cambia, así que en cada portal de desarrolladores añade las URL nuevas (Ajustes → Redes sociales te las muestra para copiarlas):

- YouTube (Google Cloud → Credenciales): `https://TU-DOMINIO/api/social/youtube/callback`
- TikTok (Login Kit): `https://TU-DOMINIO/api/social/tiktok/callback`
- Instagram (API setup with Unified login → URL de redireccionamiento): `https://TU-DOMINIO/api/social/instagram/callback`
- Facebook (Inicio de sesión con Facebook para empresas → Configuración → URI de redireccionamiento): `https://TU-DOMINIO/api/social/facebook/callback`

Instagram descarga los vídeos desde `https://TU-DOMINIO/files/...`, así que el dominio debe ser público y con HTTPS válido.

## 4. Comprobar

- **Ajustes → Servicios**: todo en verde (Postgres, dominio, almacenamiento, cifrado, Claude, publicaciones programadas).
- **Importar** un vídeo pequeño y abrirlo en el editor.
- Las publicaciones programadas de TikTok, Instagram y Facebook se revisan solas cada 5 minutos (`CRON_INTERVAL_MINUTES` para cambiarlo).

## Notas

- **Recursos**: Chromium (importación desde Veo) necesita memoria; con 2 GB de RAM va holgado.
- **Copias de seguridad**: el volumen `/data` y el Postgres. EasyPanel permite programar backups del Postgres.
- **Logs**: pestaña *Logs* del servicio `app` (ahí salen los avisos del programador `[cron]`).
- **Local con Docker**:

  ```
  docker build -t veo-clip-studio .
  docker run -p 3000:3000 -v veo-data:/data --env-file .env.local veo-clip-studio
  ```
