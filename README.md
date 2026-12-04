# Veo Clip Studio

Aplicación privada para **importar clips de partidos de Veo, editarlos en vertical 9:16, revisarlos y publicarlos directamente** en TikTok, Instagram y YouTube. Es una sola app Next.js que se despliega en **Vercel**, responsive (móvil, tablet y escritorio), y se configura entera desde el navegador.

## En qué se basa

| Proyecto | Cómo se usa aquí |
| --- | --- |
| [Remotion](https://github.com/remotion-dev/remotion) | Composición 9:16 con plantillas (Gol, Jugada, Parada). El editor la previsualiza con `@remotion/player` y la exporta **en el navegador** con `@remotion/web-renderer` (WebCodecs): lo que ves es lo que se exporta. |
| [FFmpeg](https://github.com/FFmpeg/FFmpeg) | `ffmpeg.wasm` en el navegador para la *exportación rápida*: recorte temporal, encuadre (recorte / fondo desenfocado / bandas), cámara lenta y H.264. |
| [react-video-editor](https://github.com/openvideodev/react-video-editor) | Inspiración del editor: línea de tiempo con tira de fotogramas, asas de recorte, panel de propiedades por pestañas y exportación en cliente. |
| [Playwright](https://github.com/microsoft/playwright) | `playwright-core` + `@sparticuz/chromium` en funciones de Vercel: abre páginas de Veo, detecta los MP4 y los copia a Vercel Blob. |
| [Postiz](https://github.com/gitroomhq/postiz-app) | Su función, integrada en la app: conexión OAuth con cada red, tokens cifrados que se renuevan solos, subida del vídeo con las APIs oficiales, programación y estado de cada publicación. **No hace falta cuenta de Postiz.** |

Además: **Claude** (Anthropic) sugiere edición, cortes y textos; **Neon Postgres** guarda los datos; **Vercel Blob** guarda los vídeos.

## Flujo

1. **Importar**: sube archivos (directo del navegador a Vercel Blob, hasta 300 MB por vídeo) o pega un enlace de veo.co.
2. **Editar**: recorta en la línea de tiempo, elige encuadre, velocidad y plantilla; la IA puede proponerlo todo.
3. **Exportar**: con plantilla (Remotion) o rápida (FFmpeg). El MP4 1080×1920 se sube a Blob.
4. **Revisar**: aprueba o rechaza. Nada se publica sin aprobación.
5. **Publicar**: elige tus cuentas conectadas, escribe (o genera) el texto y publica o programa.

## Desplegar en Vercel (todo desde el navegador)

1. Importa el repositorio de GitHub en [vercel.com/new](https://vercel.com/new).
2. **Storage** → conecta **Neon** (rellena `DATABASE_URL`) y **Blob** con acceso público (rellena `BLOB_READ_WRITE_TOKEN`).
3. **Settings → Environment Variables** (ver `.env.example`). Para los secretos usa textos aleatorios largos, por ejemplo de [generate-secret.vercel.app/48](https://generate-secret.vercel.app/48):
   - `AUTH_SECRET`, `ENCRYPTION_KEY`, `CRON_SECRET`
   - `ANTHROPIC_API_KEY`
   - Las claves de las redes que quieras usar (siguiente sección).
4. **Deployments → Redeploy**. Las tablas de la base de datos se crean y actualizan solas en cada despliegue (`scripts/migrate.mjs`).
5. Abre la app y crea tu cuenta (solo se permite la primera; `ALLOW_SIGNUP=true` abre el registro).

## Conectar las redes sociales

Cada red solo acepta publicaciones de apps registradas en su portal de desarrolladores. Es gratis y se hace una vez. En la app, **Ajustes → Redes sociales** te muestra la URL de redirección exacta de cada red para copiarla.

### YouTube (Google Cloud)

1. En [console.cloud.google.com](https://console.cloud.google.com) crea un proyecto y activa **YouTube Data API v3** (APIs y servicios → Biblioteca).
2. **Pantalla de consentimiento OAuth**: tipo *Externo*, añade tu email como **usuario de prueba**.
3. **Credenciales → Crear credenciales → ID de cliente OAuth → Aplicación web**. En *URIs de redireccionamiento autorizados* pega la URL de YouTube que ves en Ajustes.
4. Copia el ID y el secreto a Vercel como `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`.

En modo *Prueba*, Google caduca la conexión cada 7 días (vuelve a conectar). Para evitarlo, pulsa **Publicar app** en la pantalla de consentimiento; al conectar verás un aviso de "app no verificada" que puedes aceptar porque la app es tuya. Los Shorts programados usan la programación nativa de YouTube.

### TikTok (TikTok for Developers)

1. En [developers.tiktok.com](https://developers.tiktok.com/apps) crea una app.
2. Añade los productos **Login Kit** y **Content Posting API** (activa *Direct Post*). Pide los scopes `user.info.basic`, `video.upload` y `video.publish`.
3. En Login Kit, registra la URL de redirección de TikTok que ves en Ajustes.
4. Copia *Client key* y *Client secret* a Vercel como `TIKTOK_CLIENT_KEY` y `TIKTOK_CLIENT_SECRET`.

Hasta que TikTok audite tu app, la publicación directa solo admite privacidad **«Solo yo»**, y la cuenta de TikTok debe estar en modo privado. El modo **Borrador** no tiene esa limitación: el vídeo llega a tu bandeja de TikTok y lo publicas desde el móvil. Para publicar en público directamente, solicita la auditoría desde el portal.

### Instagram (Meta for Developers)

Tu cuenta de Instagram debe ser **profesional** (Empresa o Creador).

1. En [developers.facebook.com/apps](https://developers.facebook.com/apps) crea una app con el caso de uso de **Instagram** (gestionar contenido).
2. En **Instagram → API setup with Instagram login**, copia el *Instagram app ID* y el *Instagram app secret* a Vercel como `INSTAGRAM_APP_ID` y `INSTAGRAM_APP_SECRET`.
3. En **Business login settings**, añade la URL de redirección de Instagram que ves en Ajustes.
4. En **App roles → Roles**, añade tu cuenta de Instagram como *Instagram Tester* y acepta la invitación desde Instagram (Configuración → Apps y sitios web → Invitaciones de tester).

Con tu propia cuenta no hace falta pasar la revisión de Meta. Los Reels y las historias se publican desde la URL pública del vídeo en Vercel Blob. En **Publicar** eliges **Reel**, **Historia** o **Ambos**. Las historias admiten hasta 60 s, no muestran el texto ni los hashtags y no llevan stickers ni música (eso solo se añade desde la app de Instagram).

Si Instagram tarda más de unos 30 s en procesar el vídeo, la publicación queda como **Procesando** y se termina sola: la página Publicar lo revisa cada 15 s mientras está abierta, y también el cron.

## Publicaciones programadas

- **YouTube**: el vídeo se sube al momento y YouTube lo publica a la hora elegida.
- **TikTok e Instagram**: la app los publica cuando llega la hora. Se revisa al abrir la página **Publicar** y con el cron de Vercel (`vercel.json`), que en el plan Hobby se ejecuta una vez al día (09:00 UTC). En el plan Pro puedes cambiarlo a cada 10 minutos: `"schedule": "*/10 * * * *"`.

## Estructura

```
src/
├── app/
│   ├── (studio)/        # Páginas: inicio, importar, clips, editor, revisar, publicar, ajustes
│   ├── login/
│   └── api/             # auth, clips, matches, upload, veo, social (OAuth), publications, cron, ia
├── components/          # UI, AppShell responsive, editor (Player + Timeline), cuentas sociales
├── remotion/            # ClipComposition: vídeo 9:16 + plantillas
├── lib/
│   ├── client/          # Navegador: ffmpeg.wasm, render Remotion, subida a Blob, metadatos
│   ├── db/              # Esquema Drizzle
│   ├── social/          # YouTube, TikTok e Instagram: OAuth, renovación de tokens y publicación
│   ├── publisher.ts     # Publica, programa y revisa el estado de cada publicación
│   ├── veo.ts           # Playwright
│   └── claude.ts        # Asistente de IA (salidas estructuradas)
├── proxy.ts             # Protege las páginas (sesión JWT en cookie httpOnly)
scripts/
├── migrate.mjs          # Crea/actualiza las tablas en cada build
└── copy-ffmpeg.mjs      # Sirve ffmpeg.wasm desde el mismo dominio
```

## Limitaciones conocidas

- **Veo** no tiene API pública: la importación lee lo que carga su web. Si Veo cambia su página o el login (o usa 2FA), puede dejar de detectar vídeos; los enlaces públicos compartidos son lo más fiable. Siempre puedes descargar el clip y subirlo.
- **Límites de las redes**: TikTok permite unas 15 publicaciones al día por cuenta; Instagram, 100 publicaciones por API cada 24 h; YouTube, unas 100 subidas al día por proyecto de Google.
- La **exportación con plantilla** necesita WebCodecs (Chrome/Edge, Safari 17+ y Firefox recientes). En Safari no se aplica el desenfoque del fondo; usa Chrome o la exportación rápida.
- **ffmpeg.wasm** es más lento que FFmpeg nativo: pensado para clips, no partidos completos.
- **Tamaño máximo de 300 MB por vídeo** (`src/lib/limits.ts`): el plan Hobby de Vercel Blob solo admite 1 GB en total y un partido completo lo llenaría. Al buscar en Veo se muestra el peso de cada vídeo y no se pueden importar los que pasan del límite.
- **Licencias**: Remotion es gratis para particulares y empresas pequeñas; las empresas grandes necesitan licencia (`NEXT_PUBLIC_REMOTION_LICENSE_KEY`).
