# 📄 Gestor de Documentos — Next.js + MongoDB + S3

## 🎯 Objetivo del proyecto

Aprender a construir un **gestor documental** completo: subir ficheros a un almacenamiento de objetos compatible con S3, guardar sus metadatos en MongoDB y ofrecer búsqueda, descarga y borrado desde una interfaz web.

Con este proyecto el alumno practica:

- La separación entre **almacenamiento binario** (el fichero va a S3) y **metadatos** (la información del documento va a MongoDB).
- El uso del **SDK de AWS S3** (`@aws-sdk/client-s3`) contra RustFS.
- El **driver nativo de MongoDB**, sin ORM.
- La creación de **API Routes** en Next.js (App Router) como backend.
- Componentes React cliente que consumen esa API, con estado global en React Context.

## 🏗️ Arquitectura

```
┌──────────────────────────┐   fetch / XHR   ┌───────────────────────────┐
│ Client Components        │ ──────────────► │ API Routes                │
│ + context/ (estado)      │                 │ app/api/documents, tags   │
└──────────────────────────┘                 └─────────────┬─────────────┘
┌──────────────────────────┐                               │
│ app/page.tsx             │ ── carga inicial ─────────────┤
│ (Server Component)       │                               ▼
└──────────────────────────┘                 ┌───────────────────────────┐
                                             │ lib/documents-service.ts  │
                                             │ validación + casos de uso │
                                             └──────┬─────────────┬──────┘
                                                    ▼             ▼
                                   ┌──────────────────────┐ ┌──────────────────┐
                                   │ documents-repository │ │ storage.ts       │
                                   │ (driver MongoDB)     │ │ (@aws-sdk S3)    │
                                   └──────────┬───────────┘ └────────┬─────────┘
                                              ▼                      ▼
                                   ┌──────────────────────┐ ┌──────────────────┐
                                   │ MongoDB (metadatos)  │ │ RustFS (ficheros)│
                                   └──────────────────────┘ └──────────────────┘
```

- **API Routes** (`app/api/`): leen la petición HTTP, llaman al servicio y traducen errores a `{ "error": string }` con su código HTTP (`lib/http.ts`).
- **Servicio** (`lib/documents-service.ts`): valida, coordina fichero y metadatos y deshace la subida si falla MongoDB. Recibe el repositorio y el almacenamiento por parámetro, así que los tests unitarios usan dobles en memoria.
- **Repositorio** (`lib/documents-repository.ts`): único módulo que conoce las consultas de MongoDB.
- **Almacenamiento** (`lib/storage.ts`): interfaz `FileStorage` implementada con el SDK de S3; crea el bucket si no existe.
- **Contenedor** (`lib/container.ts`): punto único donde se conectan las implementaciones reales al servicio.

| Capa | Tecnología |
|------|------------|
| Frontend | Next.js 16 (App Router, `cacheComponents`), React 19, Tailwind CSS 4, lucide-react (iconos) |
| Backend | API Routes de Next.js |
| Base de datos | MongoDB (driver nativo `mongodb` 7, sin ORM) |
| Storage | RustFS (compatible con S3) vía `@aws-sdk/client-s3` |
| Tests | Jest 30 + ts-jest (unitarios), Playwright (e2e) |

### Estructura de carpetas

```
app/
  layout.tsx, globals.css
  page.tsx                             # Server Component: carga inicial + Suspense
  api/documents/route.ts               # GET (listar/buscar) + POST (subir)
  api/documents/[id]/route.ts          # GET (detalle) + PATCH (editar) + DELETE (borrar)
  api/documents/[id]/download/route.ts # GET (descarga o vista previa)
  api/tags/route.ts                    # GET (etiquetas en uso)
components/
  UploadPanel.tsx                      # Formulario de subida (arrastrar/soltar, progreso)
  TagInput.tsx                         # Campo de etiquetas
  MetadataEditor.tsx                   # Pares clave/valor
  SearchFilters.tsx                    # Búsqueda, filtro por tipo y por etiquetas
  DocumentList.tsx                     # Listado de documentos
  DocumentDrawer.tsx                   # Panel lateral: detalle, edición, descarga, borrado
  FileTile.tsx                         # Ficha de color con la extensión
  Toaster.tsx                          # Avisos temporales
context/
  DocumentsContext.tsx                 # Listado, filtros y documento seleccionado
  ToastContext.tsx                     # Avisos
lib/
  config.ts                            # Variables de entorno
  db.ts                                # Conexión singleton a MongoDB
  storage.ts                           # Cliente S3 singleton + interfaz FileStorage
  documents-repository.ts              # Acceso a la colección `documents`
  documents-service.ts                 # Casos de uso
  container.ts                         # Inyección de dependencias
  document-query.ts                    # Filtros de la URL → consulta MongoDB
  validation.ts                        # Validación y normalización
  categories.ts                        # Tipo de fichero y tipos seguros para vista previa
  serialize.ts, http.ts, errors.ts, format.ts, types.ts
  api-client.ts                        # Cliente HTTP para los Client Components
tests/
  unit/                                # Jest (lib/)
  e2e/                                 # Playwright (API y navegador)
docs/
  decisiones.md                        # Decisiones de diseño (ADR)
```

## ⚙️ Funcionalidades

- **Subir documentos** arrastrando y soltando o eligiendo el fichero, con barra de progreso. Límite de 100 MB.
- **Etiquetas**: se guardan en minúsculas, sin `#` inicial, con los espacios convertidos en guiones y sin duplicados (`#Q3 2026` → `q3-2026`).
- **Metadatos clave/valor** libres. Las filas sin clave se descartan y las claves repetidas se fusionan (gana la última).
- **Buscar** por texto libre en título, descripción, nombre del fichero, etiquetas y claves/valores de metadatos (sin distinguir mayúsculas).
- **Filtrar** por etiquetas (el documento debe tenerlas **todas**) y por tipo de fichero (PDF, texto, hojas de cálculo, presentaciones, imágenes, vídeo, audio, comprimidos, otros).
- **Ver el detalle** en un panel lateral y **editar** título, descripción, etiquetas y metadatos.
- **Descargar** el fichero original a través del servidor.
- **Vista previa** en otra pestaña solo para tipos seguros: PDF, imagen, vídeo, audio y texto plano. HTML y SVG se descargan siempre.
- **Eliminar** documentos (fichero en S3 + metadatos en MongoDB).
- **Sin autenticación**: el enunciado no la pide.

Límites de validación (`lib/validation.ts`): título obligatorio (≤ 200 caracteres), descripción ≤ 2000, hasta 20 etiquetas de ≤ 40 caracteres, hasta 30 metadatos con clave ≤ 60 y valor ≤ 500.

## 💡 Solución

La clave del diseño es que **el fichero y sus metadatos viven en sitios distintos**:

1. Al subir, la API recibe el fichero (multipart), lo envía a S3 con una clave única y guarda los metadatos en MongoDB. Si falla MongoDB, borra el objeto de S3.
2. La búsqueda, el listado y las etiquetas solo tocan MongoDB; S3 únicamente se usa al subir, descargar y borrar.
3. La descarga pasa por la API (`/api/documents/[id]/download`): las credenciales de S3 nunca llegan al navegador.
4. Al borrar, primero se elimina el objeto de S3 y después los metadatos; si algo falla, se puede reintentar.
5. Los clientes de MongoDB y S3 son **singletons** guardados en `globalThis` (`lib/db.ts`, `lib/storage.ts`).

Las decisiones y las alternativas descartadas están en [`docs/decisiones.md`](docs/decisiones.md).

### Modelo de datos

Colección `documents` (base de datos `MONGODB_DB`):

```ts
{
  _id: ObjectId,
  title: string,
  description: string,
  fileName: string,          // nombre original
  contentType: string,       // MIME declarado; "application/octet-stream" si no es válido
  size: number,              // bytes
  category: "pdf" | "text" | "spreadsheet" | "presentation" | "image" | "video" | "audio" | "archive" | "other",
  s3Key: string,             // nunca se expone en la API
  tags: string[],
  metadata: { key: string, value: string }[],
  createdAt: Date,
  updatedAt: Date
}
```

Índices (se crean una vez por proceso, en el primer acceso): `{ createdAt: -1 }`, `{ tags: 1 }`, `{ category: 1 }` y `{ "metadata.key": 1, "metadata.value": 1 }`.

Clave del objeto en S3: `documents/AAAA/MM/<uuid>-<nombre-saneado>` (año y mes en UTC; el nombre sin tildes, rutas ni caracteres especiales, máximo 120 caracteres). Ejemplo: `documents/2026/12/3f2b…-informe-trimestral.pdf`.

## 🔌 API REST

Todas las respuestas son JSON salvo la descarga. Los errores siempre tienen la forma `{ "error": string }`. Un id con formato inválido devuelve `404`, igual que uno inexistente. Si MongoDB o RustFS no responden, la API devuelve `500`.

El documento que devuelve la API (`DocumentDTO`) es el del modelo con `id` en lugar de `_id`, fechas en ISO 8601 y sin `s3Key`.

### `GET /api/documents`

Lista documentos ordenados del más reciente al más antiguo (máximo 500).

| Parámetro | Descripción |
|-----------|-------------|
| `q` | Texto libre (título, descripción, nombre, etiquetas, metadatos) |
| `tag` | Repetible; el documento debe tener todas las etiquetas. Se normaliza igual que al guardar |
| `category` | `pdf`, `text`, `spreadsheet`, `presentation`, `image`, `video`, `audio`, `archive` u `other`. Un valor desconocido se ignora |

Respuestas: `200` con un array de documentos.

```bash
curl "http://localhost:3000/api/documents?q=acme&tag=finanzas&category=text"
```

```json
[
  {
    "id": "6b0f7300514091b5e959c16e",
    "title": "Informe trimestral",
    "description": "Ventas Q3",
    "fileName": "informe.txt",
    "contentType": "text/plain",
    "size": 5,
    "category": "text",
    "tags": ["finanzas", "q3-2026"],
    "metadata": [{ "key": "cliente", "value": "ACME" }],
    "createdAt": "2026-12-02T01:23:12.597Z",
    "updatedAt": "2026-12-02T01:23:12.597Z"
  }
]
```

### `POST /api/documents`

Sube un fichero con sus metadatos. Cuerpo `multipart/form-data`:

| Campo | Tipo | Obligatorio |
|-------|------|-------------|
| `file` | fichero (≤ 100 MB, no vacío) | Sí |
| `title` | texto | Sí |
| `description` | texto | No |
| `tags` | JSON `string[]` | No |
| `metadata` | JSON `{ "key": string, "value": string }[]` | No |

Respuestas:

- `201`: documento creado.
- `400`: falta el fichero o está vacío, el cuerpo no es multipart, `tags`/`metadata` no son JSON válido o falla la validación de los campos.
- `413`: el fichero supera 100 MB. Si la cabecera `Content-Length` ya lo indica (más 1 MB de margen para los demás campos), se rechaza sin leer el cuerpo.

```bash
curl -X POST http://localhost:3000/api/documents \
  -F "file=@informe.txt;type=text/plain" \
  -F "title=Informe trimestral" \
  -F "description=Ventas Q3" \
  -F 'tags=["#Finanzas","Q3 2026"]' \
  -F 'metadata=[{"key":"cliente","value":"ACME"}]'
```

Responde `201` con el documento (mismo formato que en el listado; las etiquetas quedan como `["finanzas", "q3-2026"]`).

### `GET /api/documents/[id]`

Detalle de un documento. Respuestas: `200` con el documento, `404` si no existe.

```bash
curl http://localhost:3000/api/documents/6b0f7300514091b5e959c16e
```

### `PATCH /api/documents/[id]`

Actualiza los campos editables. Cuerpo JSON `{ title, description, tags, metadata }`. **Sustituye** los cuatro campos: lo que no se envíe queda vacío (`tags: []`, etc.). El fichero no se puede cambiar.

Respuestas: `200` con el documento actualizado, `400` si el JSON o la validación fallan, `404` si no existe.

```bash
curl -X PATCH http://localhost:3000/api/documents/6b0f7300514091b5e959c16e \
  -H "Content-Type: application/json" \
  -d '{"title":"","tags":[]}'
```

```json
{ "error": "El título es obligatorio." }
```

### `DELETE /api/documents/[id]`

Borra el objeto de S3 y después los metadatos. Respuestas: `204` sin cuerpo, `404` si no existe.

```bash
curl -X DELETE http://localhost:3000/api/documents/6b0f7300514091b5e959c16e
```

### `GET /api/documents/[id]/download[?inline=1]`

Sirve el fichero desde S3 a través del servidor con su `Content-Type` original.

- Sin parámetros: `Content-Disposition: attachment` (descarga).
- Con `inline=1`: `inline` (vista previa) solo si el tipo es seguro (PDF, `text/plain`, imagen salvo SVG, vídeo, audio). Si no, se descarga igualmente.
- Siempre añade `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox; default-src 'none'; …` y `Cache-Control: private, no-store`.

Respuestas: `200` con el fichero, `404` si el documento no existe o el objeto ya no está en S3.

```bash
curl -OJ http://localhost:3000/api/documents/6b0f7300514091b5e959c16e/download
```

### `GET /api/tags`

Etiquetas en uso con su número de documentos, de más a menos usada. Respuestas: `200`.

```bash
curl http://localhost:3000/api/tags
```

```json
[{ "tag": "finanzas", "count": 1 }, { "tag": "q3-2026", "count": 1 }]
```

## 🚀 Cómo ejecutar

### Requisitos previos

- Node.js 20.9 o superior (requisito de Next.js 16).
- Los contenedores Docker del proyecto compose `micro-infra` en marcha:
  - `cc-mongodb`: MongoDB en `localhost:27018`, usuario `mongo` (`authSource=admin`).
  - `cc-rustfs`: RustFS con API S3 en `localhost:10000` y consola web en [http://localhost:10001](http://localhost:10001).

```bash
docker ps --filter name=cc-mongodb --filter name=cc-rustfs
```

### Pasos

1. Copia las variables de entorno y ajusta las contraseñas a las de tus contenedores:

```bash
cp .env.example .env.local
```

| Variable | Descripción | Por defecto |
|----------|-------------|-------------|
| `MONGODB_URI` | Cadena de conexión (`mongodb://mongo:…@localhost:27018/?authSource=admin`) | Obligatoria |
| `MONGODB_DB` | Base de datos | `ia-documents` |
| `S3_ENDPOINT` | API S3 de RustFS (`http://localhost:10000`) | Obligatoria |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | Credenciales de RustFS | Obligatorias |
| `S3_REGION` | Región | `us-east-1` |
| `S3_BUCKET` | Bucket; la app lo crea si no existe | `ia-documents` |

2. Instala dependencias y arranca:

```bash
npm install
npm run dev
```

3. Abre [http://localhost:3000](http://localhost:3000). Si MongoDB o RustFS no responden, la página muestra un aviso en lugar del listado.

### Scripts

| Comando | Qué hace |
|---------|----------|
| `npm run dev` | Servidor de desarrollo en el puerto 3000 |
| `npm run build` | Build de producción |
| `npm start` | Sirve el build de producción |
| `npm run lint` | ESLint |
| `npm test` | 136 tests unitarios con Jest (`tests/unit`, no necesitan infraestructura) |
| `npm run test:e2e` | 9 tests e2e con Playwright (`tests/e2e`) |

## 🧪 Tests

- **Unitarios (Jest)**: validación y normalización, construcción de consultas, servicio con dobles en memoria (incluido el rollback), serialización y cliente HTTP.
- **E2E (Playwright, Chromium)**: la API (códigos 201/400/404, PATCH, vista previa solo para tipos seguros) y el flujo completo en el navegador (subir, buscar, filtrar, ver, editar, descargar y eliminar). Se ejecutan contra la infraestructura real de `.env.local`, arrancan su propio servidor en el puerto 3200 (debe estar libre) y borran los documentos que crean.

La primera vez, instala el navegador de Playwright:

```bash
npx playwright install chromium
```

Ejecutar un solo fichero o un solo test:

```bash
npm test -- tests/unit/validation.test.ts
npm test -- -t "normalizeTags"
npm run test:e2e -- tests/e2e/api.spec.ts
npm run test:e2e -- -g "vista previa"
```

El informe HTML de Playwright queda en `playwright-report/` (`npx playwright show-report`).

<!-- BEGIN cc:que-se-valora -->
¡Hola! Aquí te explico un poco qué es lo que miramos cuando corregimos tu proyecto "Documents". Así te haces una idea de dónde poner el foco.

## 📋 Qué se valora

Lo que más pesa es que tu proyecto funcione como se espera y que cumpla con todo lo que pide el enunciado. También es importante que tu código esté bien escrito y organizado, con una buena estructura. La documentación que incluyas y las decisiones que tomes en el proyecto también se valoran, aunque en menor medida. Y, por supuesto, el vídeo demo es una parte importante para que nos demuestres lo que has hecho.

Recuerda que el enunciado es la guía principal y la evaluación no te penalizará por cosas que no se pidan explícitamente en él.
<!-- END cc:que-se-valora -->
