import type { Filter } from "mongodb";
import { normalizeTags } from "./validation";
import { FILE_CATEGORIES, type DocumentFilters, type DocumentRecord } from "./types";

/** Lee los filtros del listado desde la query string (`?q=...&tag=a&tag=b&category=pdf`). */
export function parseFilters(params: URLSearchParams): DocumentFilters {
  const q = params.get("q")?.trim() || undefined;
  // Misma normalización que al guardar, para que "?tag=#Mi Etiqueta" encuentre "mi-etiqueta".
  const tags = normalizeTags(params.getAll("tag"));
  const rawCategory = params.get("category");
  const category = FILE_CATEGORIES.find((c) => c === rawCategory);
  return { q, tags: tags.length ? tags : undefined, category };
}

/** Construye la consulta de MongoDB: texto libre sobre título, descripción, nombre, etiquetas y metadatos; todas las etiquetas pedidas; y familia de fichero. */
export function buildFilter({ q, tags, category }: DocumentFilters): Filter<DocumentRecord> {
  const and: Filter<DocumentRecord>[] = [];
  const text = q?.trim();
  if (text) {
    const regex = new RegExp(escapeRegex(text), "i");
    and.push({
      $or: [
        { title: regex },
        { description: regex },
        { fileName: regex },
        { tags: regex },
        { "metadata.key": regex },
        { "metadata.value": regex },
      ],
    });
  }
  if (tags?.length) and.push({ tags: { $all: tags } });
  if (category) and.push({ category });
  return and.length ? { $and: and } : {};
}

/** Escapa una cadena para usarla literalmente dentro de una expresión regular. */
export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
