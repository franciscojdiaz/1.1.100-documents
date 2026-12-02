import type { Filter } from "mongodb";
import { escapeRegex } from "./validation";
import type { DocumentFilters, DocumentRecord, FileCategory } from "./types";

const CATEGORIES: readonly FileCategory[] = [
  "pdf", "image", "video", "audio", "text", "spreadsheet", "presentation", "archive", "other",
];

/** Lee los filtros del listado desde la query string (`?q=...&tag=a&tag=b&category=pdf`). */
export function parseFilters(params: URLSearchParams): DocumentFilters {
  const q = params.get("q")?.trim() || undefined;
  const tags = [...new Set(params.getAll("tag").map((t) => t.trim().toLowerCase()).filter(Boolean))];
  const rawCategory = params.get("category");
  const category = CATEGORIES.find((c) => c === rawCategory);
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
