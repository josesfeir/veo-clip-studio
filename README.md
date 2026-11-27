# Veo Clip Studio

Aplicación privada para **importar clips de partidos de Veo, editarlos en vertical 9:16, revisarlos y publicarlos** en TikTok, Instagram y YouTube. Es una sola app Next.js que se despliega en **Vercel**, responsive (móvil, tablet y escritorio).

## En qué se basa

| Proyecto | Cómo se usa aquí |
| --- | --- |
| [Remotion](https://github.com/remotion-dev/remotion) | Composición 9:16 con plantillas (Gol, Jugada, Parada). El editor la previsualiza con `@remotion/player` y la exporta **en el navegador** con `@remotion/web-renderer` (WebCodecs): lo que ves es lo que se exporta. |
| [FFmpeg](https://github.com/FFmpeg/FFmpeg) | `ffmpeg.wasm` en el navegador para la *exportación rápida*: recorte temporal, encuadre (recorte / fondo desenfocado / bandas), cámara lenta y H.264. |
| [react-video-editor](https://github.com/openvideodev/react-video-editor) | Inspiración del editor: línea de tiempo con tira de fotogramas, asas de recorte, panel de propiedades por pestañas y exportación en cliente. (No se copia su código: el editor está hecho sobre Remotion.) |
| [Playwright](https://github.com/microsoft/playwright) | `playwright-core` + `@sparticuz/chromium` en funciones de Vercel: abre páginas de Veo, detecta los MP4 y los copia a Vercel Blob. También inicia sesión en Veo (solo se guardan las cookies, cifradas). |
| [Postiz](https://github.com/gitroomhq/postiz-app) | Su API pública: lista tus canales, sube el vídeo y crea o programa la publicación con los ajustes de cada red. |

Además: **Claude** (Anthropic) sugiere edición, cortes y textos; **Neon Postgres** + Drizzle guardan los datos; **Vercel Blob** guarda los vídeos.

## Flujo

1. **Importar**: sube archivos (directo del navegador a Vercel Blob, hasta 2 GB) o pega un enlace de veo.co.
2. **Editar**: recorta en la línea de tiempo, elige encuadre, velocidad y plantilla; la IA puede proponerlo todo.
3. **Exportar**: con plantilla (Remotion) o rápida (FFmpeg). El MP4 1080×1920 se sube a Blob.
4. **Revisar**: aprueba o rechaza. Nada se publica sin aprobación.
5. **Publicar**: elige canales de Postiz, escribe (o genera) el texto y publica o programa.

## Desplegar en Vercel

1. Sube el repositorio a GitHub e impórtalo en Vercel (se detecta Next.js, sin configuración).
2. En el proyecto de Vercel, **Storage**:
   - **Neon** (Postgres): rellena `DATABASE_URL`.
   - **Blob** (acceso público): rellena `BLOB_READ_WRITE_TOKEN`.
3. **Settings → Environment Variables** (ver `.env.example`):
   - `AUTH_SECRET` (`openssl rand -base64 48`) y `ENCRYPTION_KEY` (`openssl rand -base64 32`)
   - `POSTIZ_API_KEY` y, si usas Postiz self-hosted, `POSTIZ_API_URL=https://TU-DOMINIO/api/public/v1`
   - `ANTHROPIC_API_KEY`
4. Crea las tablas una vez, desde tu máquina, con la `DATABASE_URL` de Neon:
   ```bash
   npm install
   DATABASE_URL="postgresql://..." npm run db:push
   ```
5. Despliega, abre la app y crea la cuenta (solo se permite la primera; `ALLOW_SIGNUP=true` abre el registro).

> Las funciones de Veo usan hasta 300 s (`maxDuration`). En el plan Hobby de Vercel funciona con Fluid Compute (activado por defecto en proyectos nuevos).

## Desarrollo local

```bash
npm install
cp .env.example .env.local   # rellena las variables
npm run db:push
npm run dev                  # http://localhost:3000
```

- `npm run dev`/`build` copian ffmpeg.wasm a `public/ffmpeg/` (`scripts/copy-ffmpeg.mjs`): el worker de FFmpeg tiene que servirse desde el mismo dominio.
- En local, Playwright usa tu Chrome instalado (o `CHROME_EXECUTABLE_PATH`).

## Estructura

```
src/
├── app/
│   ├── (studio)/        # Páginas: inicio, importar, clips, editor, revisar, publicar, ajustes
│   ├── login/
│   └── api/             # Route handlers (auth, clips, matches, upload, veo, postiz, publications, ia)
├── components/          # UI, AppShell responsive, editor (Player + Timeline)
├── remotion/            # ClipComposition: vídeo 9:16 + plantillas
├── lib/
│   ├── client/          # Navegador: ffmpeg.wasm, render Remotion, subida a Blob, metadatos
│   ├── db/              # Esquema Drizzle (users, matches, clips, publications, veo_sessions)
│   ├── veo.ts           # Playwright
│   ├── postiz.ts        # API pública de Postiz
│   └── claude.ts        # Asistente de IA (salidas estructuradas)
└── proxy.ts             # Protege las páginas (sesión JWT en cookie httpOnly)
```

## Limitaciones conocidas

- **Veo** no tiene API pública: la importación lee lo que carga su web. Si Veo cambia su página o el login (o usa 2FA), puede dejar de detectar vídeos; los enlaces públicos compartidos son lo más fiable. Siempre puedes descargar el clip y subirlo.
- La **exportación con plantilla** necesita WebCodecs (Chrome/Edge, Safari 17+ y Firefox recientes). En Safari no se aplica el desenfoque del fondo; usa Chrome o la exportación rápida.
- **ffmpeg.wasm** es más lento que FFmpeg nativo: pensado para clips (segundos o pocos minutos), no partidos completos.
- **Licencias**: Remotion y OpenVideo son gratis para particulares y empresas pequeñas; las empresas grandes necesitan licencia (`NEXT_PUBLIC_REMOTION_LICENSE_KEY`).
