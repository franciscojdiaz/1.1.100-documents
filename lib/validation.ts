import type { DocumentInput, FileCategory, MetadataEntry, Result } from "./types";

export const LIMITS = {
  maxFileBytes: 100 * 1024 * 1024,
  titleMax: 200,
  descriptionMax: 2000,
  tagMax: 40,
  tagsMax: 20,
  metadataMax: 30,
  metadataKeyMax: 60,
  metadataValueMax: 500,
} as const;

/** Convierte etiquetas a minúsculas, sin espacios sobrantes, sin '#' inicial y sin duplicados. */
export function normalizeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const tag = item.trim().replace(/^#+/, "").replace(/\s+/g, "-").toLowerCase();
    if (tag) seen.add(tag);
  }
  return [...seen];
}

/** Limpia los pares clave/valor: recorta espacios, descarta filas sin clave y fusiona claves repetidas (gana la última). */
export function normalizeMetadata(raw: unknown): MetadataEntry[] {
  if (!Array.isArray(raw)) return [];
  const byKey = new Map<string, MetadataEntry>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const { key, value } = item as Record<string, unknown>;
    if (typeof key !== "string" || !key.trim()) continue;
    const cleanKey = key.trim();
    byKey.set(cleanKey.toLowerCase(), {
      key: cleanKey,
      value: typeof value === "string" ? value.trim() : String(value ?? "").trim(),
    });
  }
  return [...byKey.values()];
}

/** Valida y normaliza los campos editables de un documento. */
export function validateDocumentInput(raw: unknown): Result<DocumentInput> {
  if (!raw || typeof raw !== "object") return { ok: false, error: "El cuerpo de la petición no es válido." };
  const body = raw as Record<string, unknown>;

  const title = typeof body.title === "string" ? body.title.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const tags = normalizeTags(body.tags);
  const metadata = normalizeMetadata(body.metadata);

  if (!title) return { ok: false, error: "El título es obligatorio." };
  if (title.length > LIMITS.titleMax) return { ok: false, error: `El título no puede superar ${LIMITS.titleMax} caracteres.` };
  if (description.length > LIMITS.descriptionMax)
    return { ok: false, error: `La descripción no puede superar ${LIMITS.descriptionMax} caracteres.` };
  if (tags.length > LIMITS.tagsMax) return { ok: false, error: `Máximo ${LIMITS.tagsMax} etiquetas por documento.` };
  const longTag = tags.find((t) => t.length > LIMITS.tagMax);
  if (longTag) return { ok: false, error: `La etiqueta "${longTag}" supera ${LIMITS.tagMax} caracteres.` };
  if (metadata.length > LIMITS.metadataMax)
    return { ok: false, error: `Máximo ${LIMITS.metadataMax} metadatos por documento.` };
  for (const { key, value } of metadata) {
    if (key.length > LIMITS.metadataKeyMax)
      return { ok: false, error: `La clave "${key.slice(0, 20)}…" supera ${LIMITS.metadataKeyMax} caracteres.` };
    if (value.length > LIMITS.metadataValueMax)
      return { ok: false, error: `El valor de "${key}" supera ${LIMITS.metadataValueMax} caracteres.` };
  }

  return { ok: true, value: { title, description, tags, metadata } };
}

/** Comprueba que el fichero subido no esté vacío ni supere el tamaño máximo. */
export function validateFile(file: { size: number; name: string } | null): Result<true> {
  if (!file || !file.name) return { ok: false, error: "Selecciona un fichero para subir." };
  if (file.size === 0) return { ok: false, error: "El fichero está vacío." };
  if (file.size > LIMITS.maxFileBytes)
    return { ok: false, error: `El fichero supera el tamaño máximo de ${formatBytes(LIMITS.maxFileBytes)}.` };
  return { ok: true, value: true };
}

/** Nombre de fichero seguro para usar en la clave de S3: sin rutas ni caracteres problemáticos. */
export function sanitizeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const clean = base
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|-+$/g, "");
  return clean.slice(-120) || "fichero";
}

/** Extensión en minúsculas sin punto, o cadena vacía. */
export function fileExtension(name: string): string {
  const match = /\.([a-z0-9]{1,8})$/i.exec(name);
  return match ? match[1].toLowerCase() : "";
}

const EXTENSION_CATEGORIES: Record<string, FileCategory> = {
  pdf: "pdf",
  doc: "text", docx: "text", txt: "text", md: "text", rtf: "text", odt: "text", json: "text", csv: "spreadsheet",
  xls: "spreadsheet", xlsx: "spreadsheet", ods: "spreadsheet",
  ppt: "presentation", pptx: "presentation", odp: "presentation", key: "presentation",
  zip: "archive", rar: "archive", "7z": "archive", tar: "archive", gz: "archive",
};

/** Deduce la familia del fichero a partir del tipo MIME y, si no basta, de la extensión. */
export function categorize(contentType: string, fileName: string): FileCategory {
  const type = contentType.toLowerCase();
  if (type === "application/pdf") return "pdf";
  if (type.startsWith("image/")) return "image";
  if (type.startsWith("video/")) return "video";
  if (type.startsWith("audio/")) return "audio";
  return EXTENSION_CATEGORIES[fileExtension(fileName)] ?? (type.startsWith("text/") ? "text" : "other");
}

/** Tamaño legible en unidades binarias (KB = 1024 bytes), con formato español. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toLocaleString("es-ES", { maximumFractionDigits: value < 10 ? 1 : 0 })} ${units[unit]}`;
}

/** Escapa una cadena para usarla literalmente dentro de una expresión regular. */
export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Cabecera Content-Disposition compatible con nombres no ASCII (RFC 6266 / RFC 5987). */
export function contentDisposition(fileName: string, inline = false): string {
  const fallback = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `${inline ? "inline" : "attachment"}; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

/**
 * Tipos que el navegador puede mostrar sin riesgo. HTML, SVG o XML quedan fuera a propósito:
 * servidos "inline" desde nuestro dominio podrían ejecutar scripts (XSS almacenado).
 */
export function isSafeInlineType(contentType: string): boolean {
  const type = contentType.toLowerCase().split(";")[0].trim();
  if (type === "application/pdf" || type === "text/plain") return true;
  if (type === "image/svg+xml") return false;
  return /^(image|video|audio)\//.test(type);
}
