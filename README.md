# EjercicioPractico — Gestión de Solicitudes de Correo

Aplicación full-stack containerizada que permite registrar solicitudes de contacto,
enviarlas por correo a través de la API externa de B&B y llevar la bitácora de cada
intento de envío.

- **Frontend:** React 18 + Vite + TypeScript, servido por Nginx
- **Backend:** Node.js 20 + Express + TypeScript
- **Base de datos:** PostgreSQL 16 con volumen persistente

---

## Arquitectura

```
                         ┌──────────────────────────────┐
                         │          Navegador           │
                         └──────────────┬───────────────┘
                                        │ HTTP :8080
                                        ▼
┌───────────────────────────────────────────────────────────────────┐
│  Red interna Docker: app-network (bridge)                          │
│                                                                    │
│  ┌────────────────────┐     ┌────────────────────┐                 │
│  │     frontend       │     │      backend       │                │
│  │  nginx:1.27-alpine │     │  node:20-alpine    │                │
│  │  :80 → host :8080  │────▶│  Express :3000     │                │
│  │  React + Vite SPA  │ HTTP│  /api/*            │                │
│  └────────────────────┘     └─────────┬──────────┘                │
│                                       │ pg (pool)                 │
│                                       ▼                            │
│                             ┌────────────────────┐                 │
│                             │        db          │                │
│                             │  postgres:16-alpine│                │
│                             │  :5432             │                │
│                             │  volumen db-data   │                │
│                             └────────────────────┘                 │
└───────────────────────────────────────────────────────────────────┘
                                        │ HTTPS (Bearer API_CORREOS_KEY)
                                        ▼
                         ┌──────────────────────────────┐
                         │  API externa B&B (correos)   │
                         │  POST {API_CORREOS_URL}/api/ │
                         │       emails/send            │
                         └──────────────────────────────┘
```

Flujo de una solicitud:

1. El frontend envía `POST /api/solicitudes` al backend.
2. El backend valida con Zod, inserta la solicitud como `PENDIENTE`.
3. Llama a la API externa de correos (con timeout, sin lanzar excepciones).
4. Actualiza `estado_correo` a `ENVIADO` o `ERROR` y registra **siempre** el resultado
   en `bitacora_correos`.
5. Devuelve la solicitud con su estado final.

---

## Requisitos previos

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (incluye Docker Compose v2)
- Puertos libres: `8080` (frontend), `3000` (backend), `5432` (PostgreSQL)
- Opcional para desarrollo local sin Docker: Node.js 20+

Verificar instalación:

```bash
docker --version
docker compose version
```

---

## Cómo levantar el proyecto

```bash
# 1. Clonar el repositorio
git clone <url-del-repo> && cd EjercicioPractico

# 2. Crear el archivo de variables de entorno
cp .env.example .env

# 3. Para desarrollo local, los valores DB_* / PORT / VITE_API_URL de ejemplo sirven.
#    Sustituye DB_PASSWORD y configura API_CORREOS_URL/KEY si tienes credenciales B&B reales.

# 4. Construir y levantar los 3 servicios
docker compose up --build
```

Servicios disponibles una vez arrancados:

| Servicio | URL | Descripción |
|---|---|---|
| Frontend | http://localhost:8080 | SPA React + Vite servida por Nginx |
| Backend | http://localhost:3000/api | API REST Express |
| Health | http://localhost:3000/api/health | Estado del backend y la BD |
| PostgreSQL | localhost:5432 | Acceso directo a la BD (opcional) |

En segundo plano:

```bash
docker compose up -d --build
docker compose ps          # ver estado (db debe aparecer "healthy")
```

---

## Variables de entorno

Archivo `.env` en la raíz (copia de `.env.example`):

| Variable | Descripción | Ejemplo |
|---|---|---|
| `DB_HOST` | Host de PostgreSQL. En Docker Compose debe ser `db` (nombre del servicio). En local: `localhost` | `db` |
| `DB_PORT` | Puerto de PostgreSQL | `5432` |
| `DB_USER` | Usuario de la base de datos | `solicitudes_app` |
| `DB_PASSWORD` | Contraseña local de ejemplo; cámbiala antes de usar fuera de desarrollo | `change_me_local` |
| `DB_NAME` | Nombre de la base de datos | `solicitudes_db` |
| `PORT` | Puerto en el que escucha el backend Express | `3000` |
| `API_CORREOS_URL` | URL base de la API externa de correos B&B (sin barra final). Vacía si `API_CORREOS_MODE=mock` | `https://api.byb.example.com` |
| `API_CORREOS_KEY` | API key para `Authorization: Bearer …`. Vacía si `API_CORREOS_MODE=mock` | `sk-…` |
| `API_CORREOS_MODE` | `mock` = simula envíos exitosos sin salir de la máquina (ideal para demos); `real` (default) = llama a la API externa | `mock` |
| `VITE_API_URL` | URL base de la API vista desde el navegador. Se hornea en el build de Vite | `http://localhost:3000` |

> **Nota:** `VITE_API_URL` se inyecta en **build time** (Vite). Si la cambias, debes
> reconstruir el frontend: `docker compose build frontend && docker compose up -d frontend`.

Variables opcionales del backend:

| Variable | Descripción | Default |
|---|---|---|
| `CORS_ORIGIN` | Orígenes permitidos separados por coma (ej. `http://localhost:8080`) | cualquiera (`true`) |

---

## Endpoints de la API

Base URL: `http://localhost:3000/api`

### 1. `GET /api/health`

Healthcheck: ejecuta `SELECT 1` contra PostgreSQL.

**Respuesta 200**

```json
{
  "status": "ok",
  "db": "connected",
  "latencyMs": 25,
  "timestamp": "2026-12-16T22:23:29.526Z"
}
```

**Respuesta 503** (BD caída)

```json
{
  "status": "error",
  "db": "disconnected",
  "timestamp": "2026-12-16T22:23:29.526Z"
}
```

### 2. `POST /api/solicitudes`

Crea una solicitud, intenta enviar el correo y devuelve la solicitud con su estado final.

**Request**

```json
{
  "nombre": "Ana Pérez",
  "correo": "ana@ejemplo.com",
  "asunto": "Consulta sobre el servicio",
  "mensaje": "Hola, quisiera información sobre el servicio de correos."
}
```

Validaciones (Zod): `nombre` 2-100, `correo` email válido, `asunto` 3-200,
`mensaje` 5-2000. Todos obligatorios.

**Respuesta 201**

```json
{
  "id": 1,
  "nombre": "Ana Pérez",
  "correo": "ana@ejemplo.com",
  "asunto": "Consulta sobre el servicio",
  "mensaje": "Hola, quisiera información sobre el servicio de correos.",
  "estado_correo": "ENVIADO",
  "creado_en": "2026-12-16T22:43:28.553Z"
}
```

> Si la API de correos falla, la solicitud **se guarda igual** con
> `"estado_correo": "ERROR"` y la respuesta se registra en `bitacora_correos`.

**Respuesta 400** (validación)

```json
{
  "error": "Datos de la solicitud inválidos",
  "detalles": [
    { "campo": "nombre", "mensaje": "El nombre debe tener al menos 2 caracteres" },
    { "campo": "correo", "mensaje": "Correo electrónico inválido" }
  ]
}
```

### 3. `GET /api/solicitudes?page=&limit=`

Listado paginado, ordenado por `creado_en` descendente.

| Query param | Tipo | Default | Descripción |
|---|---|---|---|
| `page` | int ≥ 1 | `1` | Página a solicitar |
| `limit` | int 1-100 | `10` | Elementos por página |

**Respuesta 200**

```json
{
  "data": [
    {
      "id": 5,
      "nombre": "User 5",
      "correo": "u5@ejemplo.com",
      "asunto": "Asunto 5 de prueba",
      "mensaje": "Mensaje de prueba 5 para el listado.",
      "estado_correo": "ERROR",
      "creado_en": "2026-12-16T22:43:28.618Z"
    }
  ],
  "total": 8,
  "page": 1,
  "limit": 10,
  "totalPaginas": 1
}
```

### 4. `GET /api/solicitudes/:id`

Detalle de una solicitud junto con su bitácora de envíos.

**Respuesta 200**

```json
{
  "id": 1,
  "nombre": "Ana Pérez",
  "correo": "ana@ejemplo.com",
  "asunto": "Consulta sobre el servicio",
  "mensaje": "Hola, quisiera información sobre el servicio de correos.",
  "estado_correo": "ERROR",
  "creado_en": "2026-12-16T22:43:28.553Z",
  "bitacora": [
    {
      "id": 1,
      "solicitud_id": 1,
      "respuesta_api": { "error": "API de correos no configurada" },
      "codigo_http": null,
      "fecha_envio": "2026-12-16T22:43:28.560Z"
    }
  ]
}
```

**Respuesta 404**

```json
{ "error": "Solicitud 999 no encontrada" }
```

### 5. `POST /api/solicitudes/:id/reintentar` (opcional)

Reintenta el envío (hasta 3 intentos) de una solicitud en estado `ERROR`.

**Respuesta 200** — solicitud actualizada (`estado_correo` `ENVIADO` o `ERROR`)

```json
{
  "id": 1,
  "nombre": "Ana Pérez",
  "correo": "ana@ejemplo.com",
  "asunto": "Consulta sobre el servicio",
  "mensaje": "Hola, quisiera información sobre el servicio de correos.",
  "estado_correo": "ENVIADO",
  "creado_en": "2026-12-16T22:43:28.553Z"
}
```

**Respuesta 404** — la solicitud no existe
**Respuesta 409** — la solicitud no está en estado `ERROR`

```json
{ "error": "Solo se pueden reintentar solicitudes en estado ERROR (actual: ENVIADO)" }
```

### Errores comunes

| Código | Significado |
|---|---|
| 400 | Validación de datos (Zod) o parámetros inválidos |
| 404 | Solicitud no encontrada / ruta inexistente |
| 409 | Conflicto de estado (reintentar una solicitud que no está en ERROR) |
| 500 | Error interno (se registra el stack en consola) |
| 503 | Base de datos no disponible (`/api/health`) |

---

## Decisiones técnicas

### ¿Por qué `pg` y no un ORM (Prisma/TypeORM)?

- **Transparencia y control:** las consultas SQL son explícitas, 100 % parametrizadas
  (`$1, $2…`) — sin riesgo de SQL concatenado. El esquema es simple (2 tablas), un ORM
  añadiría dependencias, generación de clientes y migraciones innecesarias.
- **Pool de conexiones nativo:** `pg.Pool` es liviano y predecible; el pool se crea una
  sola vez y se cierra ordenadamente en `SIGINT`/`SIGTERM`.
- **Menos superficie de ataque:** sin queries mágicas; el SQL se revisa en el repo.

### ¿Por qué arquitectura por capas?

```
routes → controllers → services → repositories → PostgreSQL
                ↑            ↑
           middlewares   errors / db-errors
```

- **routes:** mapeo de URLs y montaje de middleware.
- **controllers:** adaptan HTTP ↔ dominio (parseo de params/query, status codes).
- **services:** orquestación y reglas de negocio (`SolicitudService`), integración con
  la API externa (`correos.service`), transacciones (`envios.service`).
- **repositories:** único lugar con SQL; todas las consultas usan placeholders.
- **middlewares:** validación Zod, logs de petición y manejo centralizado de errores.

Esto permite testear el servicio unitariamente con mocks de repositorios y del cliente
HTTP, sin necesidad de una base de datos real.

### Manejo de errores

- **Excepciones de dominio** (`ValidationError` 400, `NotFoundError` 404,
  `ConflictError` 409) que el `errorHandler` traduce a JSON coherente.
- **Errores de PostgreSQL** (`db-errors.ts`) se mapean por código (`23505`→409,
  `23514`→400, `22P02`→400, `08006`→503…) a mensajes legibles.
- **Errores internos** → 500 con mensaje genérico al cliente y stack completo en consola.
- **Logs** con timestamp, método, ruta, status y duración en cada petición.

### Reintentos y resiliencia del envío de correos

- `correosService.enviar` **nunca lanza**: devuelve `{ ok, codigoHttp, respuesta }`,
  manejando timeout (10 s), errores HTTP y errores de red.
- `correosService.reintentar(solicitud, intentos=3, esperaMs=1000)` hace backoff lineal
  y devuelve el primer éxito o el último error.
- La solicitud se guarda **antes** de enviar: si el correo falla, no se pierde.
- La actualización de estado y la inserción en bitácora se hacen en una transacción
  lógica para que ambos cambios sean atómicos.
- **Demo sin API real:** con `API_CORREOS_MODE=mock` el backend simula envíos
  exitosos (HTTP 200, `messageId: mock-…`, `mock: true` en bitácora) sin salir de
  la máquina; así el flujo completo se demuestra sin credenciales B&B. Con
  `real` (default) usa la API externa configurada.

### Otras decisiones

- **Docker multi-etapa:** imágenes pequeñas (Nginx para estáticos, `node:alpine` sin
  devDependencies en runtime).
- **Healthcheck de Postgres** con `pg_isready` + `depends_on: condition: service_healthy`
  para que el backend no arranque antes de que la BD esté lista.
- **Vite + Nginx con `try_files … /index.html`** para soportar las rutas SPA
  (`/nueva`, `/solicitudes/:id`) al recargar la página.
- **Zod** compartido como contrato de validación entre frontend (validación cliente)
  y backend (validación autoritativa).

---

## Cómo ejecutar los tests

Backend (Jest + ts-jest, mockeando axios y los repositorios):

```bash
cd backend
npm install
npm test            # ejecuta todos los tests (--runInBand)
npm run test:watch  # modo watch
```

Cobertura actual: **25 tests** en 2 suites:

- `tests/correos.service.test.ts` — contrato B&B, éxito 200, error 500, timeout,
  error de red, configuración ausente, reintentos.
- `tests/solicitud.service.test.ts` — orquestación `crearSolicitud` (éxito/fallo),
  validaciones Zod, listado, detalle (404), reintento (409/404).

Verificación de tipos del frontend:

```bash
cd frontend
npm run lint        # tsc --noEmit
npm run build       # tsc -b && vite build
```

---

## Comandos útiles

```bash
# Ver logs de un servicio (en vivo)
docker compose logs -f backend
docker compose logs -f frontend
docker compose logs -f db

# Ver estado de los contenedores (db debe estar "healthy")
docker compose ps

# Detener sin borrar datos
docker compose down

# Detener y BORRAR el volumen de PostgreSQL (reset completo de la BD)
docker compose down -v

# Reconstruir un solo servicio tras cambiar código
docker compose up -d --build backend
docker compose up -d --build frontend

# Entrar a PostgreSQL con las credenciales configuradas en .env
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'

# Ver las tablas creadas por init.sql
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\\dt"'

# Verificar health, crear solicitud, listar y consultar detalle
./scripts/verify.sh
# Smoke test alternativo
./scripts/smoke-test.sh
```

> El `init.sql` solo se ejecuta la **primera vez** que se crea el volumen. Si cambias
> el esquema, haz `docker compose down -v` antes de volver a levantar.

---

## Estructura del repositorio

```
.
├── .env.example                 # Plantilla de variables de entorno
├── .gitignore
├── docker-compose.yml           # 3 servicios + red app-network + volumen db-data
├── README.md
├── docs/
│   └── CHECKLIST_CAPTURAS.md    # Checklist de capturas requeridas
├── scripts/
│   ├── verify.sh                # Verificación E2E de 4 endpoints
│   └── smoke-test.sh            # Smoke test con curl
├── db/
│   ├── Dockerfile               # PostgreSQL 16 + inclusión de init.sql
│   └── init/
│       ├── init.sql             # Esquema: solicitudes + bitacora_correos
│       └── README.md
├── backend/
│   ├── Dockerfile               # Multi-etapa: build TS → runtime alpine
│   ├── package.json / tsconfig.json / jest.config.js
│   ├── endpoints.http           # Ejemplos REST Client / curl
│   ├── postman_collection.json  # Colección Postman de los endpoints
│   ├── src/
│   │   ├── index.ts             # Arranque + cierre ordenado
│   │   ├── app.ts               # Express: helmet, cors, json, rutas /api, 404, errores
│   │   ├── config/database.ts   # Pool pg + checkDatabase
│   │   ├── errors/domain.errors.ts
│   │   ├── routes/              # health, solicitudes
│   │   ├── controllers/         # health, solicitudes, correos
│   │   ├── services/            # solicitudes, correos (axios), envios (transacción)
│   │   ├── repositories/        # solicitudes, bitacora, db-errors
│   │   └── middlewares/         # error, request-logger, validate
│   └── tests/
│       ├── correos.service.test.ts
│       └── solicitud.service.test.ts
└── frontend/
    ├── Dockerfile               # Multi-etapa: node:20-alpine → nginx:alpine
    ├── nginx/default.conf       # try_files SPA fallback
    ├── index.html
    ├── vite.config.ts
    ├── tsconfig.json / tsconfig.node.json
    ├── package.json
    ├── .env.example
    └── src/
        ├── main.tsx
        ├── App.tsx              # Rutas: /, /nueva, /solicitudes/:id, *
        ├── components/          # FormularioNuevaSolicitud, ListaSolicitudes,
        │                        # DetalleSolicitud, EstadoBadge (+ CSS modules)
        ├── pages/               # 4 páginas contenedoras
        ├── services/            # httpClient (axios), solicitudes.service
        ├── types/api.ts         # Solicitud, BitacoraCorreo, PaginatedResponse
        ├── utils/format.ts      # Formato de fechas y JSON
        ├── styles/global.css
        └── hooks/
```

---

## Documentación adicional

- **`backend/endpoints.http`** — ejemplos para la extensión REST Client de VS Code y
  los `curl` equivalentes.
- **`backend/postman_collection.json`** — colección Postman importable (Collection v2.1)
  con los endpoints y ejemplos de request/response.
- **`scripts/verify.sh`** — verificación E2E de health, creación, listado y detalle (requiere `curl` y `python3`).
- **`scripts/smoke-test.sh`** — smoke test alternativo con curl de los endpoints principales.
- **`docs/CHECKLIST_CAPTURAS.md`** — checklist de capturas de pantalla requeridas.
