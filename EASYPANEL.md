# Despliegue en EasyPanel — Veo Clip Studio

Esta guía explica cómo desplegar Veo Clip Studio en EasyPanel usando Docker Compose.

## Requisitos previos

- Una instancia de EasyPanel funcionando
- Una base de datos PostgreSQL (puedes crearla en EasyPanel o usar el servicio `db` del compose)
- Redis (puedes crearlo en EasyPanel o usar el servicio `redis` del compose)
- Una clave de API de Anthropic (Claude) para la edición asistida por IA
- Una clave de API de Postiz para publicar en redes sociales

## 1. Preparar el repositorio

Sube el código de este proyecto a un repositorio Git (GitHub, GitLab, etc.) que EasyPanel pueda leer.

Asegúrate de que estos archivos estén en la raíz del repositorio:

```
veo-clip-studio/
├── docker-compose.yml
├── compose.yaml                 # copia para EasyPanel
├── .env.example                 # ejemplo de variables de entorno
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── app/
│   └── alembic/
├── frontend/
│   ├── Dockerfile
│   ├── package.json
│   └── src/
└── remotion/
    ├── Dockerfile
    └── package.json
```

## 2. Crear el proyecto en EasyPanel

1. Inicia sesión en EasyPanel.
2. Crea un nuevo proyecto (por ejemplo "veo-clip-studio").
3. Conecta tu repositorio Git.
4. Selecciona la opción de desplegar mediante **Docker Compose**.

## 3. Variables de entorno

Copia `.env.example` a `.env` y rellena los valores. En EasyPanel, configura estas variables en la sección de **Environment Variables** del proyecto:

| Variable | Descripción | Ejemplo |
|----------|-------------|---------|
| `POSTGRES_USER` | Usuario de PostgreSQL | `veo_user` |
| `POSTGRES_PASSWORD` | Contraseña de PostgreSQL | `tu_password_seguro` |
| `POSTGRES_DB` | Nombre de la base de datos | `veo_clip_studio` |
| `DATABASE_URL` | URL completa de conexión | `postgresql+psycopg2://veo_user:pass@db:5432/veo_clip_studio` |
| `REDIS_URL` | URL de Redis | `redis://redis:6379/0` |
| `CELERY_BROKER_URL` | Broker de Celery | `redis://redis:6379/0` |
| `CELERY_RESULT_BACKEND` | Backend de resultados | `redis://redis:6379/0` |
| `APP_SECRET_KEY` | Clave secreta para JWT | `cambia-esto-en-produccion-32-caracteres` |
| `FRONTEND_URL` | URL del frontend | `https://tu-dominio.com` |
| `BACKEND_URL` | URL del backend | `https://tu-backend.easypanel.host` |
| `VEO_BASE_URL` | URL de Veo | `https://app.veo.co` |
| `VEO_EMAIL` | Email de Veo (para importar clips) | `tu-email@example.com` |
| `POSTIZ_API_URL` | URL de la API de Postiz | `https://api.postiz.com` |
| `POSTIZ_API_KEY` | Clave de API de Postiz | `tu-clave-postiz` |
| `POSTIZ_TIKTOK_CHANNEL_ID` | ID de canal TikTok en Postiz | `...` |
| `POSTIZ_INSTAGRAM_CHANNEL_ID` | ID de canal Instagram en Postiz | `...` |
| `POSTIZ_YOUTUBE_CHANNEL_ID` | ID de canal YouTube en Postiz | `...` |
| `FFMPEG_BIN` | Binario de FFmpeg | `ffmpeg` |
| `FFPROBE_BIN` | Binario de FFprobe | `ffprobe` |
| `STORAGE_PATH` | Ruta de almacenamiento | `/app/storage` |
| `CLIPS_PATH` | Ruta de clips | `/app/storage/clips` |
| `EXPORTS_PATH` | Ruta de exportaciones | `/app/storage/exports` |
| `UPLOADS_PATH` | Ruta de subidas | `/app/storage/uploads` |
| `ENCRYPTION_KEY` | Clave de cifrado (32 bytes) | `tu-clave-de-cifrado-de-32-bytes` |
| `SESSION_TIMEOUT_HOURS` | Timeout de sesión Veo | `24` |
| `ANTHROPIC_API_KEY` | **Clave de API de Anthropic (Claude)** | `sk-ant-...` |
| `ANTHROPIC_MODEL` | Modelo de Claude | `claude-3-5-sonnet-20241022` |

> **Importante:** `ANTHROPIC_API_KEY` es obligatorio para usar la edición asistida por IA. Sin ella, los endpoints de IA devolverán error 502.

## 4. Desplegar los servicios

EasyPanel leerá `docker-compose.yml` (o `compose.yaml`) y desplegará estos servicios:

| Servicio | Puerto | Descripción |
|----------|--------|-------------|
| `db` | 5432 | PostgreSQL 16 |
| `redis` | 6379 | Redis 7 |
| `backend` | 8000 | FastAPI + Celery |
| `worker` | — | Celery worker (procesamiento de video, IA, publicación) |
| `beat` | — | Celery beat (tareas programadas) |
| `frontend` | 3000 | Next.js |
| `remotion` | 3001 | Renderizado de plantillas de video |

Cada servicio tiene `healthcheck` y `restart: unless-stopped`, por lo que EasyPanel los reiniciará automáticamente si fallan.

## 5. Configurar dominios y SSL

En EasyPanel:

1. Ve a **Domains** para cada servicio que necesite acceso público:
   - `frontend` → tu dominio principal (ej. `veo.club`)
   - `backend` → API (ej. `api.veo.club`)
2. Activa SSL automático (Let's Encrypt) desde EasyPanel.
3. Actualiza `FRONTEND_URL` y `BACKEND_URL` con los dominios HTTPS definitivos.

## 6. Migraciones de base de datos

Después del primer despliegue, ejecuta las migraciones de Alembic:

```bash
# En el contenedor del backend
docker exec -it veo-backend bash
cd /app
alembic upgrade head
```

O desde EasyPanel, usa la consola web del servicio `backend` y ejecuta:

```bash
alembic upgrade head
```

## 7. Ejecutar el despliegue completo

1. Sube los cambios a tu repositorio Git.
2. En EasyPanel, activa el despliegue automático (o despliega manualmente).
3. Verifica que todos los servicios estén en estado `healthy`.
4. Abre el frontend en tu dominio y regístrate como usuario.

## 8. Uso de la edición asistida por IA

Una vez desplegado:

1. Ve a **Edición IA** en el frontend (`/ia-edicion`).
2. Selecciona un clip importado de Veo.
3. Usa las pestañas:
   - **Puntos de corte**: Claude sugiere intervalos de tiempo para recortar.
   - **Título y descripción**: Claude genera texto optimizado para redes sociales.
   - **Plantilla**: Claude recomienda goal, highlight o save.
   - **Mejoras IA**: Claude sugiere cambios en metadatos y configuración de edición.
4. Aplica los cambios y guarda el clip.

## 9. Solución de problemas

### Los servicios no arrancan

Revisa los logs en EasyPanel:

```
docker logs veo-backend
docker logs veo-frontend
docker logs veo-worker
```

### Error 502 en endpoints de IA

Verifica que `ANTHROPIC_API_KEY` esté configurada correctamente en las variables de entorno del servicio `backend` y `worker`, y que el contenedor se haya reiniciado después de añadirla.

### Base de datos no accesible

Asegúrate de que `DATABASE_URL` apunte al servicio `db` de Docker Compose (hostname `db`, puerto `5432`) cuando los contenedores se comunican entre sí por la red interna de EasyPanel.

### FFmpeg no encontrado

El Dockerfile del backend debe instalar FFmpeg. Verifica que el Dockerfile incluya la instalación de `ffmpeg` y `ffprobe`.

## 10. Estructura de archivos para EasyPanel

```
veo-clip-studio/
├── docker-compose.yml      # Orquestación de servicios (EasyPanel lee esto)
├── compose.yaml            # Copia idéntica para compatibilidad con EasyPanel
├── .env.example            # Ejemplo de variables de entorno (no subir .env real)
├── EASYPANEL.md            # Esta guía
├── backend/
│   ├── Dockerfile          # Imagen del backend (FastAPI + Celery)
│   ├── requirements.txt    # Dependencias Python (incluye anthropic)
│   ├── app/
│   │   ├── main.py
│   │   ├── core/
│   │   │   ├── config.py       # ANTHROPIC_API_KEY, ANTHROPIC_MODEL
│   │   │   ├── database.py
│   │   │   └── security.py
│   │   ├── services/
│   │   │   ├── claude_service.py  # IA con Claude API
│   │   │   ├── video_service.py   # FFmpeg + sugerencias IA
│   │   │   ├── veo_service.py
│   │   │   └── postiz_service.py
│   │   ├── api/v1/
│   │   │   ├── endpoints/
│   │   │   │   ├── ia.py          # Endpoints de IA
│   │   │   │   ├── clips.py
│   │   │   │   └── ...
│   │   │   └── api.py             # Router agregado con /ia
│   │   ├── workers/
│   │   │   ├── celery_app.py
│   │   │   └── tasks.py           # Tarea ia_enhance_clip
│   │   └── models/
│   └── alembic/
├── frontend/
│   ├── Dockerfile          # Imagen del frontend (Next.js)
│   ├── package.json
│   └── src/
│       ├── app/
│       │   ├── ia-edicion/
│       │   │   └── page.tsx   # Página de edición con IA
│       │   └── ...
│       └── lib/
│           └── api.ts         # Métodos de IA (suggestCuts, etc.)
└── remotion/
    ├── Dockerfile
    └── package.json
```

## 11. Notas de seguridad

- Nunca subas el archivo `.env` real al repositorio. Usa `.env.example` como plantilla.
- En EasyPanel, las variables sensibles (claves de API, contraseñas) se configuran en la interfaz, no en el código.
- `ENCRYPTION_KEY` debe ser una cadena de al menos 32 caracteres para cifrar credenciales con Fernet.
- La edición con IA **no** publica automáticamente: el usuario debe aprobar cada acción antes de publicar.
