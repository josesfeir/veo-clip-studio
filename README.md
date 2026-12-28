# Veo Clip Studio

Aplicación privada para **importar clips de partidos de Veo, editarlos en vertical 9:16, revisarlos y publicarlos directamente** en TikTok, Instagram, Facebook y YouTube. Es una sola app Next.js que se despliega con **Docker en EasyPanel** (o cualquier servidor), responsive (móvil, tablet y escritorio), y se configura entera desde el navegador.

## En qué se basa

| Proyecto | Cómo se usa aquí |
| --- | --- |
| [Remotion](https://github.com/remotion-dev/remotion) | Composición 9:16 con plantillas (Gol, Jugada, Parada). El editor la previsualiza con `@remotion/player` y la exporta **en el navegador** con `@remotion/web-renderer` (WebCodecs): lo que ves es lo que se exporta. |
| [FFmpeg](https://github.com/FFmpeg/FFmpeg) | `ffmpeg.wasm` en el navegador para la *exportación rápida*: recorte temporal, encuadre (recorte / fondo desenfocado / bandas), cámara lenta y H.264. |
| [react-video-editor](https://github.com/openvideodev/react-video-editor) | Inspiración del editor: línea de tiempo con tira de fotogramas, asas de recorte, panel de propiedades por pestañas y exportación en cliente. |
| [Playwright](https://github.com/microsoft/playwright) | `playwright-core` con el Chromium de Playwright (instalado en la imagen Docker): abre páginas de Veo, detecta los MP4 y los copia al disco del servidor. |
| [Postiz](https://github.com/gitroomhq/postiz-app) | Su función, integrada en la app: conexión OAuth con cada red, tokens cifrados que se renuevan solos, subida del vídeo con las APIs oficiales, programación y estado de cada publicación. **No hace falta cuenta de Postiz.** |

Además: **Claude** (Anthropic) sugiere edición, cortes y textos; **Postgres** guarda los datos; los vídeos se guardan en un **volumen del servidor** y la app los sirve en `/files/...`.

## Flujo

1. **Importar**: sube archivos (al servidor, hasta 4 GB por vídeo) o pega un enlace de veo.co.
2. **Editar**: recorta en la línea de tiempo, elige encuadre, velocidad y plantilla; la IA puede proponerlo todo.
3. **Exportar**: con plantilla (Remotion) o rápida (FFmpeg). El MP4 1080×1920 se guarda en el servidor.
4. **Revisar**: aprueba o rechaza. Nada se publica sin aprobación.
5. **Compilar** (opcional): une las jugadas de un jugador con el estilo Revive Fútbol.
6. **Publicar**: elige tus cuentas conectadas, escribe (o genera) el texto y publica o programa.

## Estilo Revive Fútbol

Compilado de mejores jugadas por jugador, en YouTube 16:9 o vertical 9:16:

1. En el editor de cada clip, elige la plantilla **Revive Fútbol** y pon número, jugador, equipo, colores, tipo de jugada y minuto. La ficha del jugador se recuerda para el siguiente clip.
2. Los goles llevan rótulo amarillo y **repetición a cámara lenta** (con zoom opcional). Las jugadas de noche se pueden aclarar.
3. En **Compilado**, los clips aparecen agrupados por número y ordenados por minuto. Ordena, quita los que sobren y exporta: carátula, jugadas con transiciones y cierre. El resultado pasa a **Revisar**.

Los rótulos usan la letra Impact. En dispositivos que no la tienen (Android, Linux) se sustituye por otra: para el resultado original, exporta desde Windows o Mac.

## Desplegar en EasyPanel

Guía paso a paso en [EASYPANEL.md](EASYPANEL.md). En resumen: un servicio **Postgres**, un servicio **App** desde GitHub con el `Dockerfile`, un **volumen** montado en `/data`, el dominio con HTTPS y las variables de `.env.example` (`APP_URL`, `DATABASE_URL`, `AUTH_SECRET`, `ENCRYPTION_KEY`, `ANTHROPIC_API_KEY` y las claves de las redes). Las tablas se crean y actualizan solas al arrancar (`scripts/migrate.mjs`).

## Conectar las redes sociales

Cada red solo acepta publicaciones de apps registradas en su portal de desarrolladores. Es gratis y se hace una vez. En la app, **Ajustes → Redes sociales** te muestra la URL de redirección exacta de cada red para copiarla.

### YouTube (Google Cloud)

1. En [console.cloud.google.com](https://console.cloud.google.com) crea un proyecto y activa **YouTube Data API v3** (APIs y servicios → Biblioteca).
2. **Pantalla de consentimiento OAuth**: tipo *Externo*, añade tu email como **usuario de prueba**.
3. **Credenciales → Crear credenciales → ID de cliente OAuth → Aplicación web**. En *URIs de redireccionamiento autorizados* pega la URL de YouTube que ves en Ajustes.
4. Copia el ID y el secreto a las variables de entorno como `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`.

En modo *Prueba*, Google caduca la conexión cada 7 días (vuelve a conectar). Para evitarlo, pulsa **Publicar app** en la pantalla de consentimiento; al conectar verás un aviso de "app no verificada" que puedes aceptar porque la app es tuya. Los Shorts programados usan la programación nativa de YouTube.

### TikTok (TikTok for Developers)

1. En [developers.tiktok.com](https://developers.tiktok.com/apps) crea una app.
2. Añade los productos **Login Kit** y **Content Posting API** (activa *Direct Post*). Pide los scopes `user.info.basic`, `video.upload` y `video.publish`.
3. En Login Kit, registra la URL de redirección de TikTok que ves en Ajustes.
4. Copia *Client key* y *Client secret* a las variables de entorno como `TIKTOK_CLIENT_KEY` y `TIKTOK_CLIENT_SECRET`.

Hasta que TikTok audite tu app, la publicación directa solo admite privacidad **«Solo yo»**, y la cuenta de TikTok debe estar en modo privado. El modo **Borrador** no tiene esa limitación: el vídeo llega a tu bandeja de TikTok y lo publicas desde el móvil. Para publicar en público directamente, solicita la auditoría desde el portal.

### Instagram (Meta for Developers)

Tu cuenta de Instagram debe ser **profesional** (Empresa o Creador).

Las apps de Meta creadas desde finales de 2026 solo ofrecen el **inicio de sesión unificado** (ya no hay "Instagram app ID"):

1. En [developers.facebook.com/apps](https://developers.facebook.com/apps) crea una app con el caso de uso **Administrar mensajes y contenido en Instagram** (pide un portfolio comercial).
2. En **Casos de uso → API de Instagram → API setup with Unified login**, la configuración debe usar *Token de acceso de usuario del sistema* (caducidad *Nunca*), tener tu cuenta de Instagram como activo y el permiso `instagram_content_publish`. Copia su **Identificador de configuración**.
3. En esa misma página, en **URL de redireccionamiento**, registra la URL de Instagram que ves en Ajustes.
4. En **Configuración de la app → Básica**, copia el **Identificador de la app** y la **Clave secreta de la app**.
5. Variables de entorno: `INSTAGRAM_APP_ID` (identificador de la app), `INSTAGRAM_APP_SECRET` (clave secreta) e `INSTAGRAM_CONFIG_ID` (identificador de configuración).
6. En **Roles de la app → Roles**, añade tu cuenta de Instagram como *Tester de Instagram* y acepta la invitación desde Instagram.

Al pulsar **Conectar**, Meta muestra la pantalla de la configuración: elige tu cuenta de Instagram. El token no caduca.

¿App antigua con *API setup with Instagram login*? Usa su *Instagram app ID/secret* en `INSTAGRAM_APP_ID`/`INSTAGRAM_APP_SECRET` y deja `INSTAGRAM_CONFIG_ID` vacío.

Con tu propia cuenta no hace falta pasar la revisión de Meta. Los Reels y las historias se publican desde la URL pública del vídeo (`APP_URL/files/...`), así que la app debe ser accesible desde internet con HTTPS. En **Publicar** eliges **Reel**, **Historia** o **Ambos**. Las historias admiten hasta 60 s, no muestran el texto ni los hashtags y no llevan stickers ni música (eso solo se añade desde la app de Instagram).

Si Instagram tarda más de unos 30 s en procesar el vídeo, la publicación queda como **Procesando** y se termina sola: la página Publicar lo revisa cada 15 s mientras está abierta, y también el programador interno.

### Facebook (página de negocio)

Publica Reels e historias en tus **páginas** (Facebook no permite publicar en perfiles personales). Usa la misma app de Meta que Instagram, con el inicio de sesión unificado:

1. En tu app de Meta, añade el caso de uso para **administrar páginas** y los permisos `pages_show_list`, `pages_read_engagement`, `pages_manage_posts` y `business_management`.
2. En **Inicio de sesión con Facebook para empresas → Configuraciones**, crea una configuración con *Token de acceso de usuario del sistema* (caducidad *Nunca*), el activo **Páginas** y esos permisos. Copia su **Identificador de configuración** en `FACEBOOK_CONFIG_ID`.
3. Registra como URI de redireccionamiento la URL de Facebook que ves en Ajustes.
4. En **Ajustes → Redes sociales → Conectar Facebook**, marca tu página. Si marcas varias, se conectan todas.

Los Reels duran entre 3 y 90 s y las historias hasta 60 s. Facebook admite 30 Reels por API cada 24 h y página.

## Publicaciones programadas

- **YouTube**: el vídeo se sube al momento y YouTube lo publica a la hora elegida.
- **TikTok, Instagram y Facebook**: la app los publica cuando llega la hora. La propia app lo revisa cada 5 minutos (`src/instrumentation.ts`; cámbialo con `CRON_INTERVAL_MINUTES`) y también al abrir la página **Publicar**.

## Estructura

```
server.mjs               # Servidor: Next + vídeos en /files (Content-Length y Range)
src/
├── app/
│   ├── (studio)/        # Páginas: inicio, importar, clips, editor, compilado, revisar, publicar, ajustes
│   ├── login/
│   └── api/             # auth, clips, matches, upload, veo, social (OAuth), publications, cron, ia
├── components/          # UI, AppShell responsive, editor (Player + Timeline), cuentas sociales
├── remotion/            # ClipComposition (vídeo + plantillas) y ReviveComposition (estilo Revive Fútbol)
├── lib/
│   ├── client/          # Navegador: ffmpeg.wasm, render Remotion, subida al servidor, metadatos
│   ├── db/              # Esquema Drizzle
│   ├── social/          # YouTube, TikTok, Instagram y Facebook: OAuth, renovación de tokens y publicación
│   ├── storage.ts       # Vídeos en disco (STORAGE_DIR) servidos en /files
│   ├── publisher.ts     # Publica, programa y revisa el estado de cada publicación
│   ├── veo.ts           # Playwright
│   └── claude.ts        # Asistente de IA (salidas estructuradas)
├── instrumentation.ts   # Programador interno de publicaciones
├── proxy.ts             # Protege las páginas (sesión JWT en cookie httpOnly)
scripts/
├── migrate.mjs          # Crea/actualiza las tablas al arrancar
└── copy-ffmpeg.mjs      # Sirve ffmpeg.wasm desde el mismo dominio
```

## Limitaciones conocidas

- **Veo** no tiene API pública: la importación lee lo que carga su web. Si Veo cambia su página o el login (o usa 2FA), puede dejar de detectar vídeos; los enlaces públicos compartidos son lo más fiable. Siempre puedes descargar el clip y subirlo.
- **Límites de las redes**: TikTok permite unas 15 publicaciones al día por cuenta; Instagram, 100 publicaciones por API cada 24 h; YouTube, unas 100 subidas al día por proyecto de Google.
- La **exportación con plantilla** necesita WebCodecs (Chrome/Edge, Safari 17+ y Firefox recientes). En Safari no se aplica el desenfoque del fondo; usa Chrome o la exportación rápida.
- **ffmpeg.wasm** es más lento que FFmpeg nativo: pensado para clips, no partidos completos.
- **Tamaño máximo de 4 GB por vídeo importado** (`src/lib/limits.ts`): alcanza para un partido completo, pero cada uno ocupa ese espacio en el volumen `/data`. Los clips exportados se limitan a 300 MB (Instagram), y la exportación rápida (FFmpeg) no admite originales de más de 1,5 GB: usa Remotion.
- **Licencias**: Remotion es gratis para particulares y empresas pequeñas; las empresas grandes necesitan licencia (`NEXT_PUBLIC_REMOTION_LICENSE_KEY`).
