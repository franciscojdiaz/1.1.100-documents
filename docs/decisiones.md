# 🧭 Decisiones de diseño

Formato breve tipo ADR: **contexto · decisión · consecuencias**. Volver al [README](../README.md).

## 1. Driver nativo de MongoDB, sin ORM

- **Contexto:** el enunciado pide MongoDB; el modelo es una sola colección con pocos campos.
- **Decisión:** usar el driver oficial `mongodb` con tipos TypeScript propios (`lib/types.ts`). Descartado Mongoose.
- **Consecuencias:** menos dependencias y control total de las consultas (`$all`, `$regex`, agregaciones). La validación no la hace un esquema de ORM, sino `lib/validation.ts`, que es código puro y se prueba con tests unitarios.

## 2. Fichero en S3 y metadatos en MongoDB

- **Contexto:** hay que guardar binarios de hasta 100 MB y buscarlos por sus datos.
- **Decisión:** el binario va a RustFS (S3) y MongoDB guarda los metadatos con la clave del objeto (`s3Key`). Clave: `documents/AAAA/MM/<uuid>-<nombre-saneado>`.
- **Consecuencias:** listar, buscar y contar etiquetas solo consulta MongoDB. El UUID evita colisiones entre ficheros con el mismo nombre y el prefijo por fecha ordena el bucket. Dos almacenes exigen coordinar los fallos (ver decisión 5).

## 3. Subida y descarga a través de la API

- **Contexto:** el navegador no debe conocer las credenciales de S3. Las URLs prefirmadas evitan exponerlas, pero subir directamente a RustFS desde el navegador exige configurar CORS en RustFS.
- **Decisión:** el navegador envía el fichero a `POST /api/documents` (multipart) y lo descarga desde `GET /api/documents/[id]/download`. El servidor habla con S3. No se usan URLs prefirmadas.
- **Consecuencias:** credenciales solo en el servidor y ninguna configuración extra en RustFS. El fichero pasa por Next.js: la subida se carga en memoria, por eso hay límite de 100 MB y se rechaza con `413` mirando `Content-Length` antes de leer el cuerpo. La descarga se transmite como stream. El progreso de subida se obtiene con `XMLHttpRequest`, porque `fetch` no lo informa.

## 4. Clientes singleton en `globalThis`

- **Contexto:** en desarrollo el hot-reload vuelve a evaluar los módulos; una variable de módulo abriría un pool de conexiones nuevo en cada recarga.
- **Decisión:** guardar en `globalThis` la promesa de conexión de MongoDB (`lib/db.ts`), el cliente S3 y la comprobación del bucket (`lib/storage.ts`) y la creación de índices (`lib/documents-repository.ts`). Si la conexión falla, se olvida la promesa para reintentar en la siguiente petición.
- **Consecuencias:** una sola conexión por proceso, índices y bucket preparados una sola vez, y recuperación automática si MongoDB o RustFS arrancan después que la app.

## 5. Servicio con dependencias inyectadas y rollback

- **Contexto:** las API Routes y la página necesitan los mismos casos de uso, que tocan dos almacenes que pueden fallar por separado.
- **Decisión:** `createDocumentsService(repo, storage)` recibe las interfaces `DocumentsRepository` y `FileStorage`; `lib/container.ts` le pasa las implementaciones reales. Al subir, si falla MongoDB se borra el objeto ya subido a S3. Al borrar, primero S3 y después MongoDB.
- **Consecuencias:** no quedan ficheros sin metadatos tras una subida fallida. Si el borrado falla en S3, el documento sigue visible y se puede reintentar; si falla en MongoDB, reintentar también funciona porque `DeleteObject` no falla con una clave inexistente. El servicio se prueba con dobles en memoria, sin infraestructura.

## 6. Metadatos como array `{ key, value }`

- **Contexto:** los metadatos son pares libres definidos por el usuario.
- **Decisión:** guardarlos como `metadata: [{ key, value }]` en lugar de un objeto con claves dinámicas (`{ cliente: "ACME" }`).
- **Consecuencias:** un único índice compuesto `{ "metadata.key": 1, "metadata.value": 1 }` cubre cualquier clave, y se puede buscar en claves y valores sin conocerlas de antemano. Las claves no tienen restricciones de caracteres (puntos, `$`). A cambio, la unicidad de claves la garantiza la validación, que fusiona las repetidas.

## 7. Búsqueda con expresión regular escapada

- **Contexto:** la búsqueda debe encontrar coincidencias parciales ("info" → "informe") en varios campos; el volumen de documentos es pequeño.
- **Decisión:** `$regex` sin distinguir mayúsculas sobre título, descripción, nombre, etiquetas y metadatos, escapando el texto del usuario (`escapeRegex`). Descartado el índice `$text`, que busca palabras completas.
- **Consecuencias:** coincidencias parciales y ninguna inyección de patrones. No usa índices para el texto libre, aceptable para este volumen. El listado se limita a 500 resultados.

## 8. Vista previa restringida a tipos seguros

- **Contexto:** servir un fichero subido por un usuario como `inline` desde el dominio de la app permite XSS almacenado si es HTML o SVG.
- **Decisión:** `?inline=1` solo tiene efecto para PDF, `text/plain`, imágenes (salvo SVG), vídeo y audio (`isSafeInlineType`). El resto siempre se descarga. Todas las respuestas llevan `X-Content-Type-Options: nosniff` y `Content-Security-Policy: sandbox`.
- **Consecuencias:** la vista previa cubre los tipos habituales sin ejecutar contenido activo. HTML, SVG o XML no se previsualizan.

## 9. `cacheComponents` + Suspense para la carga inicial

- **Contexto:** con `cacheComponents` activo, una página que lee datos dinámicos debe declararlo y envolverlos en `Suspense`.
- **Decisión:** `app/page.tsx` es un Server Component que llama a `connection()` y lee el listado y las etiquetas directamente del servicio (sin HTTP), dentro de `<Suspense>` con un esqueleto de carga. Si los servicios no responden, muestra un aviso en lugar de romper la página.
- **Consecuencias:** la primera pintura ya trae los documentos y la cabecera se muestra al instante. Los cambios posteriores (filtros, subidas, ediciones) se hacen en el cliente contra la API.

## 10. Estado global en React Context, separado en documentos y avisos

- **Contexto:** varios componentes hermanos (subida, filtros, listado, panel) comparten el listado, los filtros y el documento seleccionado.
- **Decisión:** `DocumentsContext` guarda listado, etiquetas, filtros y selección, y recarga con debounce y cancelación (`AbortController`) al cambiar los filtros. `ToastContext` guarda solo los avisos. Descartada una librería de estado externa.
- **Consecuencias:** sin pasar props en cadena y sin dependencias extra. Al estar separados, un aviso que aparece o desaparece no vuelve a renderizar el listado ni los formularios.

## 11. Sin autenticación

- **Contexto:** el enunciado no pide usuarios ni permisos.
- **Decisión:** la app y la API son abiertas.
- **Consecuencias:** cualquiera con acceso a la URL puede subir, editar y borrar. Es adecuado solo para uso local.
