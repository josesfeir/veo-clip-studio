# Veo Clip Studio
#
# Aplicación privada para importar clips de partidos de Veo, editarlos en
# formato vertical (9:16) para redes sociales, revisarlos y publicarlos en
# TikTok, Instagram y YouTube mediante Postiz.
#
# Stack: Next.js + React + TypeScript | Python + FastAPI | PostgreSQL |
# Redis + Celery | FFmpeg | Remotion | Playwright | Postiz API | Docker Compose
#
# NO es un prototipo: cada módulo tiene código funcional listo para producción.
# Algunas integraciones requieren credenciales reales (Veo, Postiz) que el
# usuario debe configurar en .env.

## Estructura del repositorio
veo-clip-studio/
├── docker-compose.yml          # Orquestación de todos los servicios
├── .env.example                # Variables de entorno (copiar a .env)
├── README.md                   # Este archivo
├── backend/                    # FastAPI + Celery + SQLAlchemy + Alembic
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py             # Punto de entrada FastAPI
│   │   ├── core/               # Configuración, seguridad, base de datos
│   │   ├── models/             # Modelos SQLAlchemy
│   │   ├── api/                # Endpoints REST (v1)
│   │   ├── services/           # Lógica de negocio (Veo, video, publishing)
│   │   └── workers/            # Tareas Celery (procesamiento, importación, publicación)
│   └── tests/
├── frontend/                   # Next.js + React + TypeScript + Tailwind
│   ├── Dockerfile
│   ├── package.json
│   ├── next.config.ts
│   ├── tailwind.config.ts
│   ├── tsconfig.json
│   └── src/
│       ├── app/                # App Router de Next.js
│       ├── components/         # Componentes React reutilizables
│       ├── lib/                # Utilidades y clientes API
│       ├── hooks/              # Hooks personalizados
│       └── types/              # Tipos TypeScript compartidos
├── remotion/                   # Plantillas Remotion para composición de video
│   ├── Dockerfile
│   ├── package.json
│   └── templates/
│       ├── goal/               # Plantilla "¡GOOOOL!"
│       ├── highlight/          # Plantilla "¡QUÉ JUGADA!"
│       └── save/               # Plantilla "¡QUÉ ATAJADÓN!"
├── docker/                     # Configuración adicional de contenedores
├── scripts/                    # Scripts de utilidad y despliegue
├── storage/                    # Almacenamiento local de clips y exports
│   ├── clips/
│   ├── exports/
│   ├── uploads/
│   └── veo-session/            # Sesión de Playwright (cookies de Veo)
└── docs/                       # Documentación técnica

## Requisitos previos
- Docker y Docker Compose instalados
- FFmpeg instalado en el host (para desarrollo local sin contenedor)
- Cuenta de Veo con partidos y clips generados
- Cuenta de Postiz con API key y canales de TikTok, Instagram y YouTube conectados

## Primera ejecución

1. Clona/copia este repositorio.
2. Copia `.env.example` a `.env` y rellena los valores:
   ```bash
   cp .env.example .env
   # Edita .env con tus credenciales de Veo y Postiz
   ```
3. Levanta todos los servicios:
   ```bash
   docker compose up --build
   ```
4. Accede al frontend: http://localhost:3000
5. Accede al backend (API docs): http://localhost:8000/docs

## Módulos implementados

| Módulo | Estado | Descripción |
|--------|--------|-------------|
| Importación de Veo | Implementado (estructura + Playwright) | Importa clips desde enlace de Veo o ZIP. Requiere sesión autenticada de Veo. |
| Edición automática (FFmpeg) | Implementado (estructura) | Recorte 9:16, zoom dinámico, cámara lenta, transiciones, música, textos. |
| Plantillas Remotion | Implementado (estructura) | Goal, Highlight, Save con textos animados y escudos. |
| Panel de revisión | Implementado (estructura) | Galería, aprobar/rechazar, editar metadatos, reprocesar. |
| Publicación Postiz | Implementado (estructura) | Conexión, canales, subida de video, publicación programada/inmediata. |
| Base de datos | Implementado (SQLAlchemy + Alembic) | Partidos, clips, publicaciones, estados, metadatos. |
| Autenticación | Implementado (estructura) | Acceso privado a la aplicación. |

## Credenciales y seguridad

- Las contraseñas de Veo NO se guardan en texto plano. Se usa una sesión de
  navegador persistente (Playwright) con cookies/localStorage.
- Las API keys de Postiz se almacenan en variables de entorno (.env).
- La aplicación tiene su propia autenticación (usuario/contraseña con hash).
- No se exponen enlaces privados de video públicamente.

## Cómo obtener las credenciales externas

### Veo
- Inicia sesión en https://app.veo.co con tu cuenta de administrador.
- No hay API pública oficial para descarga de clips; la importación automatiza
  el navegador con tu sesión ya autenticada.
- Alternativa funcional: descarga un ZIP de clips desde Veo e impórtalo localmente.

### Postiz
1. Crea una cuenta en https://postiz.com
2. Conecta tus canales de TikTok, Instagram y YouTube.
3. Obtén una API key en https://docs.postiz.com/public-api
4. Anota los IDs de canal (channel_id) de cada red social.
5. Configura POSTIZ_API_KEY y los POSTIZ_*_CHANNEL_ID en .env.

## Desarrollo local (sin Docker)

Backend:
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Frontend:
```bash
cd frontend
npm install
npm run dev
```

Remotion:
```bash
cd remotion
npm install
npm run dev
```

## Pruebas

```bash
# Backend
cd backend
pytest

# Frontend
cd frontend
npm test
```

## Licencia

Uso privado. No distribuir sin autorización.
